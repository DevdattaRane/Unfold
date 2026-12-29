import { FileCode2, Focus, Route } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { cached, projectKeyFor } from "../../services/projectCache";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord, GraphPayload } from "../../types";
import type { Section } from "../../workspace/address";
import { useBesideGraph, useWorkspace } from "../../workspace/useWorkspace";
import { CategoryIcon } from "../graph/CategoryIcon";
import { useFileActions } from "../graph/useFileActions";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/states";
import { AiSummary } from "./AiSummary";
import { Impact } from "./Impact";
import { FileLink, Listing, type FileNode } from "./lists";
import { Relations } from "./Relations";
import { Symbols } from "./Symbols";
import { Trace } from "./Trace";

const SECTIONS: [Section, string][] = [
  ["relations", "Relations"],
  ["symbols", "Symbols"],
  ["impact", "Impact"],
  ["trace", "Trace"],
  ["about", "Details"],
];

export function FilePanel({ repoId }: { repoId: string }) {
  const { fileId } = useWorkspace();
  const projectKey = projectKeyFor(repoId, useAppStore((state) => state.repo?.graph_version));
  const [graph, setGraph] = useState<{ data: GraphPayload; nodes: Map<string, FileNode> } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    cached(projectKey, "files", () => api.graph(repoId, "files"))
      .then((data) => { if (active) setGraph({ data, nodes: new Map(data.nodes.map((node) => [node.id, node])) }); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load the connections."); });
    return () => { active = false; };
  }, [projectKey, repoId]);

  if (error) return <ErrorState message={error} />;
  if (!graph) return <p role="status" className="text-[13px] text-secondary">Loading file details…</p>;
  if (!fileId) {
    const central = [...graph.nodes.values()].filter((node) => node.data.dependents).sort((a, b) => b.data.dependents! - a.data.dependents!);
    return (
      <div className="space-y-4 text-[13px]">
        <p className="text-secondary">Choose a file in the graph or the Files panel to see what it uses and what uses it.</p>
        {central.length ? (
          <Listing title="Most used files" items={central.slice(0, 5)} empty="" render={(node) => <li key={node.id}><FileLink node={node} note={`Imported by ${node.data.dependents} files`} /></li>} />
        ) : null}
      </div>
    );
  }
  return <OpenFile key={fileId} repoId={repoId} projectKey={projectKey} fileId={fileId} graph={graph.data} nodes={graph.nodes} />;
}

function OpenFile({ repoId, projectKey, fileId, graph, nodes }: { repoId: string; projectKey: string; fileId: string; graph: GraphPayload; nodes: Map<string, FileNode> }) {
  const { section, show } = useWorkspace();
  const actions = useFileActions();
  const besideGraph = useBesideGraph();
  const [file, setFile] = useState<FileRecord | null>(null);
  const [error, setError] = useState("");
  const node = nodes.get(fileId);

  useEffect(() => {
    let active = true;
    api.file(repoId, fileId)
      .then((result) => { if (active) setFile(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load file details."); });
    return () => { active = false; };
  }, [fileId, repoId]);

  if (!node) return error ? <ErrorState message={error} /> : <p role="status" className="text-[13px] text-secondary">Loading file details…</p>;
  const { data } = node;
  return (
    <article className="space-y-4 text-[13px] text-text">
      <header data-guide-target="details-file">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          <CategoryIcon category={data.category} size={16} />
          <span className="min-w-0 break-all">{data.name}</span>
        </h2>
        <p className="break-all font-mono text-[11px] text-secondary">{data.path}</p>
        <p className="mt-1 text-[12px] text-secondary">{data.category} · {data.linesOfCode} lines · {data.dependencyCount} imports · used by {data.dependents ?? 0}</p>
        <div data-guide-target="details-actions" className="mt-2 flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => actions.openSource(fileId)}><FileCode2 size={13} /> Open source</Button>
          <Button size="sm" className={besideGraph ? "md:hidden" : ""} onClick={() => actions.focus(fileId)}><Focus size={13} /> Focus in graph</Button>
          <Button size="sm" onClick={() => actions.traceFrom(fileId)}><Route size={13} /> Trace from here</Button>
        </div>
      </header>
      <div role="group" aria-label="About this file" data-guide-target="details-views" className="flex flex-wrap gap-x-0.5 border-b border-border">
        {SECTIONS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={section === value}
            onClick={() => show({ section: value })}
            className={`-mb-px cursor-pointer border-b-2 px-2 py-1.5 text-[12px] ${section === value ? "border-accent font-medium text-accent" : "border-transparent text-secondary hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div data-guide-target="details-content" className="space-y-4">
        {error ? <p role="alert" className="text-danger">{error}</p> : null}
        {section === "relations" ? <Relations graph={graph} nodes={nodes} fileId={fileId} file={file} />
          : section === "impact" ? <Impact graph={graph} nodes={nodes} fileId={fileId} />
          : section === "trace" ? <Trace graph={graph} nodes={nodes} fileId={fileId} />
          : !file ? (error ? null : <p role="status" className="text-secondary">Loading file details…</p>)
          : section === "symbols" ? <Symbols repoId={repoId} projectKey={projectKey} file={file} />
          : <About repoId={repoId} file={file} />}
      </div>
    </article>
  );
}

function About({ repoId, file }: { repoId: string; file: FileRecord }) {
  const facts: [string, string][] = [
    ["Type", file.category],
    ["File ending", file.extension || "None"],
    ["Lines of code", String(file.lines_of_code)],
    ["Size", file.size_bytes < 1024 ? `${file.size_bytes} bytes` : `${(file.size_bytes / 1024).toFixed(1)} KB`],
    ["Connection rank", String(file.rank)],
    ["Analysis", file.parse_error ? "Failed" : file.analyzed ? "Imports and exports read" : "Listed only, the content is not analyzed"],
  ];
  return (
    <>
      {file.is_entry ? <Badge tone="info">Likely entry point</Badge> : null}
      {file.parse_error ? <p role="alert" className="text-danger">{file.parse_error}</p> : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-secondary">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <AiSummary repoId={repoId} fileId={file.id} saved={file.summary ?? ""} />
    </>
  );
}
