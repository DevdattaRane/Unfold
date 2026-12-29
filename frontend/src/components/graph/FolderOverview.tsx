import { useEffect, useMemo, useState } from "react";
import { Folder, ArrowLeft, ChevronRight } from "lucide-react";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import { useAppStore } from "../../store/useAppStore";
import type { GraphPayload } from "../../types";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { PathText } from "../ui/PathText";

export function FolderOverview({ repoId, projectKey, graph, openFile }: { repoId: string; projectKey: string; graph: GraphPayload; openFile: (id: string) => void }) {
  const place = useAppStore((state) => state.mapPlace);
  const setMapPlace = useAppStore((state) => state.setMapPlace);
  const folderId = place.projectKey === projectKey ? place.group : "";
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<GraphPayload["nodes"] | null>(null);
  const [error, setError] = useState("");
  const browsing = Boolean(folderId);
  useEffect(() => {
    if (!browsing || files) return;
    let active = true;
    cached(projectKey, "files", () => api.graph(repoId, "files")).then(result => {
      if (!active) return;
      setFiles(result.nodes);
      setError("");
    }).catch(() => {
      if (active) setError("Could not load files.");
    });
    return () => { active = false; };
  }, [repoId, projectKey, browsing, files]);
  const folders = [...graph.nodes].sort((a, b) =>
    (b.data.fileIds?.length ?? 0) - (a.data.fileIds?.length ?? 0) || a.data.name.localeCompare(b.data.name)
  );
  const current = folders.find(folder => folder.id === folderId);
  const targets = new Set(graph.edges.filter(edge => edge.source === folderId).map(edge => edge.target));
  const sources = new Set(graph.edges.filter(edge => edge.target === folderId).map(edge => edge.source));

  function choose(id: string) {
    setMapPlace({ projectKey, group: id, steps: [] });
    setQuery("");
  }

  const connections = (ids: Set<string>, heading: string) => (
    <section className="rounded-card border border-border bg-surface p-4">
      <h3 className="mb-2 text-sm font-medium">{heading}</h3>
      <div className="flex flex-wrap gap-2">
        {folders.filter(folder => ids.has(folder.id)).map(folder =>
          <Button key={folder.id} size="sm" onClick={() => choose(folder.id)}>{folder.data.name}</Button>
        )}
        {!ids.size && <span className="text-sm text-secondary">None detected</span>}
      </div>
    </section>
  );

  return <div className="h-full overflow-auto bg-bg p-5 text-text">
    <div className="@container mx-auto max-w-4xl space-y-4">
      {current ? <>
        <Button variant="accent" className="-ml-3" onClick={() => choose("")}><ArrowLeft size={14}/> All folders</Button>
        <h2 className="text-xl font-semibold">{current.data.name}</h2>
        <div className="grid gap-3 @lg:grid-cols-2">
          {connections(targets, "Depends on these folders")}
          {connections(sources, "Used by these folders")}
        </div>
        <FolderFiles key={current.id} files={files} error={error} fileIds={current.data.fileIds ?? []} openFile={openFile} />
      </> : <>
        <h2 className="text-xl font-semibold">Repository folders</h2>
        <Input aria-label="Find a folder" placeholder="Find a folder" value={query} onChange={event => setQuery(event.target.value)} />
        <div className="grid gap-2 @lg:grid-cols-2">
          {folders.filter(folder => folder.data.name.toLowerCase().includes(query.trim().toLowerCase())).map(folder =>
            <button key={folder.id} onClick={() => choose(folder.id)} className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 text-left text-[13px] transition-colors hover:bg-surface-hover">
              <Folder size={18} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 truncate">{folder.data.name}</span>
              <span className="text-xs text-secondary">{folder.data.fileIds?.length ?? 0} files</span><ChevronRight size={14}/>
            </button>
          )}
        </div>
        {!folders.some(folder => folder.data.name.toLowerCase().includes(query.trim().toLowerCase())) && <p className="text-sm text-secondary">No matching folders.</p>}
      </>}
    </div>
  </div>;
}

function FolderFiles({ files, fileIds, openFile, error }: {
  files: GraphPayload["nodes"] | null;
  fileIds: string[];
  openFile: (id: string) => void;
  error: string;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const members = useMemo(() => {
    const ids = new Set(fileIds);
    return (files ?? []).filter(file => ids.has(file.id)).sort((a, b) => a.data.path.localeCompare(b.data.path));
  }, [files, fileIds]);
  const matches = members.filter(file => file.data.path.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="space-y-2">
    <h3 className="font-medium">Files in this folder</h3>
    <Input aria-label="Find a file" placeholder="Find a file by name or path" value={query} onChange={event => { setQuery(event.target.value); setLimit(20); }} />
    {error ? <p role="alert" className="text-sm text-danger">{error}</p> : !files ? <p role="status">Loading files…</p> : !matches.length ? <p>No matching files.</p> : <>
      {matches.slice(0, limit).map(file => <button key={file.id} onClick={() => openFile(file.id)} className="block w-full cursor-pointer rounded-control bg-surface px-3 py-2 text-left hover:bg-surface-hover"><PathText path={file.data.path} /></button>)}
      {matches.length > limit && <Button variant="accent" onClick={() => setLimit(limit + 20)}>Show more files</Button>}
    </>}
  </section>;
}
