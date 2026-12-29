import { useState, type ReactNode } from "react";
import type { GraphPayload } from "../../types";
import { useWorkspace } from "../../workspace/useWorkspace";
import { Button } from "../ui/Button";
import { PathText } from "../ui/PathText";

export type FileNode = GraphPayload["nodes"][number];

/** A heading with a count and a list that starts short and can show everything. */
export function Listing<T>({ title, items, empty, render, limit = 20 }: {
  title: string;
  items: T[];
  empty: string;
  render: (item: T) => ReactNode;
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-text">
        {title} <span className="font-normal tabular-nums text-muted">{items.length}</span>
      </h3>
      {items.length ? <ul className="-mx-2">{(all ? items : items.slice(0, limit)).map(render)}</ul> : <p className="text-secondary">{empty}</p>}
      {items.length > limit ? <Button variant="accent" size="sm" className="-ml-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</Button> : null}
    </section>
  );
}

/** A file that opens with a click. */
export function FileLink({ node, note, children }: { node: FileNode; note?: ReactNode; children?: ReactNode }) {
  const { show } = useWorkspace();
  return (
    <div className="flex items-center gap-1 rounded-control pr-1 hover:bg-surface-hover">
      <button type="button" onClick={() => show({ fileId: node.id })} title={node.data.path} className="min-w-0 flex-1 cursor-pointer px-2 py-1 text-left">
        <span className="block leading-4"><PathText path={node.data.path} /></span>
        {note ? <span className="block text-[11px] text-secondary">{note}</span> : null}
      </button>
      {children}
    </div>
  );
}
