import { useReactFlow, useStore } from "@xyflow/react";
import { Ellipsis, Scan, Search } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { GraphPayload } from "../../types";
import { motion } from "../../workspace/motion";
import { usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Popover } from "../ui/Popover";
import { SegmentedControl } from "../ui/SegmentedControl";

const STEPS = [
  { value: "0", label: "All" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
] as const;

/** All controls of the graph in one bar, so nothing covers the files. */
export function GraphToolbar({ nodes, selected, grid, onOpen, onReset, children }: {
  nodes: GraphPayload["nodes"];
  selected: boolean;
  /** The files are in a grid, which has no direction. */
  grid: boolean;
  onOpen: (node: GraphPayload["nodes"][number]) => void;
  /** Puts dragged files back. */
  onReset: () => void;
  children: ReactNode;
}) {
  const { fitView, zoomTo } = useReactFlow();
  const percent = useStore((state) => Math.round(state.transform[2] * 100));
  const { focus, show } = useWorkspace();
  const minimap = usePanelStore((state) => state.minimap);
  const down = usePanelStore((state) => state.graphDirection === "down");
  const setPanels = usePanelStore((state) => state.set);
  return (
    <div role="toolbar" aria-label="Graph tools" className="@container shrink-0 border-b border-border bg-surface">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 px-3 py-1.5">
        <NodeSearch nodes={nodes} onOpen={onOpen} />
        {children}
        {selected ? (
          <div className="flex items-center gap-1.5 pl-1">
            <span className="text-[12px] text-secondary">Steps</span>
            <SegmentedControl
              label="Steps shown around the selected file"
              value={String(focus ?? 0)}
              options={STEPS}
              onChange={(value) => show({ focus: Number(value) || null })}
            />
          </div>
        ) : null}
        <div className="ml-auto flex items-center">
          <span className="px-1.5 text-[12px] tabular-nums text-secondary" title="Zoom">{percent}%</span>
          <Button variant="ghost" size="sm" aria-label="Fit everything" title="Fit everything" onClick={() => fitView({ padding: 0.08, duration: motion() })}>
            <Scan size={14} /> <span className="hidden @lg:inline">Fit</span>
          </Button>
          <Popover label="More graph options" icon={<Ellipsis size={14} />} width={200}>
            <div className="-m-1.5 grid">
              <Button variant="ghost" size="sm" className="justify-start" onClick={() => zoomTo(1, { duration: motion() })}>Zoom to 100%</Button>
              <Button variant="ghost" size="sm" className="justify-start" onClick={onReset}>Put moved files back</Button>
              <Button variant="ghost" size="sm" className="justify-start" aria-pressed={minimap} onClick={() => setPanels({ minimap: !minimap })}>Small overview map</Button>
              {grid ? null : <Button variant="ghost" size="sm" className="justify-start" aria-pressed={down} onClick={() => setPanels({ graphDirection: down ? "right" : "down" })}>Top to bottom</Button>}
              {document.fullscreenEnabled ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  data-close
                  onClick={(event) => {
                    if (document.fullscreenElement) void document.exitFullscreen();
                    else event.currentTarget.closest("[data-workspace]")?.requestFullscreen().catch(() => undefined);
                  }}
                >
                  Full screen on or off
                </Button>
              ) : null}
            </div>
          </Popover>
        </div>
      </div>
    </div>
  );
}

function NodeSearch({ nodes, onOpen }: { nodes: GraphPayload["nodes"]; onOpen: (node: GraphPayload["nodes"][number]) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const list = useId();
  const wanted = text.trim().toLowerCase();
  const matches = wanted ? nodes.filter((node) => `${node.data.name} ${node.data.path}`.toLowerCase().includes(wanted)).slice(0, 8) : [];
  const choose = (node: GraphPayload["nodes"][number]) => {
    setText("");
    setOpen(false);
    onOpen(node);
  };
  return (
    <form
      role="search"
      aria-label="Graph"
      className="relative w-52 max-w-full"
      onSubmit={(event) => {
        event.preventDefault();
        if (matches[0]) choose(matches[0]);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <Input
        icon={<Search size={13} />}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        placeholder="Find in graph"
        aria-label="Search graph files"
        aria-controls={list}
      />
      <ul id={list} aria-label="Matches" hidden={!open || !wanted} className="absolute left-0 top-full z-20 mt-1 w-80 max-w-[calc(100vw-24px)] rounded-card border border-border bg-surface p-1 shadow-floating">
        {matches.map((node) => (
          <li key={node.id}>
            <button type="button" className="block w-full cursor-pointer truncate rounded-control px-2 py-1.5 text-left font-mono text-[11px] text-secondary hover:bg-surface-hover" onClick={() => choose(node)}>
              {node.data.path}
            </button>
          </li>
        ))}
        {matches.length ? null : <li className="px-2 py-1.5 text-[12px] text-secondary">No matches.</li>}
      </ul>
    </form>
  );
}
