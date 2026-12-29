import {
  Background,
  BackgroundVariant,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useStore,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTheme } from "../../context/ThemeContext";
import { plural } from "../../services/text";
import { NO_FILTERS, useAppStore } from "../../store/useAppStore";
import type { Evidence, GraphPayload } from "../../types";
import { usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";
import { Button } from "../ui/Button";
import { Camera } from "./Camera";
import { edgePath } from "./edgePath";
import { whyInferred } from "./evidence";
import { ExportMenu } from "./ExportMenu";
import type { ExportGraph } from "./exportGraph";
import { categoryColor } from "./categoryColor";
import { columnsAround, lineBetween, placeColumns, placePath, ROW_HEIGHT, ROW_WIDTH } from "./columns";
import { FileNode, RowNode } from "./FileNode";
import { FilterPanel } from "./FilterPanel";
import { GraphToolbar } from "./GraphToolbar";
import { LARGE, layoutGraph, NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { Legend } from "./Legend";
import { NodeMenu, type MenuPlace } from "./NodeMenu";
import { useFileActions } from "./useFileActions";
import { RoutedEdge, type RouteData } from "./RoutedEdge";
import { findPath, importLinks, linksOf } from "./paths";
import { ScopeBar, type Scope } from "./ScopeBar";

const nodeTypes = { fileNode: FileNode, rowNode: RowNode };
const edgeTypes = { routed: RoutedEdge };
const ARIA_LABELS = { "node.a11yDescription.default": "Press Enter to open this file, or Escape to close it." };
/** More files than this around one file are too many to read. The list in the file panel has all of them. */
const SCENE_LIMIT = 300;
const HEADING = 28;
/** Dashed is a guess. Functions and classes have none, so there it shows inheritance. */
const dashOf = (data: Partial<Evidence> | undefined, symbols: boolean) =>
  data?.relationship === "contains" ? "2 3" : (symbols ? data?.relationship === "extends" : whyInferred(data)) ? "6 4" : undefined;
const EDGE_COLORS = { out: "var(--edge-active)", in: "var(--edge-in)", none: "var(--edge-default)" };
type EdgeKind = keyof typeof EDGE_COLORS;

type GraphNode = GraphPayload["nodes"][number];
const fileOf = (node: { id: string; data: Record<string, unknown> }) => (typeof node.data.fileId === "string" ? node.data.fileId : node.id);
const countBy = <T,>(items: T[], name: (item: T) => string) => {
  const counts: Record<string, number> = {};
  for (const item of items) counts[name(item)] = (counts[name(item)] ?? 0) + 1;
  return counts;
};

export function ArchitectureGraph({ projectKey, graph, symbols }: { projectKey: string; graph: GraphPayload; symbols: boolean }) {
  const filters = useAppStore((state) => state.filters);
  const setFilters = useAppStore((state) => state.setFilters);
  const minimap = usePanelStore((state) => state.minimap);
  const down = usePanelStore((state) => state.graphDirection === "down");
  const { fileId: openId, subject, line, section, focus, depth, from, to, anyDirection, show } = useWorkspace();
  const { openEvidence } = useFileActions();
  const { theme } = useTheme();
  const fileId = subject ?? openId;
  const [symbolId, setSymbolId] = useState<string | null>(null);
  const [resets, setResets] = useState(0);
  const [menu, setMenu] = useState<MenuPlace | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const clickedId = useRef<string | null>(null);
  const clicked = useCallback((id: string) => clickedId.current === id, []);

  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const links = useMemo(() => (symbols ? linksOf(graph.edges) : importLinks(graph.edges)), [graph.edges, symbols]);
  const types = useMemo(() => countBy(graph.nodes, (node) => node.data.category), [graph.nodes]);
  const relations = useMemo(() => countBy(graph.edges, (edge) => edge.data?.relationship ?? "imports"), [graph.edges]);
  const connected = useMemo(() => new Set(graph.edges.flatMap((edge) => [edge.source, edge.target])), [graph.edges]);
  const hubs = useMemo(() => {
    const incoming = Object.entries(countBy(graph.edges, (edge) => edge.target)).sort((a, b) => b[1] - a[1]);
    return new Set(incoming.filter(([, count], index) => count > 8 || (index < 3 && count >= 3)).map(([id]) => id));
  }, [graph.edges]);

  // A file outside this graph is open but selects nothing here. A symbol belongs to the open file.
  const wantedId = symbols ? (symbolId && byId.get(symbolId)?.data.fileId === fileId ? symbolId : null) : fileId;
  const selectedId = wantedId && byId.has(wantedId) ? wantedId : null;

  const path = useMemo(
    () => (!symbols && section === "trace" && from && to ? findPath(links, from, to, anyDirection) : null),
    [anyDirection, from, links, section, symbols, to],
  );
  const scope: Scope = path ? "trace" : !selectedId ? "all" : !symbols && section === "impact" ? "impact" : focus ? "focus" : "all";

  // The direct connections stand out in the whole project. The other views show nothing else.
  const marked = useMemo(() => {
    if (scope !== "all" || !selectedId) return null;
    const nodes = new Set([selectedId]);
    const edges = new Map<string, EdgeKind>();
    for (const edge of graph.edges) {
      if (edge.source === selectedId) {
        nodes.add(edge.target);
        edges.set(edge.id, "out");
      } else if (edge.target === selectedId) {
        nodes.add(edge.source);
        edges.set(edge.id, "in");
      }
    }
    return { nodes, edges, dimOthers: nodes.size > 1 };
  }, [graph.edges, scope, selectedId]);

  const showUnconnected = filters.unconnected ?? (symbols || graph.edges.length === 0);
  const visibleIds = useMemo(() => {
    const text = filters.path.trim().toLowerCase();
    return new Set(
      graph.nodes
        .filter(({ id, data }) =>
          // The open file and a traced path are always shown, also when a filter would hide them.
          id === selectedId || path?.some((step) => step.id === id) || (
            !filters.hiddenTypes.includes(data.category) &&
            data.path.toLowerCase().includes(text) &&
            (scope !== "all" || showUnconnected || connected.has(id))
          ))
        .map((node) => node.id),
    );
  }, [connected, filters.hiddenTypes, filters.path, graph.nodes, path, scope, selectedId, showUnconnected]);

  /** The files around one file in columns, or a path from top to bottom. */
  const scene = useMemo(() => {
    if (path) {
      const places = placePath(path.map((step) => step.id));
      const drawn = new Map(path.flatMap(({ edge }): [string, EdgeKind][] => (edge ? [[edge.id, "out"]] : [])));
      return { places, drawn, headings: [], left: 0, total: path.length, start: path[0].id };
    }
    if (scope === "all" || !selectedId) return null;
    const impact = scope === "impact";
    const found = columnsAround(links, selectedId, {
      usedBy: impact ? depth ?? Infinity : focus!,
      uses: impact ? 0 : focus!,
      limit: SCENE_LIMIT,
      path: (id) => byId.get(id)!.data.path,
    });
    const columns = found.columns.map(([step, ids]): [number, string[]] => [step, ids.filter((id) => visibleIds.has(id))]).filter(([, ids]) => ids.length);
    const places = placeColumns({ columns });
    const drawn = new Map(graph.edges.filter((edge) => found.drawn.has(edge.id)).map((edge): [string, EdgeKind] =>
      [edge.id, edge.source !== selectedId && found.column.get(edge.source)! < 0 ? "in" : "out"]));
    const headings = columns.filter(([step]) => step).map(([step, ids]) => {
      const far = Math.abs(step);
      const text = far > 1 ? `${far} steps away` : step > 0 ? "Uses" : impact ? "Imports it" : "Used by";
      return { x: places.get(ids[0])!.x, text: `${text} · ${ids.length}` };
    });
    return { places, drawn, headings, left: found.left, total: found.total, start: selectedId };
  }, [byId, depth, focus, graph.edges, links, path, scope, selectedId, visibleIds]);

  const laidOut = useMemo(() => {
    void resets;
    return scene ? null : layoutGraph(
      graph.nodes.map((node) => ({ ...node, type: "fileNode", sourcePosition: down ? Position.Bottom : Position.Right, targetPosition: down ? Position.Top : Position.Left })) as Node[],
      graph.edges as Edge[],
      down,
    );
  }, [down, graph, resets, scene]);
  const placed = useMemo(() => laidOut?.nodes ?? [...scene!.places].map(([id, position]) => ({
    ...byId.get(id)!,
    type: "rowNode",
    position,
    width: ROW_WIDTH,
    height: ROW_HEIGHT,
    draggable: false,
    sourcePosition: path ? Position.Bottom : Position.Right,
    targetPosition: path ? Position.Top : Position.Left,
  }) as Node), [byId, laidOut, path, scene]);
  const [nodes, setNodes, onNodesChange] = useNodesState(placed);
  useEffect(() => setNodes(placed), [placed, setNodes]);

  const displayNodes = useMemo(
    () =>
      nodes
        .filter((node) => visibleIds.has(node.id))
        .map((node) => ({
          ...node,
          selected: node.id === selectedId,
          className: scene && node.id === openId ? "is-open" : undefined,
          ariaLabel: `${String(node.data.path)}, ${String(node.data.category)}`,
          style: { opacity: !marked?.dimOthers || marked.nodes.has(node.id) ? 1 : 0.2 },
        })),
    [marked, nodes, openId, scene, selectedId, visibleIds],
  );

  const displayEdges = useMemo(() => {
    const edges = graph.edges
      .filter((edge) => {
        const relation = edge.data?.relationship ?? "imports";
        if (scene) return scene.drawn.has(edge.id) && scene.places.has(edge.source) && scene.places.has(edge.target) && (path || !filters.hiddenRelations.includes(relation));
        if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) return false;
        return !filters.hiddenRelations.includes(relation) && (marked?.edges.has(edge.id) || !filters.hideHubs || !hubs.has(edge.target));
      })
      .map((edge) => {
        const kind = (scene?.drawn ?? marked?.edges)?.get(edge.id) ?? "none";
        const color = EDGE_COLORS[kind];
        const relation = edge.data?.relationship ?? "imports";
        const name = byId.get(edge.source)!.data.name;
        const title = [`${name} ${relation} ${byId.get(edge.target)!.data.name}`, edge.data?.line ? `Line ${edge.data.line}. Click to open it.` : "", whyInferred(edge.data) ?? ""].filter(Boolean).join("\n");
        // The line that is open in the source panel.
        const open = Boolean(line) && edge.data?.line === line && fileOf(byId.get(edge.source)!) === openId;
        const data: RouteData = scene
          ? { title, line: lineBetween(scene.places.get(edge.source)!, scene.places.get(edge.target)!, Boolean(path)) }
          : { title, passes: laidOut?.passes.get(edge.id) };
        return {
          ...edge,
          type: "routed",
          relation,
          evidence: edge.data,
          data,
          // Arrows stay behind the files. On top they would catch the clicks.
          zIndex: 0,
          className: `edge-${kind}`,
          markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
          style: { strokeDasharray: dashOf(edge.data, symbols), strokeWidth: open ? 2.5 : scene ? 1.5 : undefined, opacity: kind !== "none" ? 1 : marked?.dimOthers ? 0.15 : 0.7 },
          label: path ? `${edge.data?.spec ?? relation}${edge.data?.line ? ` · line ${edge.data.line}` : ""}` : symbols && kind !== "none" ? relation : undefined,
        };
      });
    // Drawn last means on top of the other arrows.
    return [...edges.filter((edge) => edge.className === "edge-none"), ...edges.filter((edge) => edge.className !== "edge-none")];
  }, [byId, filters.hiddenRelations, filters.hideHubs, graph.edges, hubs, laidOut, line, marked, openId, path, scene, symbols, visibleIds]);

  /** The view as it is now, with moved files where they were moved to. */
  function readForExport(): ExportGraph {
    const places = new Map(displayNodes.map((node) => [node.id, node.position]));
    const style = getComputedStyle(document.documentElement);
    return {
      view: `${symbols ? "Functions and classes" : "File graph"}, ${shown}`,
      arrows: symbols ? "An arrow points from a function or class to what it uses. Dashed lines mean that it extends or contains the other." : "An arrow points from a file to a file it imports. A dashed arrow is a guess.",
      filters: [
        ...(filters.path.trim() ? [`path contains "${filters.path.trim()}"`] : []),
        ...filters.hiddenTypes.filter((type) => types[type]).map((type) => `without type ${type}`),
        ...filters.hiddenRelations.filter((relation) => relations[relation]).map((relation) => `without "${relation}"`),
        ...(filters.hideHubs ? ["without arrows to the most used files"] : []),
      ],
      down: scene ? Boolean(path) : down,
      nodeWidth: scene ? ROW_WIDTH : NODE_WIDTH,
      nodeHeight: scene ? ROW_HEIGHT : NODE_HEIGHT,
      headings: scene?.headings ?? [],
      nodes: displayNodes.map((node) => {
        const data = byId.get(node.id)!.data;
        return { id: node.id, name: data.name, path: data.path, type: data.category, lines: data.linesOfCode, ...node.position, selected: node.selected };
      }),
      edges: displayEdges.map((edge) => {
        const from = places.get(edge.source)!;
        const to = places.get(edge.target)!;
        const start = down ? { x: from.x + NODE_WIDTH / 2, y: from.y + NODE_HEIGHT } : { x: from.x + NODE_WIDTH, y: from.y + NODE_HEIGHT / 2 };
        const end = down ? { x: to.x + NODE_WIDTH / 2, y: to.y } : { x: to.x, y: to.y + NODE_HEIGHT / 2 };
        const relation = edge.relation;
        return { from: edge.source, to: edge.target, relation, spec: edge.evidence?.spec, line: edge.data.line?.[0] ?? edgePath(start, end, edge.data.passes, down)[0], color: style.getPropertyValue(edge.markerEnd.color.slice(4, -1)).trim(), dash: edge.style.strokeDasharray, sourceLine: edge.evidence?.line, inferred: whyInferred(edge.evidence) ?? undefined };
      }),
    };
  }

  function open(node: GraphNode | Node, extra: Parameters<typeof show>[0] = {}) {
    if ("fileId" in node.data) setSymbolId(node.id);
    show({ fileId: fileOf(node), ...extra });
  }

  const active = filters.hiddenTypes.filter((type) => types[type]).length + filters.hiddenRelations.filter((relation) => relations[relation]).length +
    Number(Boolean(filters.path.trim())) + Number(filters.hideHubs) + Number(filters.unconnected !== null);
  const total = graph.nodes.length;
  const box = useMemo(() => {
    const places = [...(scene?.places.values() ?? [])];
    const x = Math.min(...places.map((place) => place.x));
    const y = Math.min(...places.map((place) => place.y));
    return { x, y, width: Math.max(...places.map((place) => place.x)) + ROW_WIDTH - x, height: Math.max(...places.map((place) => place.y)) + ROW_HEIGHT - y };
  }, [scene]);
  const view = useMemo(() => scene && { box, start: scene.places.get(scene.start)!, top: scene.headings.length ? HEADING : 0 }, [box, scene]);
  const thing = symbols ? "functions and classes" : "files";
  const unconnectedCount = total - connected.size;
  let shown = `${displayNodes.length} of ${total} ${thing}`;
  if (path) shown = `Shortest path, ${path.length} files`;
  else if (scene) {
    const name = byId.get(selectedId!)!.data.name;
    const count = scene.places.size - 1;
    const other = count === 1 ? thing.replace("files", "file") : thing;
    shown = scope === "focus" ? `${count} ${other} around ${name}` : count ? `${count} ${other} could be affected by a change in ${name}` : `No file in this project imports ${name}`;
    if (scene.total > SCENE_LIMIT) shown += `, the nearest of ${scene.total - 1}`;
    if (scene.left) shown += ` · ${plural(scene.left, "arrow")} between them not drawn`;
  }
  else if (!graph.edges.length) shown += symbols ? " · no connections found" : " · no connections found. Only imports in Python, JavaScript and TypeScript are read.";
  else if (!showUnconnected && unconnectedCount) shown += ` · ${unconnectedCount} without connections hidden`;

  return (
    <ReactFlowProvider>
      <div className="flex h-full flex-col">
        <GraphToolbar
          nodes={graph.nodes}
          fixed={Boolean(scene) || graph.nodes.length > LARGE}
          moved={!scene}
          onOpen={(node) => {
            clickedId.current = null;
            open(node);
          }}
          onReset={() => setResets((count) => count + 1)}
        >
          <FilterPanel symbols={symbols} types={types} relations={relations} hubCount={hubs.size} unconnectedCount={unconnectedCount} showUnconnected={showUnconnected} active={active} />
          <Legend symbols={symbols} types={Object.keys(types).sort()} stats={graph.stats} visibleNodes={displayNodes.length} visibleEdges={displayEdges.length} />
          <ExportMenu count={displayNodes.length} things={thing} edges={displayEdges.length} read={readForExport} />
        </GraphToolbar>
        <ScopeBar scope={scope} selected={Boolean(selectedId)} symbols={symbols}>
          <p role="status" className="min-w-0 flex-1 basis-48 leading-4 text-secondary">{shown}</p>
          {active ? <Button size="sm" onClick={() => setFilters(NO_FILTERS)}>Reset filters</Button> : null}
        </ScopeBar>
        <DetailLevel>
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onNodeClick={(_, node) => {
              clickedId.current = node.id;
              open(node);
            }}
            onNodeDoubleClick={(_, node) => open(node, { panel: "source", line: Number(node.data.line) || null })}
            onEdgeClick={(_, edge) => {
              const evidence = graph.edges.find((item) => item.id === edge.id)?.data;
              clickedId.current = edge.source;
              if (evidence?.line) openEvidence(fileOf(byId.get(edge.source)!), evidence.line);
            }}
            onNodeContextMenu={(event, node) => {
              event.preventDefault();
              // The menu key has no mouse position, so the menu then opens at the file.
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({ fileId: fileOf(node), name: String(node.data.name), x: event.clientX || box.left, y: event.clientY || box.bottom });
            }}
            onKeyDown={(event) => {
              const id = event.target instanceof HTMLElement && event.target.classList.contains("react-flow__node") ? event.target.dataset.id : undefined;
              const node = id ? byId.get(id) : undefined;
              if (!node || (event.key !== "Enter" && event.key !== " ")) return;
              event.preventDefault();
              clickedId.current = node.id;
              open(node);
            }}
            aria-label={`Graph of ${thing}. Enter opens one. The panel on the right lists its connections.`}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onlyRenderVisibleElements={displayNodes.length > LARGE}
            nodesConnectable={false}
            edgesFocusable={false}
            // The address holds the open file. The library's own selection would drop the keyboard focus on Escape, and Backspace would remove a file.
            elementsSelectable={false}
            deleteKeyCode={null}
            ariaLabelConfig={ARIA_LABELS}
            // Columns are read like a list, so the wheel moves them. Pinching still zooms.
            panOnScroll={Boolean(scene)}
            minZoom={0.01}
            maxZoom={1.6}
            colorMode={theme}
          >
            <Background variant={BackgroundVariant.Dots} color="var(--graph-dot)" gap={20} size={1.2} />
            {minimap && !scene ? <MiniMap nodeColor={(node) => categoryColor(String(node.data.category))} pannable zoomable /> : null}
          </ReactFlow>
          {scene ? <Headings items={scene.headings} /> : null}
          <Camera
            viewKey={`${projectKey}:${symbols}:${scope}:${path ? path.map((step) => step.id).join(" ") : scene ? `${selectedId}:${scope === "impact" ? depth : focus}` : `${resets}:${down}`}`}
            large={!scene && displayNodes.length > LARGE}
            selectedId={openId && scene?.places.has(openId) ? openId : selectedId}
            clicked={clicked}
            scene={view}
          />
          {displayNodes.length ? null : <p className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-secondary">No {thing} match the filters.</p>}
        </DetailLevel>
      </div>
      {menu ? <NodeMenu place={menu} onClose={closeMenu} /> : null}
    </ReactFlowProvider>
  );
}

/** The names of the columns. They stay at the top while the files below them move. */
function Headings({ items }: { items: { x: number; text: string }[] }) {
  const [x, , zoom] = useStore((state) => state.transform);
  return items.length ? (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-7 overflow-hidden border-b border-border bg-graph-bg text-[12px] font-medium text-secondary">
      {items.map((item) => <span key={item.x} className="absolute top-1.5 whitespace-nowrap" style={{ left: item.x * zoom + x }}>{item.text}</span>)}
    </div>
  ) : null;
}

/** Tells the styles how far the graph is zoomed, without drawing the files again. */
function DetailLevel({ children }: { children: ReactNode }) {
  const level = useStore((state) => (state.transform[2] < 0.6 ? "far" : state.transform[2] < 0.95 ? "middle" : "near"));
  return <div data-zoom={level} className="@container relative min-h-0 flex-1 bg-graph-bg">{children}</div>;
}
