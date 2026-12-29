import type { FileRecord, GraphPayload } from "../../types";
import { importLinks } from "../graph/paths";
import { FileLink, Listing, type FileNode } from "./lists";

export function Relations({ graph, nodes, fileId, file }: { graph: GraphPayload; nodes: Map<string, FileNode>; fileId: string; file: FileRecord | null }) {
  const links = importLinks(graph.edges);
  const byPath = (a: FileNode, b: FileNode) => a.data.path.localeCompare(b.data.path);
  const imports = (links.out.get(fileId) ?? []).map((edge) => nodes.get(edge.target)!).sort(byPath);
  const importedBy = (links.in.get(fileId) ?? []).map((edge) => nodes.get(edge.source)!).sort(byPath);
  const classes = graph.edges.filter((edge) => edge.data?.relationship === "extends" && (edge.source === fileId || edge.target === fileId));
  const row = (node: FileNode) => <li key={node.id}><FileLink node={node} /></li>;
  return (
    <>
      <Listing title="Imports" items={imports} empty="No imports from this repository." render={row} />
      <Listing title="Imported by" items={importedBy} empty="No file in this repository imports it." render={row} />
      {classes.length ? (
        <Listing
          title="Class inheritance"
          items={classes}
          empty=""
          render={(edge) => (
            <li key={edge.id}>
              <FileLink
                node={nodes.get(edge.source === fileId ? edge.target : edge.source)!}
                note={`${edge.source === fileId ? "Extends" : "Is extended by a class through"} ${edge.data?.spec}. Matched by class name, so it can be wrong.`}
              />
            </li>
          )}
        />
      ) : null}
      {file ? <Listing title="External packages" items={file.external_dependencies} empty="None found." render={plain} /> : null}
      {file?.unresolved_dependencies.length ? <Listing title="Imports not found in this repository" items={file.unresolved_dependencies} empty="" render={plain} /> : null}
    </>
  );
}

const plain = (name: string) => <li key={name} className="break-all px-2 py-0.5 font-mono text-[12px] text-secondary">{name}</li>;
