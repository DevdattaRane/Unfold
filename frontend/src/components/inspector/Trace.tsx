import { ArrowUpDown, MessageSquare } from "lucide-react";
import { useId, useState } from "react";
import type { GraphPayload } from "../../types";
import { useWorkspace } from "../../workspace/useWorkspace";
import { EvidenceLink } from "../graph/EvidenceLink";
import { findPath, importLinks } from "../graph/paths";
import { useFileActions } from "../graph/useFileActions";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { FileLink, type FileNode } from "./lists";

export function Trace({ graph, nodes, fileId }: { graph: GraphPayload; nodes: Map<string, FileNode>; fileId: string }) {
  const { from: chosenFrom, to, anyDirection, show } = useWorkspace();
  const { ask } = useFileActions();
  const from = chosenFrom ?? (to ? null : fileId);
  const links = importLinks(graph.edges);
  const path = from && to ? findPath(links, from, to, anyDirection) : null;
  const name = (id: string) => nodes.get(id)?.data.name ?? "this file";
  const swap = () => show({ from: to, to: from });
  return (
    <>
      <div className="space-y-2">
        <FilePicker label="From" nodes={nodes} value={from} onChange={(id) => show({ from: id })} />
        <FilePicker label="To" nodes={nodes} value={to} onChange={(id) => show({ from, to: id })} />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={!from && !to} onClick={swap}><ArrowUpDown size={13} /> Swap</Button>
          <Button size="sm" variant="ghost" disabled={!chosenFrom && !to} onClick={() => show({ from: null, to: null, anyDirection: false })}>Clear</Button>
        </div>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" className="accent-accent" checked={anyDirection} onChange={(event) => show({ anyDirection: event.target.checked })} />
          Ignore the direction of imports
        </label>
      </div>
      {!from || !to ? (
        <p className="text-secondary">Choose two files to see how one reaches the other through imports.</p>
      ) : from === to ? (
        <p className="text-secondary">Both ends are the same file.</p>
      ) : path ? (
        <section>
          <h3 className="mb-1 text-[12px] font-semibold text-text">{anyDirection ? "Shortest connection" : "Shortest import path"}, {path.length - 1} {path.length === 2 ? "step" : "steps"}</h3>
          <ol className="-mx-2">
            {path.map(({ id, edge }) => (
              <li key={id}>
                {edge ? <p className="flex flex-wrap items-center gap-x-1 pl-4 text-[11px] text-secondary">↓ {edge.target === id ? "imports" : "is imported by"} <EvidenceLink from={{ id: edge.source, path: nodes.get(edge.source)!.data.path }} evidence={edge.data} /></p> : null}
                <FileLink node={nodes.get(id)!} />
              </li>
            ))}
          </ol>
          <Button size="sm" className="mt-2" onClick={() => ask({ fileId, path: path.map(({ id }) => id) }, "Explain how these files work together.")}><MessageSquare size={13} /> Ask about this path</Button>
        </section>
      ) : (
        <div role="status" className="space-y-2">
          <p>{name(from)} does not reach {name(to)} through imports{anyDirection ? ", in any direction" : ""}.</p>
          {!anyDirection && findPath(links, to, from) ? <Button size="sm" onClick={swap}>There is a path the other way. Show it</Button> : null}
        </div>
      )}
      <p className="text-[12px] text-secondary">Static imports only. This is not the order in which the program runs.</p>
    </>
  );
}

function FilePicker({ label, nodes, value, onChange }: { label: string; nodes: Map<string, FileNode>; value: string | null; onChange: (id: string) => void }) {
  const list = useId();
  const path = (value && nodes.get(value)?.data.path) || "";
  const [text, setText] = useState<string | null>(null);
  const unknown = text !== null && text !== "" && ![...nodes.values()].some((node) => node.data.path.includes(text));
  return (
    <label className="block">
      <span className="mb-0.5 flex justify-between text-secondary">
        {label}
        {unknown ? <span role="status">No file with this path.</span> : null}
      </span>
      <Input
        list={list}
        value={text ?? path}
        placeholder="Type a file name"
        className="font-mono"
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value);
          const match = [...nodes.values()].find((node) => node.data.path === event.target.value);
          if (!match) return;
          setText(null);
          onChange(match.id);
        }}
        onBlur={() => setText(null)}
      />
      <datalist id={list}>
        {[...nodes.values()].map((node) => <option key={node.id} value={node.data.path} />)}
      </datalist>
    </label>
  );
}
