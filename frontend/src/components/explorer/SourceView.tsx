import Editor, { type OnMount } from "@monaco-editor/react";
import { ArrowLeft, ArrowRight, Braces, Ellipsis, Maximize2, MessageSquare, Minimize2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import { githubFileUrl } from "../../services/repository";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord } from "../../types";
import { FONT_SIZES, usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";
import { useFileActions } from "../graph/useFileActions";
import { useSymbols } from "../inspector/useSymbols";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/buttonClass";
import { CopyButton } from "../ui/CopyButton";
import { IconButton } from "../ui/IconButton";
import { Popover } from "../ui/Popover";
import { EmptyState, ErrorState } from "../ui/states";
import { defineEditorThemes } from "./editorThemes";
import { SourceTabs } from "./SourceTabs";

type CodeEditor = Parameters<OnMount>[0];

export function SourceView({ repoId, projectKey, fileId }: { repoId: string; projectKey: string; fileId: string | null }) {
  const { theme } = useTheme();
  const { line } = useWorkspace();
  const { fontSize, wrapLines, openTab } = usePanelStore();
  const [file, setFile] = useState<FileRecord | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [failed, setFailed] = useState<{ fileId: string; message: string } | null>(null);
  const [editor, setEditor] = useState<CodeEditor | null>(null);

  useEffect(() => {
    let active = true;
    // Without the list the tabs stay empty, but the source can still be read.
    cached(projectKey, "tree", () => api.files(repoId)).then((result) => { if (active) setFiles(result.files); }, () => undefined);
    return () => { active = false; };
  }, [projectKey, repoId]);

  useEffect(() => {
    if (!fileId) return;
    let active = true;
    api.file(repoId, fileId)
      .then((result) => {
        if (!active) return;
        setFile(result);
        setFailed(null);
        openTab(repoId, fileId);
      })
      .catch((reason: unknown) => {
        if (active) setFailed({ fileId, message: reason instanceof Error ? reason.message : "Could not load file content." });
      });
    return () => { active = false; };
  }, [repoId, fileId, openTab]);

  const shownId = file?.id;
  useEffect(() => {
    if (!editor || !line || shownId !== fileId) return;
    const model = editor.getModel();
    if (!model || line > model.getLineCount()) return;
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.revealLineInCenter(line);
    const mark = editor.createDecorationsCollection([
      { range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 }, options: { isWholeLine: true, className: "source-line", linesDecorationsClassName: "source-line-edge" } },
    ]);
    return () => mark.clear();
  }, [editor, line, shownId, fileId]);

  const textFolder = `${projectKey.replace(":", "/")}/`;
  const byId = useMemo(() => new Map(files.map((item) => [item.id, item])), [files]);
  if (!fileId) return <div className="p-4"><EmptyState title="No file open">Choose a file in the Files panel to read its source.</EmptyState></div>;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <SourceTabs repoId={repoId} files={byId} currentId={fileId} />
      {failed?.fileId === fileId ? <ErrorState message={failed.message} /> : (
        <>
          <SourceHeader repoId={repoId} projectKey={projectKey} file={file} editor={editor} />
          {/\[redacted/i.test(file?.content ?? "") ? <p className="shrink-0 border-b border-border bg-surface-raised px-3 py-1 text-[12px] text-secondary">Values that look like secrets are hidden.</p> : null}
          {file?.content === "" ? <p className="px-3 py-2 text-[13px] text-secondary">This file is empty.</p> : null}
          <div className="min-h-0 flex-1" aria-busy={shownId !== fileId}>
            <Editor
              height="100%"
              theme={`unfold-${theme}`}
              beforeMount={(instance) => {
                // The editor keeps every text it showed. Free those of other projects.
                for (const model of instance.editor.getModels()) if (!model.uri.path.includes(textFolder)) model.dispose();
                defineEditorThemes(instance);
              }}
              onMount={setEditor}
              // One text per file, so every tab keeps its place.
              path={file ? `${textFolder}${file.path}` : undefined}
              language={languageFor(file?.extension ?? "")}
              value={file?.content ?? ""}
              options={{
                readOnly: true,
                readOnlyMessage: { value: "Unfold only shows source. It never changes it." },
                ariaLabel: file ? `Source of ${file.path}, read only` : "Source",
                minimap: { enabled: false },
                fontSize,
                wordWrap: wrapLines ? "on" : "off",
                scrollBeyondLastLine: false,
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}

function SourceHeader({ repoId, projectKey, file, editor }: { repoId: string; projectKey: string; file: FileRecord | null; editor: CodeEditor | null }) {
  const navigate = useNavigate();
  const { full, line, show } = useWorkspace();
  const repo = useAppStore((state) => (state.repo?.id === repoId ? state.repo : null));
  const github = file ? githubFileUrl(repo, file.path, line) : null;
  const { fontSize, wrapLines, set } = usePanelStore();
  const setPalette = useAppStore((state) => state.setPalette);
  const actions = useFileActions();
  const { python, symbols } = useSymbols(repoId, projectKey, file);
  const parts = file?.path.split("/") ?? [];
  const [selected, setSelected] = useState<[number, number] | null>(null);
  useEffect(() => {
    const listener = editor?.onDidChangeCursorSelection(({ selection }) => {
      // A selection that ends at the start of a line does not include that line.
      const end = selection.endColumn === 1 && selection.endLineNumber > selection.startLineNumber ? selection.endLineNumber - 1 : selection.endLineNumber;
      setSelected(selection.isEmpty() ? null : [selection.startLineNumber, end]);
    });
    return () => listener?.dispose();
  }, [editor]);
  const editorAction = (id: string) => {
    editor?.focus();
    void editor?.getAction(id)?.run();
  };
  const item = "justify-start";
  return (
    <div className="@container flex h-9 shrink-0 items-center gap-0.5 border-b border-border px-1.5">
      <IconButton label="Back" onClick={() => navigate(-1)}><ArrowLeft size={14} /></IconButton>
      <IconButton label="Forward" onClick={() => navigate(1)}><ArrowRight size={14} /></IconButton>
      <nav aria-label="Path" title={file?.path} className="mx-1 flex min-w-0 flex-1 flex-row-reverse overflow-hidden font-mono text-[11px] text-secondary">
        {/* Too long: the start is cut off, because the file name matters most. Reversed, so the keyboard can still bring it into sight. */}
        <span className="mr-auto flex shrink-0 items-center">
        {file ? parts.map((part, index) => {
          const last = index === parts.length - 1;
          const folder = `${parts.slice(0, index + 1).join("/")}/`;
          return last ? <span key={folder} className="whitespace-nowrap text-text">{part}</span> : (
            <span key={folder} className="flex shrink-0 items-center">
              <button type="button" title={`Find files in ${folder}`} onClick={() => setPalette(folder)} className="h-6 min-w-6 cursor-pointer rounded-code hover:text-accent">{part}</button>
              <span className="px-0.5 text-muted">/</span>
            </span>
          );
        }) : "Loading…"}
        </span>
      </nav>
      {file ? (
        <>
          <CopyButton label="Copy path" text={file.path} />
          <IconButton
            label={selected ? `Ask about lines ${selected.join("–")}` : "Ask about this file"}
            className={selected ? "bg-accent-soft text-accent!" : ""}
            onClick={() => actions.ask({ fileId: file.id, lines: selected ?? undefined }, selected ? "Explain the selected lines." : `Explain ${file.name}.`)}
          >
            <MessageSquare size={14} />
          </IconButton>
          {python && symbols?.length ? (
            <Popover label="Functions and classes" icon={<Braces size={14} />} width={280}>
              <ul className="-m-1.5">
                {symbols.map((node) => (
                  <li key={node.id}>
                    <button type="button" data-close onClick={() => show({ line: Number(node.data.line) })} className="flex w-full cursor-pointer items-baseline gap-2 rounded-control px-2 py-1 text-left hover:bg-surface-hover">
                      <span className="min-w-0 flex-1 break-all font-mono">{node.data.name}</span>
                      <span className="shrink-0 text-[11px] text-secondary">{String(node.data.line)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Popover>
          ) : null}
          <IconButton label={full ? "Show beside the page" : "Use the full width"} className="max-md:hidden" onClick={() => show({ full: !full })}>
            {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </IconButton>
          <Popover label="More source options" icon={<Ellipsis size={14} />} width={220}>
            <div className="-m-1.5 grid">
              <Button variant="ghost" size="sm" className={item} data-close onClick={() => editorAction("actions.find")}>Find in this file</Button>
              <Button variant="ghost" size="sm" className={item} data-close onClick={() => editorAction("editor.action.gotoLine")}>Go to line</Button>
              <CopyButton label="Copy source" text={file.content ?? ""} className={item}>Copy source</CopyButton>
              <hr className="my-1 border-border" />
              <Button variant="ghost" size="sm" className={item} data-close onClick={() => actions.inGraph({ fileId: file.id, full: false })}>Show in graph</Button>
              <Button variant="ghost" size="sm" className={item} data-close onClick={() => show({ fileId: file.id, panel: "details", section: "relations" })}>Show connections</Button>
              <Button variant="ghost" size="sm" className={item} data-close onClick={() => actions.showImpact(file.id)}>Show impact</Button>
              {github ? <a href={github} target="_blank" rel="noreferrer" data-close className={`${buttonClass("ghost", "sm")} ${item}`}>Open on GitHub</a> : null}
              <hr className="my-1 border-border" />
              <label className="flex h-7 cursor-pointer items-center justify-between gap-2 rounded-control px-2 hover:bg-surface-hover">
                Wrap long lines
                <input type="checkbox" className="accent-accent" checked={wrapLines} onChange={(event) => set({ wrapLines: event.target.checked })} />
              </label>
              <label className="flex h-7 items-center justify-between gap-2 px-2">
                Text size
                <select value={fontSize} onChange={(event) => set({ fontSize: Number(event.target.value) })} className="rounded-code border border-input bg-surface px-1 py-0.5">
                  {FONT_SIZES.map((size) => <option key={size} value={size}>{size} px</option>)}
                </select>
              </label>
              <p className="px-2 pt-1 text-secondary">Read only. Unfold never changes source.</p>
            </div>
          </Popover>
        </>
      ) : null}
    </div>
  );
}

function languageFor(ext: string) {
  const map: Record<string, string> = {
    ".ts": "typescript",
    ".tsx": "typescript",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".py": "python",
    ".json": "json",
    ".css": "css",
    ".scss": "scss",
    ".html": "html",
    ".md": "markdown",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".sh": "shell",
    ".sql": "sql",
  };
  return map[ext] || "plaintext";
}
