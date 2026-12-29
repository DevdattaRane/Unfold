import { ArrowDown, RefreshCw, Send, Square, Trash2, X } from "lucide-react";
import { isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord } from "../../types";
import { useWorkspace } from "../../workspace/useWorkspace";
import { useFileActions } from "../graph/useFileActions";
import { Button } from "../ui/Button";
import { CopyButton } from "../ui/CopyButton";
import { IconButton } from "../ui/IconButton";
import { fileReference } from "./reference";
import type { SentFile } from "./stream";
import { NO_CHAT, requestBody, useChat, type About, type Message } from "./useChat";

export function ChatPanel({ repoId, projectKey }: { repoId: string; projectKey: string }) {
  const { fileId } = useWorkspace();
  const name = useAppStore((state) => (state.repo?.id === repoId ? state.repo.name : "this project"));
  const { messages, draft, about: chosen, without } = useChat((state) => state.chats[repoId]) ?? NO_CHAT;
  const busy = useChat((state) => state.busy[repoId] ?? false);
  const { set, send, stop, retry, clear } = useChat.getState();
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [available, setAvailable] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [atEnd, setAtEnd] = useState(true);
  const top = useRef(0);

  useEffect(() => {
    let active = true;
    // Without the list the answers have no links, but they can still be read.
    cached(projectKey, "tree", () => api.files(repoId)).then((result) => { if (active) setFiles(result.files); }, () => undefined);
    api.health().then((health) => { if (active) setAvailable(health.gemma_configured); }, () => undefined);
    return () => { active = false; };
  }, [projectKey, repoId]);

  // Someone who came here with a question about a piece of code can type at once.
  useEffect(() => {
    if (useChat.getState().chats[repoId]?.draft) field.current?.focus();
  }, [repoId]);

  // Follow the answer, but not while an earlier part is being read.
  useLayoutEffect(() => {
    if (atEnd && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages, atEnd]);

  const byId = useMemo(() => new Map(files.map((file) => [file.id, file])), [files]);
  const paths = useMemo(() => new Map(files.map((file) => [file.path, file.id])), [files]);
  // Lines and paths belong to the file they were chosen in.
  const about: About | null = chosen && chosen.fileId === fileId ? chosen : fileId && byId.has(fileId) && without !== fileId ? { fileId } : null;
  const open = about ? byId.get(about.fileId) : undefined;
  const last = messages.at(-1);

  function ask(text: string) {
    if (!text.trim() || busy || !available) return;
    set(repoId, { draft: "" });
    setAtEnd(true);
    void send(repoId, text.trim(), about);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface text-[13px]">
      <header data-guide-target="chat-panel" className="flex shrink-0 items-center justify-between border-b border-border px-3 py-1.5">
        <h2 className="min-w-0 truncate font-semibold text-text">Ask Unfold <span className="font-normal text-secondary">about {name}</span></h2>
        {messages.length ? (
          <IconButton label="Clear conversation" onClick={() => { if (window.confirm("Clear this conversation? It cannot be brought back.")) clear(repoId); }}><Trash2 size={14} /></IconButton>
        ) : null}
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={box}
          role="log"
          // Every new word would be read aloud. The status below says when the answer is there.
          aria-live="off"
          aria-label="Conversation"
          tabIndex={0}
          onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
            // Even a small move up means that someone wants to read there.
            setAtEnd(scrollTop >= top.current && scrollHeight - scrollTop - clientHeight < 40);
            top.current = scrollTop;
          }}
          className="min-h-0 flex-1 space-y-3 overflow-auto p-3"
        >
          {!available ? <p className="rounded-card border border-border bg-surface-raised px-3 py-2 text-secondary">AI answers are not set up on this Unfold. The graph, tracing, impact and source work without them.</p> : null}
          {messages.length ? messages.map((message, index) => (
            <Bubble
              key={index}
              message={message}
              paths={paths}
              byId={byId}
              // After a refresh nobody is waiting for the answer any more.
              problem={message.pending && !busy ? "The page was closed before the answer ended." : message.problem}
              onRetry={message === last && !busy && available ? () => void retry(repoId) : undefined}
            />
          )) : (
            <>
              <p className="text-secondary">Ask about the structure, a file or how something works. Answers are written by AI and can be wrong. The links lead to the code, so you can check.</p>
              {available ? (
                <div className="flex flex-wrap gap-1.5">
                  {suggestions(files, open, about).map((text) => <Button key={text} size="sm" className="h-auto! py-1 text-left whitespace-normal" onClick={() => ask(text)}>{text}</Button>)}
                </div>
              ) : null}
            </>
          )}
        </div>
        {atEnd ? null : <Button size="sm" className="absolute bottom-2 left-1/2 -translate-x-1/2 shadow-floating" onClick={() => setAtEnd(true)}><ArrowDown size={12} /> Newest</Button>}
      </div>
      <p role="status" className="sr-only">{busy ? "Writing the answer" : last?.role === "assistant" ? last.problem ?? "The answer is ready" : ""}</p>
      <form
        className="shrink-0 space-y-2 border-t border-border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          ask(draft);
        }}
      >
        {open && about ? (
          <div role="group" aria-label="Attached to the question" className="flex flex-wrap gap-1.5">
            <Chip label={open.path} text={open.name} onRemove={() => set(repoId, { about: null, without: open.id })} />
            {about.lines ? <Chip label="The selected lines" text={about.lines[0] === about.lines[1] ? `Line ${about.lines[0]}` : `Lines ${about.lines[0]}–${about.lines[1]}`} onRemove={() => set(repoId, { about: { ...about, lines: undefined } })} /> : null}
            {about.path ? <Chip label={about.path.map((id) => byId.get(id)?.path).join(" → ")} text={`Path of ${about.path.length} files`} onRemove={() => set(repoId, { about: { ...about, path: undefined } })} /> : null}
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          <textarea
            ref={field}
            data-guide-target="chat-input"
            aria-label="Your question"
            aria-describedby="chat-keys"
            value={draft}
            rows={2}
            maxLength={8000}
            placeholder={open ? `Ask about ${open.name}` : "Ask about this project"}
            onChange={(event) => set(repoId, { draft: event.target.value })}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              ask(draft);
            }}
            className="max-h-40 min-h-13 min-w-0 flex-1 resize-none rounded-control border border-input bg-surface px-3 py-1.5 text-text field-sizing-content placeholder:text-muted"
          />
          {busy
            ? <Button aria-label="Stop the answer" title="Stop the answer" onClick={() => stop(repoId)}><Square size={14} fill="currentColor" /></Button>
            : <Button type="submit" variant="primary" aria-label="Send" title="Send" disabled={!draft.trim() || !available}><Send size={14} /></Button>}
        </div>
        <div data-guide-target="chat-context" className="text-[12px] text-secondary">
          <p id="chat-keys">Enter sends, Shift+Enter starts a new line. Your question and parts of matching files go to Google’s AI service.</p>
          <Preview key={`${draft}|${JSON.stringify(about)}|${messages.length}`} repoId={repoId} text={draft} about={about} history={messages} />
        </div>
      </form>
    </div>
  );
}

function Chip({ label, text, onRemove }: { label: string; text: string; onRemove: () => void }) {
  return (
    <span title={label} className="inline-flex max-w-full items-center rounded-control border border-border bg-surface-raised pl-2 text-[12px] text-text">
      <span className="truncate">{text}</span>
      <button type="button" aria-label={`Do not send: ${text}`} onClick={onRemove} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-control text-secondary hover:text-text"><X size={12} /></button>
    </span>
  );
}

/** Shows the exact text that a question would send. It is only made when someone opens it. */
function Preview({ repoId, text, about, history }: { repoId: string; text: string; about: About | null; history: Message[] }) {
  const [result, setResult] = useState<{ files: SentFile[]; text: string } | null>(null);
  const [error, setError] = useState("");
  return (
    <details onToggle={(event) => {
      if (!event.currentTarget.open || result) return;
      api.chatContext(repoId, requestBody(text.trim() || "(your question)", about, history)).then(setResult, (reason: Error) => setError(reason.message));
    }}>
      <summary className="w-fit cursor-pointer rounded-code py-1 text-accent">See what is sent</summary>
      {error ? <p role="alert" className="text-danger">{error}</p> : !result ? <p role="status">Loading…</p> : (
        <div className="max-h-60 overflow-auto">
          <Sent files={result.files} />
          <p className="mt-1">Also the list of technologies, entry points and most connected files, and the last 8 messages. This is the whole text:</p>
          <pre tabIndex={0} aria-label="The whole text" className="mt-1 max-h-40 overflow-auto rounded-control border border-border bg-surface-raised p-2 font-mono text-[11px] whitespace-pre-wrap">{result.text}</pre>
        </div>
      )}
    </details>
  );
}

function Sent({ files }: { files: SentFile[] }) {
  const { openSource } = useFileActions();
  if (!files.length) return <p>No file was sent.</p>;
  return (
    <ul className="mt-1 space-y-0.5">
      {files.map((file) => (
        <li key={`${file.path}:${file.first}`}>
          <button type="button" onClick={() => openSource(file.id, file.first > 1 ? file.first : undefined)} className="cursor-pointer break-all text-left font-mono text-accent hover:underline">{file.path}</button>
          {" "}{file.first === 1 && file.last === file.total ? "whole file" : `lines ${file.first}–${file.last} of ${file.total}`}, {file.why}{file.hidden ? ", secrets hidden" : ""}
        </li>
      ))}
    </ul>
  );
}

function Bubble({ message, paths, byId, problem, onRetry }: {
  message: Message;
  paths: Map<string, string>;
  byId: Map<string, FileRecord>;
  problem?: string;
  onRetry?: () => void;
}) {
  if (message.role === "user") {
    const file = message.about ? byId.get(message.about.fileId) : undefined;
    return (
      <div className="ml-8 rounded-card bg-accent-soft px-3 py-2 text-text">
        <p className="break-words whitespace-pre-wrap">{message.content}</p>
        {file ? <p className="mt-1 break-all text-[11px] text-secondary">{file.path}{message.about?.lines ? `, lines ${message.about.lines.join("–")}` : ""}{message.about?.path ? `, path of ${message.about.path.length} files` : ""}</p> : null}
      </div>
    );
  }
  return (
    <div className="mr-3 text-text">
      {message.content ? <Answer text={message.content} paths={paths} /> : problem ? null : <p className="text-secondary">Reading the project…</p>}
      {problem ? <p role={message.stopped ? undefined : "alert"} className={`mt-1 ${message.stopped ? "text-secondary" : "text-danger"}`}>{problem}{message.content ? " The part above was kept." : ""}</p> : null}
      {message.pending && !problem ? null : (
        <div className="mt-1 text-[12px] text-secondary">
          {message.files ? (
            <details>
              <summary className="w-fit cursor-pointer rounded-code">Written by AI from {message.files.length} {message.files.length === 1 ? "part" : "parts"} of the code</summary>
              <Sent files={message.files} />
            </details>
          ) : null}
          <div className="mt-1 -ml-2 flex flex-wrap">
            {message.content ? <CopyButton label="Copy answer" text={message.content}>Copy</CopyButton> : null}
            {onRetry ? <Button variant="ghost" size="sm" onClick={onRetry}><RefreshCw size={12} /> {problem ? "Try again" : "Answer again"}</Button> : null}
          </div>
        </div>
      )}
    </div>
  );
}

function Answer({ text, paths }: { text: string; paths: Map<string, string> }) {
  const { openSource } = useFileActions();
  const components = useMemo<Components>(() => {
    const link = (target: string, children: ReactNode) => {
      const file = fileReference(target, paths);
      if (!file) return null;
      if (file === "unknown") return <><code>{children}</code> <span className="text-[11px] text-secondary">(not found in this project)</span></>;
      return <button type="button" title={`Open ${file.path}${file.line ? `, line ${file.line}` : ""}`} className="cursor-pointer break-all text-left font-mono text-[12px] text-accent hover:underline" onClick={() => openSource(file.id, file.line)}>{children}</button>;
    };
    return {
      code: ({ children }) => (typeof children === "string" && !children.includes("\n") && paths.size ? link(children, children) : null) ?? <code>{children}</code>,
      pre: ({ children }) => (
        <div className="relative">
          <pre tabIndex={0}>{children}</pre>
          <CopyButton label="Copy code" text={isValidElement<{ children?: ReactNode }>(children) ? String(children.props.children) : ""} className="absolute right-1 top-1 bg-surface-raised" />
        </div>
      ),
      a: ({ href = "", children }) => link(readable(href), children) ?? <a href={href} title={href} target="_blank" rel="noreferrer">{children}</a>,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openSource is new on every render but does the same
  }, [paths]);
  // A picture would be loaded from any address the text names, and could carry project content there.
  return <div className="markdown-body leading-5"><Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={components}>{text}</Markdown></div>;
}

/** The parser writes some letters of a path as %20 and the like. */
function readable(href: string) {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}

/** Questions that fit what is open, with names from this project. */
function suggestions(files: FileRecord[], open: FileRecord | undefined, about: About | null): string[] {
  if (about?.lines) return ["Explain the selected lines.", "What could go wrong in these lines?"];
  if (about?.path) return ["Explain how these files work together."];
  if (open) return [`Explain ${open.name}.`, ...(open.in_degree ? [`What could a change in ${open.name} affect?`] : []), `Which parts of ${open.name} should I read first?`];
  const central = files.reduce<FileRecord | null>((best, file) => (file.in_degree > (best?.in_degree ?? 0) ? file : best), null);
  const folders = new Map<string, number>();
  for (const file of files) if (file.analyzed && file.path.includes("/")) folders.set(file.path.split("/")[0], (folders.get(file.path.split("/")[0]) ?? 0) + 1);
  const [first, second] = [...folders].sort((a, b) => b[1] - a[1]).map(([folder]) => folder);
  return [
    "What does this project do?",
    "Where should I start reading?",
    ...(second ? [`How do ${first} and ${second} work together?`] : []),
    ...(central ? [`Why do so many files use ${central.name}?`] : []),
  ];
}
