import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import type { FileRecord, TreeNode } from "../../types";
import { IconButton } from "../ui/IconButton";
import { Input } from "../ui/Input";
import { ErrorState } from "../ui/states";

interface Selection {
  id: string | null;
  path: string;
  onSelect: (id: string) => void;
}

export function FileExplorer({ repoId, projectKey, selectedId, onSelect, onClose }: {
  repoId: string;
  projectKey: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [data, setData] = useState<{ tree: TreeNode; files: FileRecord[] } | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    cached(projectKey, "tree", () => api.files(repoId))
      .then((result) => {
        if (active) setData(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repository files.");
      });
    return () => {
      active = false;
    };
  }, [repoId, projectKey]);

  const search = query.trim().toLowerCase();
  const matches = useMemo(
    () => (search ? data?.files.filter((file) => file.path.toLowerCase().includes(search)) ?? [] : []),
    [data, search],
  );
  const path = data?.files.find((file) => file.id === selectedId)?.path ?? "";
  const selection = { id: selectedId, path, onSelect };

  return (
    <>
      <header className="flex shrink-0 items-center justify-between py-2 pl-3 pr-2">
        <h2 className="text-[13px] font-semibold text-text">Files</h2>
        <IconButton label="Close files" onClick={onClose}>
          <X size={14} />
        </IconButton>
      </header>
      <div className="shrink-0 px-3 pb-2">
        <Input type="search" icon={<Search size={13} />} aria-label="Search files" placeholder="Search files" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-3 text-[12px]">
        {error ? <ErrorState message={error} /> : null}
        {!data && !error ? <p role="status" className="px-1 py-2 text-secondary">Loading files…</p> : null}
        {search ? (
          data && !matches.length ? <p className="px-1 py-2 text-secondary">No matching files.</p> : matches.map((file) => (
            <FileRow key={file.id} id={file.id} label={file.path} depth={0} selection={selection} />
          ))
        ) : data?.tree.children?.map((node) => <Entry key={node.path} node={node} depth={0} selection={selection} />)}
      </div>
    </>
  );
}

const indent = (depth: number): CSSProperties => ({ paddingLeft: 4 + depth * 12 });

function Entry({ node, depth, selection }: { node: TreeNode; depth: number; selection: Selection }) {
  if (node.type === "directory") return <Folder node={node} depth={depth} selection={selection} />;
  return node.id ? <FileRow id={node.id} label={node.name} depth={depth} selection={selection} /> : null;
}

function Folder({ node, depth, selection }: { node: TreeNode; depth: number; selection: Selection }) {
  const holdsSelection = selection.path.startsWith(`${node.path}/`);
  const [open, setOpen] = useState(depth === 0 || holdsSelection);
  const [shownFor, setShownFor] = useState(selection.path);
  // Show a newly opened file, but let the user close its folder afterwards.
  if (shownFor !== selection.path) {
    setShownFor(selection.path);
    if (holdsSelection) setOpen(true);
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        title={node.path}
        style={indent(depth)}
        className="flex h-6 w-full cursor-pointer items-center gap-1 rounded-code pr-1 text-left text-text hover:bg-surface-hover"
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown size={12} className="shrink-0 text-muted" /> : <ChevronRight size={12} className="shrink-0 text-muted" />}
        <span className="truncate">{node.name}</span>
      </button>
      {open ? node.children?.map((child) => <Entry key={child.path} node={child} depth={depth + 1} selection={selection} />) : null}
    </div>
  );
}

function FileRow({ id, label, depth, selection }: { id: string; label: string; depth: number; selection: Selection }) {
  const row = useRef<HTMLButtonElement>(null);
  const selected = id === selection.id;
  useEffect(() => {
    if (selected) row.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <button
      ref={row}
      type="button"
      aria-current={selected ? "true" : undefined}
      title={label}
      style={indent(depth)}
      className={`flex h-6 w-full cursor-pointer items-center rounded-code pr-1 text-left font-mono ${
        selected ? "bg-accent-soft text-accent" : "text-secondary hover:bg-surface-hover hover:text-text"
      }`}
      onClick={() => selection.onSelect(id)}
    >
      <span className="ml-4 truncate">{label}</span>
    </button>
  );
}
