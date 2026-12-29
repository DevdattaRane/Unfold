import { Search } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { api } from "../../services/api";
import { cached, projectKeyFor } from "../../services/projectCache";
import { githubFileUrl } from "../../services/repository";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord, GraphPayload, Repository } from "../../types";
import { usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";
import { useFileActions } from "../graph/useFileActions";
import { search } from "./fuzzy";

interface Entry {
  key: string;
  text: string;
  note?: string;
  mono?: boolean;
  /** true keeps the window open. */
  run: () => boolean | void;
}

/** Ctrl+K, or Cmd+K on a Mac, opens it from anywhere. repo is null outside a ready project. */
export function CommandPalette({ repo, onToggleFiles }: { repo?: Repository | null; onToggleFiles?: () => void }) {
  const query = useAppStore((state) => state.palette);
  const setPalette = useAppStore((state) => state.setPalette);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mac = /Mac|iPhone|iPad/.test(navigator.platform);
      if (event.key.toLowerCase() !== "k" || event.shiftKey || event.altKey || !(mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return;
      // Before the editor, which waits for a second key after this one.
      event.preventDefault();
      event.stopPropagation();
      setPalette(useAppStore.getState().palette === null ? "" : null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [setPalette]);
  return query === null ? null : <Palette initial={query} repo={repo ?? null} onToggleFiles={onToggleFiles} />;
}

function Palette({ initial, repo, onToggleFiles }: { initial: string; repo: Repository | null; onToggleFiles?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const navigate = useNavigate();
  const { fileId, panel, show } = useWorkspace();
  const file = useFileActions();
  const { setPreference } = useTheme();
  const setPalette = useAppStore((state) => state.setPalette);
  const setRepo = useAppStore((state) => state.setRepo);
  const recent = usePanelStore((state) => (repo ? state.recent[repo.id] : undefined));
  const [query, setQuery] = useState(initial);
  const wanted = useDeferredValue(query.trim());
  const [active, setActive] = useState(0);
  const [files, setFiles] = useState<FileRecord[] | null>(null);
  const [symbols, setSymbols] = useState<GraphPayload["nodes"]>([]);
  const [projects, setProjects] = useState<Repository[]>([]);
  const [error, setError] = useState("");

  const repoId = repo?.id;
  const version = repo?.graph_version;
  useEffect(() => {
    let current = true;
    const failed = (reason: unknown) => {
      if (current) setError(reason instanceof Error ? reason.message : "Could not load everything.");
    };
    if (repoId) {
      const key = projectKeyFor(repoId, version);
      cached(key, "tree", () => api.files(repoId)).then((result) => { if (current) setFiles(result.files); }, failed);
      cached(key, "symbols", () => api.graph(repoId, "symbols")).then((result) => { if (current) setSymbols(result.nodes); }, failed);
    }
    api.listRepos().then((result) => { if (current) setProjects(result); }, failed);
    return () => { current = false; };
  }, [repoId, version]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const entries = useMemo(() => {
    const action = (text: string, run: Entry["run"], note?: string): Entry => ({ key: `action:${text}`, text, note, run });
    const go = (to: string) => () => void navigate(to);
    const current = files?.find((item) => item.id === fileId);
    const github = current ? githubFileUrl(repo, current.path) : null;
    const actions = [
      ...(repo && current ? [
        action("Open source", () => file.openSource(current.id), current.name),
        action("Show in graph", () => file.inGraph({ fileId: current.id, full: false }), current.name),
        action("Focus in graph", () => file.focus(current.id), current.name),
        action("Show impact", () => file.showImpact(current.id), current.name),
        action("Ask about this file", () => file.ask({ fileId: current.id }, `Explain ${current.name}.`), current.name),
        action("Trace from this file", () => file.traceFrom(current.id), current.name),
        ...(github ? [action("Open on GitHub", () => void window.open(github, "_blank", "noopener"), current.name)] : []),
      ] : []),
      ...(repo ? [
        action("Go to graph", go(`/r/${repo.id}/graph`)),
        action("Go to overview", go(`/r/${repo.id}/dashboard`)),
        action("Go to guided exploration", go(`/r/${repo.id}/explore`)),
        action("Go to insights", go(`/r/${repo.id}/insights`)),
        action("Compare versions", go(`/r/${repo.id}/compare`)),
        action("Ask Unfold", () => show({ panel: "chat" })),
        ...(panel ? [action("Close side panel", () => show({ panel: null }))] : []),
        ...(onToggleFiles ? [action("Show or hide files", onToggleFiles)] : []),
        action("Analyze this project again", () => {
          api.reanalyze(repo.id).then(setRepo, (reason: unknown) => window.alert(reason instanceof Error ? reason.message : "Could not analyze the project again."));
        }),
      ] : []),
      action("Light theme", () => setPreference("light")),
      action("Dark theme", () => setPreference("dark")),
      action("System theme", () => setPreference("system")),
      action("Add a repository", go("/")),
      action("All repositories", go("/repositories")),
      action("Search GitHub", go("/search")),
      action("Settings", go("/settings")),
    ];
    const folders = new Set<string>();
    for (const item of files ?? []) {
      const parts = item.path.split("/");
      for (let end = 1; end < parts.length; end++) folders.add(`${parts.slice(0, end).join("/")}/`);
    }
    const fileEntry = (item: FileRecord): Entry => ({ key: `file:${item.id}`, text: item.path, mono: true, run: () => file.openSource(item.id) });
    return {
      actions,
      files: (files ?? []).map(fileEntry),
      recent: (recent ?? []).flatMap((item) => files?.find((other) => other.id === item) ?? []).filter((item) => item.id !== fileId).map(fileEntry),
      symbols: symbols.map((node): Entry => ({
        key: `symbol:${node.id}`,
        text: node.data.name,
        note: node.data.path,
        mono: true,
        run: () => file.openSource(String(node.data.fileId), Number(node.data.line)),
      })),
      folders: [...folders].map((path): Entry => ({
        key: `folder:${path}`,
        text: path,
        mono: true,
        run: () => {
          setQuery(path);
          setActive(0);
          return true;
        },
      })),
      projects: projects.filter((item) => item.id !== repo?.id).map((item): Entry => ({
        key: `project:${item.id}`,
        text: item.name,
        note: `${item.saved ? "Saved · " : ""}${item.file_count} files`,
        run: () => void navigate(`/r/${item.id}/graph`),
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- file and show are new on every render but do the same
  }, [files, symbols, projects, recent, repo, fileId, panel]);

  const groups = useMemo(() => {
    if (!wanted) {
      return [
        { title: "Recent files", items: entries.recent.slice(0, 6) },
        { title: "Actions", items: entries.actions },
        { title: "Projects", items: entries.projects.slice(0, 5) },
      ].filter((group) => group.items.length).map((group) => ({ ...group, items: group.items.map((item) => ({ item, hits: [] as number[] })) }));
    }
    return [
      { title: "Files", found: search(wanted, entries.files, (item) => item.text, wanted.includes("/") ? 50 : 12) },
      { title: "Functions and classes", found: search(wanted, entries.symbols, (item) => item.text, 8) },
      { title: "Folders", found: search(wanted, entries.folders, (item) => item.text, 4).filter(({ item }) => item.text !== wanted) },
      { title: "Actions", found: search(wanted, entries.actions, (item) => item.text, 6) },
      { title: "Projects", found: search(wanted, entries.projects, (item) => item.text, 5) },
    ].filter((group) => group.found.length)
      .sort((a, b) => b.found[0].match.score - a.found[0].match.score)
      .map(({ title, found }) => ({ title, items: found.map(({ item, match }) => ({ item, hits: match.hits })) }));
  }, [entries, wanted]);

  const flat = groups.flatMap((group) => group.items);
  const index = Math.min(active, flat.length - 1);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index, groups]);

  const close = () => dialog.current?.close();
  function run(entry: Entry | undefined) {
    if (!entry || entry.run() === true) return;
    close();
  }

  let position = -1;
  return (
    <dialog
      ref={dialog}
      aria-label="Search and commands"
      onClose={() => setPalette(null)}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="mx-auto mb-0 mt-[12vh] w-160 max-w-[calc(100vw-24px)] overflow-hidden rounded-card border border-border bg-surface p-0 text-text shadow-floating backdrop:bg-(--overlay) max-md:mt-3"
    >
      <div className="flex max-h-[min(480px,76vh)] flex-col">
        <label className="flex shrink-0 items-center gap-2 border-b border-border px-3 focus-within:border-accent">
          <Search size={15} className="text-muted" aria-hidden="true" />
          <input
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the window only exists to type in it
            autoFocus
            type="text"
            role="combobox"
            aria-label="Search files, functions and actions"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={index >= 0 ? `${id}-${index}` : undefined}
            autoComplete="off"
            spellCheck={false}
            value={query}
            placeholder={repo ? "Search files, functions and actions" : "Search projects and actions"}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
              if (step && flat.length) {
                event.preventDefault();
                setActive((index + step + flat.length) % flat.length);
              } else if (event.key === "Enter") {
                event.preventDefault();
                run(flat[index]?.item);
              }
            }}
            // The ring would be cut off at the edge of the window; the line below shows the focus.
            style={{ outline: "none" }}
            className="h-11 min-w-0 flex-1 bg-transparent text-[14px] text-text placeholder:text-muted"
          />
          <kbd className="rounded-code border border-border px-1.5 py-0.5 text-[11px] text-secondary">Esc</kbd>
        </label>
        <div ref={list} id={`${id}-list`} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-auto p-1.5">
          {groups.map((group) => (
            <div key={group.title} role="group" aria-label={group.title}>
              <p aria-hidden="true" className="px-2 pb-1 pt-2 text-[11px] font-semibold text-secondary">{group.title}</p>
              {group.items.map(({ item, hits }) => {
                position++;
                const own = position;
                return (
                  <div
                    key={item.key}
                    id={`${id}-${own}`}
                    role="option"
                    aria-selected={own === index}
                    onPointerMove={() => setActive(own)}
                    onClick={() => run(item)}
                    className={`flex cursor-pointer items-baseline gap-3 rounded-control px-2 py-1.5 text-[13px] ${own === index ? "bg-accent-soft" : ""}`}
                  >
                    <span className={`min-w-0 break-all ${item.mono ? "font-mono text-[12px]" : ""}`}><Marked text={item.text} hits={hits} /></span>
                    {item.note ? <span className="ml-auto min-w-0 shrink truncate text-[11px] text-secondary">{item.note}</span> : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <p role="status" className={flat.length && !error ? "sr-only" : "shrink-0 border-t border-border px-3 py-2 text-[12px] text-secondary"}>
          {error || (flat.length ? `${flat.length} results` : repo && !files ? "Loading files…" : "Nothing found.")}
        </p>
      </div>
    </dialog>
  );
}

function Marked({ text, hits }: { text: string; hits: number[] }) {
  const marked = new Set(hits);
  const pieces: { text: string; hit: boolean }[] = [];
  for (let index = 0; index < text.length; index++) {
    const hit = marked.has(index);
    const last = pieces.at(-1);
    if (last?.hit === hit) last.text += text[index];
    else pieces.push({ text: text[index], hit });
  }
  return pieces.map((piece, index) => (piece.hit ? <mark key={index} className="bg-transparent font-semibold text-accent">{piece.text}</mark> : piece.text));
}
