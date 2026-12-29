import { useState } from "react";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord, GraphPayload } from "../../types";
import { whyInferred } from "../graph/evidence";
import { EvidenceLink } from "../graph/EvidenceLink";
import { importLinks, type Edge } from "../graph/paths";
import { Button } from "../ui/Button";
import { FileLink, Listing, type FileNode } from "./lists";

export function Relations({ graph, nodes, fileId, file }: { graph: GraphPayload; nodes: Map<string, FileNode>; fileId: string; file: FileRecord | null }) {
  const links = importLinks(graph.edges);
  const other = (edge: Edge) => nodes.get(edge.source === fileId ? edge.target : edge.source)!;
  const link = (id: string) => ({ id, path: nodes.get(id)!.data.path });
  const sorted = (edges: Edge[] = []) => [...edges].sort((a, b) => other(a).data.path.localeCompare(other(b).data.path));
  const classes = graph.edges.filter((edge) => edge.data?.relationship === "extends" && (edge.source === fileId || edge.target === fileId));
  const row = (edge: Edge) => <li key={edge.id}><FileLink node={other(edge)}><EvidenceLink short from={link(edge.source)} evidence={edge.data} /></FileLink></li>;
  const named = (name: string) => (
    <li key={name} className="flex items-center gap-1 px-2 py-0.5 pr-1">
      <span className="min-w-0 flex-1 wrap-anywhere font-mono text-[12px] text-secondary">{name}</span>
      <EvidenceLink short from={link(fileId)} evidence={{ line: file?.import_lines?.[name] }} />
    </li>
  );
  return (
    <>
      <Listing title="Imports" items={sorted(links.out.get(fileId))} empty="No imports from this repository." render={row} />
      <Listing title="Imported by" items={sorted(links.in.get(fileId))} empty="No file in this repository imports it." render={row} />
      {classes.length ? (
        <Listing
          title="Class inheritance"
          items={classes}
          empty=""
          render={(edge) => (
            <li key={edge.id}>
              <FileLink node={other(edge)} note={`${edge.source === fileId ? "Extends" : "Is extended by a class through"} ${edge.data?.spec}. ${whyInferred(edge.data) ?? ""}`}>
                <EvidenceLink short from={link(edge.source)} evidence={edge.data} />
              </FileLink>
            </li>
          )}
        />
      ) : null}
      {file?.unresolved_dependencies.length ? <Listing title="Imports not found in this repository" items={file.unresolved_dependencies} empty="" render={named} /> : null}
      {file ? <Listing title="External packages" items={file.external_dependencies} empty="None found." render={named} /> : null}
      {graph.edges.length && !graph.edges.some((edge) => edge.data?.line) ? <OldAnalysis /> : null}
    </>
  );
}

/** Projects from before the lines were kept get them with a new analysis. */
function OldAnalysis() {
  const repo = useAppStore((state) => state.repo);
  const setRepo = useAppStore((state) => state.setRepo);
  const [error, setError] = useState("");
  const again = () => repo && api.reanalyze(repo.id).then(setRepo, (reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not analyze the project again."));
  return (
    <div className="space-y-1.5 border-t border-border pt-3 text-[12px] text-secondary">
      <p>This project was analyzed before Unfold kept the line of every import.</p>
      <Button size="sm" onClick={() => void again()}>Analyze again to get the lines</Button>
      {error ? <p role="alert" className="text-danger">{error}</p> : null}
    </div>
  );
}
