import { Background, BackgroundVariant, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow, useStore, useStoreApi, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowLeft, ArrowRight, ChevronRight, Folder, FolderOpen, Minus, Plus, Scan, Search } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTheme } from "../../context/ThemeContext";
import { partLinks, type PartLink } from "../../insights/insights";
import { plural } from "../../services/text";
import type { GraphPayload } from "../../types";
import { motion } from "../../workspace/motion";
import { useWorkspace } from "../../workspace/useWorkspace";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { Input } from "../ui/Input";
import { PathText } from "../ui/PathText";
import { ShowMore } from "../ui/ShowMore";
import { ConnectionRow } from "./ConnectionRow";
import { layoutGraph } from "./layout";
import { folderOf, partIndex, partName, partsOf } from "./parts";
import { RoutedEdge, type RouteData } from "./RoutedEdge";
import type { Point } from "./route";

type FileNode = GraphPayload["nodes"][number];
const SIZE = { width: 172, height: 44, beside: 16, between: 64 };
/** More connections than this hide each other. Those of the selected part are always drawn. */
const LINKS = 40;
/** The map is about this wide and high, when it decides whether to run down or to the right. */
const PANE = { width: 760, height: 680 };

const nodeTypes = { part: memo(PartNode) };
const edgeTypes = { routed: RoutedEdge };
const ARIA_LABELS = { "node.a11yDescription.default": "Press Enter to see what this folder uses and what uses it." };

/** What depends on what, by folder: a drawing, and beside it a list with the same connections, down to the line of each import. */
export function FolderMap({ graph }: { graph: GraphPayload }) {
  const { inside, folder, uses, usedBy, fileId, show } = useWorkspace();
  const files = useMemo(() => graph.nodes.map((node) => ({ id: node.id, path: node.data.path, node })), [graph.nodes]);
  const known = Boolean(inside && files.some((file) => file.path.startsWith(`${inside}/`)));
  const root = known ? inside! : "";
  const parts = useMemo(() => partsOf(files, root), [files, root]);
  const index = useMemo(() => partIndex(parts), [parts]);
  const links = useMemo(() => partLinks(graph.edges, index), [graph.edges, index]);
  const part = folder && parts.has(folder) ? folder : null;
  const link = (part && links.find((item) => (uses ? item.from === part && item.to === uses : item.to === part && item.from === usedBy))) || null;
  // Seen from inside one folder, the rest of the project is not on the map.
  const across = useMemo(() => {
    const crossing = root ? graph.edges.filter((edge) => edge.data?.relationship !== "extends" && (edge.source in index) !== (edge.target in index)) : [];
    return { out: crossing.filter((edge) => edge.source in index).length, in: crossing.filter((edge) => edge.target in index).length };
  }, [graph.edges, index, root]);

  const select = (id: string | null) => show({ folder: id });
  const openLink = (item: PartLink) => show(part === item.to ? { folder: part, usedBy: item.from } : { folder: item.from, uses: item.to });

  return (
    <div className="@container flex h-full text-text">
      <ReactFlowProvider key={root}>
        <Drawing parts={parts} links={links} part={part} open={fileId ? index[fileId] ?? null : null} link={link} onSelect={select} onLink={openLink} />
      </ReactFlowProvider>
      <section aria-label="Folders" data-guide-target="map-list" className="min-h-0 min-w-0 flex-1 overflow-auto bg-surface p-4 text-[13px] @2xl:w-80 @2xl:flex-none @2xl:border-l @2xl:border-border">
        {root ? <Trail folder={root} onOpen={(to) => show({ inside: to })} /> : null}
        {link ? (
          <LinkImports key={`${link.from}>${link.to}`} link={link} links={links} files={graph.nodes} back={part!} onBack={() => select(part)} onOpen={openLink} />
        ) : part ? (
          <PartDetails key={part} part={part} files={parts.get(part)!.map((file) => file.node)} links={links} openFile={fileId} onBack={() => select(null)} onInside={() => show({ inside: folderOf(part) })} onLink={openLink} onFile={(id) => show({ fileId: id })} />
        ) : (
          <PartList parts={parts} links={links} onSelect={select}>
            {across.in || across.out ? <p className="text-[12px] text-secondary">Not on this map: {plural(across.out, "import")} from here to other folders, and {plural(across.in, "import")} from there to here.</p> : null}
          </PartList>
        )}
      </section>
    </div>
  );
}

function PartNode({ data, selected, sourcePosition, targetPosition }: NodeProps) {
  const { id, count } = data as { id: string; count: number };
  const cut = folderOf(id).lastIndexOf("/");
  return (
    <div className={`file-node is-part ${selected ? "is-selected" : ""}`} title={`${partName(id)} · ${plural(count, "file")}`}>
      <Handle type="target" position={targetPosition ?? Position.Left} />
      <Folder size={14} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 leading-4">
        <span className="block truncate font-medium text-text">{partName(id).slice(cut + 1)}</span>
        <span className="block truncate text-[11px] text-secondary">{plural(count, "file")}{cut > 0 ? ` · ${id.slice(0, cut)}` : ""}</span>
      </span>
      <Handle type="source" position={sourcePosition ?? Position.Right} />
    </div>
  );
}

const keyOf = (link: PartLink) => `${link.from}>${link.to}`;

function Drawing({ parts, links, part, open, link, onSelect, onLink }: {
  parts: Map<string, unknown[]>;
  links: PartLink[];
  part: string | null;
  /** The part of the file that is open. */
  open: string | null;
  link: PartLink | null;
  onSelect: (id: string | null) => void;
  onLink: (link: PartLink) => void;
}) {
  const { theme } = useTheme();
  const placed = useMemo(() => arrange([...parts.keys()], links.slice(0, LINKS)), [links, parts]);
  const near = useMemo(() => new Set(links.filter((item) => item.from === part || item.to === part).flatMap((item) => [item.from, item.to])), [links, part]);
  const nodes = placed.nodes.map((node): Node => ({
    ...node,
    type: "part",
    data: { id: node.id, count: parts.get(node.id)!.length },
    selected: node.id === part,
    className: node.id === open ? "is-open" : undefined,
    ariaLabel: `${partName(node.id)}, ${plural(parts.get(node.id)!.length, "file")}`,
    style: { opacity: !part || node.id === part || near.has(node.id) ? 1 : 0.35 },
  }));
  const edges = links.filter((item, position) => position < LINKS || item.from === part || item.to === part).map((item): Edge => {
    const kind = !part ? "none" : item.from === part ? "out" : item.to === part ? "in" : "none";
    const color = { out: "var(--edge-active)", in: "var(--edge-in)", none: "var(--edge-default)" }[kind];
    const data: RouteData = { passes: placed.passes.get(keyOf(item)), title: `${partName(item.from)} imports from ${partName(item.to)}, ${plural(item.edges.length, "time")}\nClick for the list.` };
    return {
      id: keyOf(item),
      source: item.from,
      target: item.to,
      type: "routed",
      data,
      // Behind the folders, whose names must stay readable.
      zIndex: 0,
      className: `edge-${kind}`,
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      style: { strokeWidth: item === link ? 3.5 : 1 + Math.log10(item.edges.length), opacity: kind !== "none" ? (link && item !== link ? 0.4 : 1) : part ? 0.12 : 0.8 },
      label: kind === "none" && part ? undefined : item.edges.length,
    };
  });
  // Drawn last means on top of the other arrows.
  edges.sort((a, b) => Number(a.className !== "edge-none") - Number(b.className !== "edge-none"));
  const byKey = new Map(links.map((item) => [keyOf(item), item]));
  const left = links.length - Math.min(links.length, LINKS);
  return (
    <div data-zoom="near" className="folder-map relative hidden min-h-0 min-w-0 flex-1 flex-col bg-graph-bg @2xl:flex">
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-3 py-1.5 text-[12px]">
        <p role="status" className="min-w-0 flex-1 text-secondary">
          {links.length
            ? <>{part ? <><span className="text-(--edge-active)">Violet</span> is what {partName(part)} uses, <span className="text-(--edge-in)">teal</span> is what uses it.</> : <>An arrow points from a folder to what it uses. The number counts the imports.</>}{left && !part ? ` The ${LINKS} strongest of ${links.length} are drawn.` : ""}</>
            : "No folder here imports from another one."}
        </p>
        <ZoomButtons />
      </div>
      <div className="min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodeClick={(_, node) => onSelect(node.id === part && !link ? null : node.id)}
          onEdgeClick={(_, edge) => onLink(byKey.get(edge.id)!)}
          onPaneClick={() => { if (part) onSelect(null); }}
          onKeyDown={(event) => {
            const id = event.target instanceof HTMLElement && event.target.classList.contains("react-flow__node") ? event.target.dataset.id : undefined;
            if (!id || (event.key !== "Enter" && event.key !== " ")) return;
            event.preventDefault();
            onSelect(id);
          }}
          aria-label="Map of the folders. The list beside it has the same connections."
          ariaLabelConfig={ARIA_LABELS}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          minZoom={0.2}
          maxZoom={1.6}
          colorMode={theme}
        >
          <Background variant={BackgroundVariant.Dots} color="var(--graph-dot)" gap={20} size={1.2} />
        </ReactFlow>
        <View part={part} />
      </div>
    </div>
  );
}

/** Fits the map when it opens and when its place changes, but never so small that the names cannot be read. */
const VIEW = { padding: 0.06, minZoom: 0.75, maxZoom: 1.1 };
function View({ part }: { part: string | null }) {
  const { fitView, getInternalNode, getViewport, setCenter } = useReactFlow();
  const store = useStoreApi();
  const fitted = useRef(0);
  const width = useStore((state) => state.width);
  useEffect(() => {
    if (!width) return;
    let active = true;
    const bringIntoSight = () => {
      const position = part && active ? getInternalNode(part)?.internals.positionAbsolute : null;
      if (!position) return;
      const { x, y, zoom } = getViewport();
      const [left, top] = [position.x * zoom + x, position.y * zoom + y];
      const { width, height } = store.getState();
      if (left >= 0 && top >= 0 && left + SIZE.width * zoom <= width && top + SIZE.height * zoom <= height) return;
      void setCenter(position.x + SIZE.width / 2, position.y + SIZE.height / 2, { zoom: Math.max(zoom, VIEW.minZoom), duration: motion() });
    };
    if (fitted.current === width) bringIntoSight();
    else void fitView(VIEW).then(bringIntoSight);
    fitted.current = width;
    return () => { active = false; };
  }, [fitView, getInternalNode, getViewport, part, setCenter, store, width]);
  return null;
}

function ZoomButtons() {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  return (
    <div className="flex shrink-0 items-center">
      <IconButton label="Zoom out" onClick={() => zoomOut({ duration: motion() })}><Minus size={14} /></IconButton>
      <IconButton label="Zoom in" onClick={() => zoomIn({ duration: motion() })}><Plus size={14} /></IconButton>
      <IconButton label="Fit everything" onClick={() => fitView({ padding: 0.06, duration: motion() })}><Scan size={14} /></IconButton>
    </div>
  );
}

/** Connected parts by their direction, the others in rows below. */
function arrange(ids: string[], links: PartLink[]): { nodes: { id: string; position: Point; width: number; height: number; sourcePosition: Position; targetPosition: Position }[]; passes: Map<string, Point[]> } {
  const connected = new Set(links.flatMap((link) => [link.from, link.to]));
  const nodes = ids.filter((id) => connected.has(id)).map((id): Node => ({ id, position: { x: 0, y: 0 }, data: {} }));
  const edges = links.map((link): Edge => ({ id: keyOf(link), source: link.from, target: link.to }));
  const [right, below] = [false, true].map((down) => {
    const { nodes: placed, passes } = nodes.length ? layoutGraph(nodes, edges, down, SIZE) : { nodes: [], passes: new Map<string, Point[]>() };
    const width = Math.max(0, ...placed.map((node) => node.position.x + SIZE.width));
    const height = Math.max(0, ...placed.map((node) => node.position.y + SIZE.height));
    return { placed, passes, width, height, down, zoom: Math.min(PANE.width / width, PANE.height / height) };
  });
  const best = below.zoom > right.zoom ? below : right;
  const sides = best.down ? { sourcePosition: Position.Bottom, targetPosition: Position.Top } : { sourcePosition: Position.Right, targetPosition: Position.Left };
  const perRow = Math.max(3, Math.floor(best.width / (SIZE.width + SIZE.beside)));
  const alone = ids.filter((id) => !connected.has(id)).map((id, position) => ({
    id,
    position: { x: 48 + (position % perRow) * (SIZE.width + SIZE.beside), y: best.height + 48 + Math.floor(position / perRow) * (SIZE.height + SIZE.beside) },
  }));
  return {
    nodes: [...best.placed, ...alone].map(({ id, position }) => ({ id, position, width: SIZE.width, height: SIZE.height, ...sides })),
    passes: best.passes,
  };
}

/** The way from the top of the project to the folder on the map. */
function Trail({ folder, onOpen }: { folder: string; onOpen: (folder: string | null) => void }) {
  const steps = folder.split("/");
  const step = "min-h-6 cursor-pointer rounded-code text-accent hover:underline";
  return (
    <nav aria-label="Folder path" className="mb-3 flex flex-wrap items-center gap-x-1 text-[12px]">
      <button type="button" className={step} onClick={() => onOpen(null)}>Whole project</button>
      {steps.map((name, position) => (
        <span key={position} className="inline-flex items-center gap-1">
          <ChevronRight size={12} className="text-muted" />
          {position < steps.length - 1 ? <button type="button" className={step} onClick={() => onOpen(steps.slice(0, position + 1).join("/"))}>{name}</button> : <span aria-current="page">{name}</span>}
        </span>
      ))}
    </nav>
  );
}

const row = "flex w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-left hover:bg-surface-hover";

function PartList({ parts, links, onSelect, children }: { parts: Map<string, unknown[]>; links: PartLink[]; onSelect: (id: string) => void; children: ReactNode }) {
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const shown = [...parts].filter(([id]) => partName(id).toLowerCase().includes(wanted)).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold">Folders</h2>
        <span className="text-[12px] text-secondary">{parts.size}</span>
      </div>
      <Input icon={<Search size={13} />} aria-label="Find a folder" placeholder="Find a folder" value={query} onChange={(event) => setQuery(event.target.value)} />
      <ul className="-mx-2">
        {shown.map(([id, files]) => {
          const out = links.filter((link) => link.from === id).length;
          const into = links.filter((link) => link.to === id).length;
          return (
            <li key={id}>
              <button type="button" className={row} onClick={() => onSelect(id)}>
                <Folder size={14} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <PathText path={partName(id)} />
                  <span className="block text-[12px] text-secondary">{out || into ? `Uses ${out} · used by ${into}` : "No connections"}</span>
                </span>
                <span className="shrink-0 text-[12px] tabular-nums text-secondary">{plural(files.length, "file")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length ? null : <p className="text-secondary">No matching folders.</p>}
      {children}
    </div>
  );
}

function PartDetails({ part, files, links, openFile, onBack, onInside, onLink, onFile }: {
  part: string;
  files: FileNode[];
  links: PartLink[];
  openFile: string | null;
  onBack: () => void;
  onInside: () => void;
  onLink: (link: PartLink) => void;
  onFile: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const folder = folderOf(part);
  const deeper = part === folder && files.some((file) => file.data.path.slice(folder.length + 1).includes("/"));
  const entry = (file: FileNode) => Number(file.data.status === "entry");
  const matches = files
    .filter((file) => file.data.path.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => entry(b) - entry(a) || a.data.path.localeCompare(b.data.path));
  const list = (title: string, items: PartLink[], other: (link: PartLink) => string, none: string) => (
    <section>
      <h3 className="mb-1 font-medium">{title} <span className="font-normal text-secondary">{items.length || ""}</span></h3>
      {items.length ? (
        <ul className="-mx-2">
          {items.map((item) => (
            <li key={keyOf(item)}>
              <button type="button" className={row} onClick={() => onLink(item)}>
                <span className="min-w-0 flex-1"><PathText path={partName(other(item))} /></span>
                <span className="shrink-0 text-[12px] text-accent">{plural(item.edges.length, "import")}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-secondary">{none}</p>}
    </section>
  );
  return (
    <div className="space-y-4">
      <div>
        <Button variant="accent" size="sm" className="-ml-2" onClick={onBack}><ArrowLeft size={13} /> All folders</Button>
        <h2 className="mt-1 wrap-anywhere text-[14px] font-semibold">{partName(part)}</h2>
        <p className="text-[12px] text-secondary">{plural(files.length, "file")}{part.endsWith("/*") ? " directly in this folder" : ""}</p>
        {deeper ? <Button size="sm" className="mt-2" onClick={onInside}><FolderOpen size={13} /> Map of this folder</Button> : null}
      </div>
      {list("Uses", links.filter((item) => item.from === part), (item) => item.to, "Imports nothing from the other folders.")}
      {list("Used by", links.filter((item) => item.to === part), (item) => item.from, "No other folder imports from it.")}
      <section>
        <h3 className="mb-1 font-medium">Files</h3>
        {files.length > 8 ? <Input aria-label="Find a file in this folder" placeholder="Find a file in this folder" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(20); }} /> : null}
        <ul className="-mx-2 mt-1">
          {matches.slice(0, limit).map((file) => (
            <li key={file.id}>
              <button type="button" aria-current={file.id === openFile || undefined} className={`${row} ${file.id === openFile ? "bg-surface-active" : ""}`} onClick={() => onFile(file.id)}>
                <span className="min-w-0 flex-1"><PathText path={folder ? file.data.path.slice(folder.length + 1) : file.data.path} /></span>
                {entry(file) ? <Badge>Entry</Badge> : null}
              </button>
            </li>
          ))}
        </ul>
        {matches.length ? null : <p className="text-secondary">No matching files.</p>}
        {matches.length > limit ? <Button variant="accent" size="sm" className="-ml-2" onClick={() => setLimit(limit + 50)}>Show more ({matches.length - limit})</Button> : null}
      </section>
    </div>
  );
}

function LinkImports({ link, links, files, back, onBack, onOpen }: { link: PartLink; links: PartLink[]; files: FileNode[]; back: string; onBack: () => void; onOpen: (link: PartLink) => void }) {
  const paths = useMemo(() => new Map(files.map((file) => [file.id, file.data.path])), [files]);
  const reverse = links.find((item) => item.from === link.to && item.to === link.from);
  const end = (id: string) => ({ id, path: paths.get(id) ?? id });
  return (
    <div>
      <Button variant="accent" size="sm" className="-ml-2" onClick={onBack}><ArrowLeft size={13} /> {partName(back)}</Button>
      <h2 className="mt-1 wrap-anywhere text-[14px] font-semibold">{partName(link.from)} <ArrowRight size={13} className="inline text-muted" aria-label="uses" role="img" /> {partName(link.to)}</h2>
      <p className="text-[12px] text-secondary">{plural(link.edges.length, "import")}{link.edges.every((edge) => edge.data?.line) ? ", each with the line that proves it" : ""}</p>
      {reverse ? <Button size="sm" className="mt-2" onClick={() => onOpen(reverse)}>Other direction: {plural(reverse.edges.length, "import")}</Button> : null}
      <ShowMore items={link.edges} first={20} label={`Imports from ${partName(link.from)} to ${partName(link.to)}`}>
        {(edge) => <ConnectionRow key={edge.id} from={end(edge.source)} to={end(edge.target)} evidence={edge.data} />}
      </ShowMore>
    </div>
  );
}
