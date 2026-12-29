import { useMemo } from "react";
import { MessageSquare, Route } from "lucide-react";
import type { GraphPayload } from "../../types";
import { useBesideGraph, useWorkspace } from "../../workspace/useWorkspace";
import { EvidenceLink } from "../graph/EvidenceLink";
import { partIndex, partName, partsOf } from "../graph/parts";
import { importLinks, reach } from "../graph/paths";
import { useFileActions } from "../graph/useFileActions";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { SegmentedControl } from "../ui/SegmentedControl";
import { FileLink, Listing, type FileNode } from "./lists";

const DEPTHS = [
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "all", label: "All" },
] as const;

export function Impact({ graph, nodes, fileId }: { graph: GraphPayload; nodes: Map<string, FileNode>; fileId: string }) {
  const { depth, show } = useWorkspace();
  const { ask } = useFileActions();
  // On the graph page the same control stands above the graph, unless a phone shows only this panel.
  const besideGraph = useBesideGraph();
  const reached = [...reach(importLinks(graph.edges), fileId, "in", depth ?? Infinity)].slice(1);
  const direct = reached.filter(([, { steps }]) => steps === 1).length;
  const index = useMemo(() => partIndex(partsOf([...nodes].map(([id, node]) => ({ id, path: node.data.path })))), [nodes]);
  const groups = new Map<string, typeof reached>();
  for (const item of reached) {
    const name = index[item[0]];
    groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  return (
    <>
      <div className={`flex flex-wrap items-center justify-between gap-2 ${besideGraph ? "md:hidden" : ""}`}>
        <span className="text-secondary">Steps to follow</span>
        <SegmentedControl label="Steps to follow" value={depth ? (String(depth) as "1" | "2" | "3") : "all"} options={DEPTHS} onChange={(value) => show({ depth: value === "all" ? null : Number(value) })} />
      </div>
      <p role="status">
        {reached.length
          ? <><strong>{reached.length} {reached.length === 1 ? "file" : "files"}</strong> could be affected: {direct} directly, {reached.length - direct} through other files.</>
          : "No file in this repository imports this one."}
      </p>
      {[...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([name, items]) => (
        <Listing
          key={name}
          title={partName(name)}
          items={items}
          empty=""
          render={([id, { steps, edge }]) => (
            <li key={id}>
              <FileLink node={nodes.get(id)!} note={steps === 1 ? "Imports this file" : `${steps} steps, through ${nodes.get(edge!.target)!.data.name}`}>
                <EvidenceLink short from={{ id, path: nodes.get(id)!.data.path }} evidence={edge!.data} />
                {steps > 1 ? (
                  <IconButton label={`Show the path from ${nodes.get(id)!.data.name}`} onClick={() => show({ section: "trace", from: id, to: fileId, anyDirection: false })}>
                    <Route size={14} />
                  </IconButton>
                ) : null}
              </FileLink>
            </li>
          )}
        />
      ))}
      {reached.length ? <Button size="sm" onClick={() => ask({ fileId }, `What could a change in ${nodes.get(fileId)?.data.name} affect?`)}><MessageSquare size={13} /> Ask about the impact</Button> : null}
      <p className="text-[12px] text-secondary">Based on static imports. Not every change breaks these files, and connections made while the program runs are not seen.</p>
    </>
  );
}
