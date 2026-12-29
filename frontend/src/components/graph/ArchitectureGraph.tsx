import {
  Background,
  BackgroundVariant,
  Controls,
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
import { NO_FILTERS, useAppStore } from "../../store/useAppStore";
import type { GraphPayload } from "../../types";
import { usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";
import { Button } from "../ui/Button";
import { Camera } from "./Camera";
import { edgePath } from "./edgePath";
import { ExportMenu } from "./ExportMenu";
import type { ExportGraph } from "./exportGraph";
import { categoryColor } from "./categoryColor";
import { FileNode } from "./FileNode";
import { FilterPanel } from "./FilterPanel";
import { GraphToolbar } from "./GraphToolbar";
import { LARGE, layoutGraph, NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { Legend } from "./Legend";
import { NodeMenu, type MenuPlace } from "./NodeMenu";
import { RoutedEdge } from "./RoutedEdge";
import { findPath, importLinks, linksOf, neighborhood, reach } from "./paths";

const nodeTypes = { fileNode: FileNode };
const edgeTypes = { routed: RoutedEdge };
const ARIA_LABELS = { "node.a11yDescription.default": "Press Enter to open this file, or Escape to close it." };
/** More files than this around one file cannot be read or laid out quickly. */
const FOCUS_LIMIT = 150;
const DASHES: Record<string, string> = { extends: "6 4", contains: "2 3" };
const EDGE_COLORS = { out: "var(--edge-active)", in: "var(--edge-in)", path: "var(--edge-active)", none: "var(--edge-default)" };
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
  const { fileId, section, focus, depth, from, to, anyDirection, show } = useWorkspace();
  const { theme } = useTheme();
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

  const around = useMemo(() => (focus && selectedId ? neighborhood(links, selectedId, focus, FOCUS_LIMIT) : null), [focus, links, selectedId]);
  const path = useMemo(
    () => (!symbols && section === "trace" && from && to ? findPath(links, from, to, anyDirection) : null),
    [anyDirection, from, links, section, symbols, to],
  );

  // What stands out: a traced path, everything a change can reach, or the direct connections.
  const marked = useMemo(() => {
    const nodes = new Set<string>();
    const edges = new Map<string, EdgeKind>();
    if (path) {
      for (const step of path) {
        nodes.add(step.id);
        if (step.edge) edges.set(step.edge.id, "path");
      }
    } else if (selectedId && !symbols && section === "impact") {
      for (const id of reach(links, selectedId, "in", depth ?? Infinity).keys()) nodes.add(id);
      for (const id of nodes) for (const edge of links.out.get(id) ?? []) if (nodes.has(edge.target)) edges.set(edge.id, "in");
    } else if (selectedId) {
      nodes.add(selectedId);
      for (const edge of graph.edges) {
        if (edge.source === selectedId) {
          nodes.add(edge.target);
          edges.set(edge.id, "out");
        } else if (edge.target === selectedId) {
          nodes.add(edge.source);
          edges.set(edge.id, "in");
        }
      }
    } else return null;
    return { nodes, edges, dimOthers: nodes.size > 1 && (Boolean(path) || section === "impact" || !around) };
  }, [around, depth, graph.edges, links, path, section, selectedId, symbols]);

  const showUnconnected = filters.unconnected ?? (symbols || graph.edges.length === 0);
  const visibleIds = useMemo(() => {
    const text = filters.path.trim().toLowerCase();
    return new Set(
      graph.nodes
        .filter(({ id, data }) =>
          // The open file and a traced path are always shown, also when a filter would hide them.
          id === selectedId || path?.some((step) => step.id === id) || (
            (!around || around.ids.has(id)) &&
            !filters.hiddenTypes.includes(data.category) &&
            data.path.toLowerCase().includes(text) &&
            (around || showUnconnected || connected.has(id))
          ))
        .map((node) => node.id),
    );
  }, [around, connected, filters.hiddenTypes, filters.path, graph.nodes, path, selectedId, showUnconnected]);

  // A path can leave the focused files, so tracing shows the whole graph.
  const focused = around && !path ? around : null;
  const laidOut = useMemo(() => {
    void resets;
    const nodes = focused ? graph.nodes.filter((node) => focused.ids.has(node.id)) : graph.nodes;
    const edges = focused ? graph.edges.filter((edge) => focused.ids.has(edge.source) && focused.ids.has(edge.target)) : graph.edges;
    return layoutGraph(
      nodes.map((node) => ({ ...node, type: "fileNode", sourcePosition: down ? Position.Bottom : Position.Right, targetPosition: down ? Position.Top : Position.Left })) as Node[],
      edges as Edge[],
      down,
    );
  }, [down, focused, graph, resets]);
  const [nodes, setNodes, onNodesChange] = useNodesState(laidOut.nodes);
  useEffect(() => setNodes(laidOut.nodes), [laidOut, setNodes]);

  const displayNodes = useMemo(
    () =>
      nodes
        .filter((node) => visibleIds.has(node.id))
        .map((node) => ({
          ...node,
          selected: node.id === selectedId,
          ariaLabel: `${String(node.data.path)}, ${String(node.data.category)}`,
          style: { opacity: !marked?.dimOthers || marked.nodes.has(node.id) ? 1 : 0.2 },
        })),
    [marked, nodes, selectedId, visibleIds],
  );

  const displayEdges = useMemo(() => {
    const edges = graph.edges
      .filter((edge) => {
        const kind = marked?.edges.get(edge.id);
        if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) return false;
        if (kind === "path") return true;
        return !filters.hiddenRelations.includes(edge.data?.relationship ?? "imports") && (kind || !filters.hideHubs || !hubs.has(edge.target));
      })
      .map((edge) => {
        const kind = marked?.edges.get(edge.id) ?? "none";
        const color = EDGE_COLORS[kind];
        const relation = edge.data?.relationship ?? "imports";
        return {
          ...edge,
          type: "routed",
          relation,
          spec: edge.data?.spec,
          data: { passes: laidOut.passes.get(edge.id) },
          // Arrows stay behind the files. On top they would catch the clicks.
          zIndex: 0,
          className: `edge-${kind}`,
          markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
          style: { strokeDasharray: DASHES[relation], opacity: kind !== "none" ? 1 : marked?.dimOthers ? 0.15 : 0.7 },
          label: symbols && kind !== "none" ? relation : undefined,
        };
      });
    // Drawn last means on top of the other arrows.
    return [...edges.filter((edge) => edge.className === "edge-none"), ...edges.filter((edge) => edge.className !== "edge-none")];
  }, [filters.hiddenRelations, filters.hideHubs, graph.edges, hubs, laidOut, marked, symbols, visibleIds]);

  /** The view as it is now, with moved files where they were moved to. */
  function readForExport(): ExportGraph {
    const places = new Map(displayNodes.map((node) => [node.id, node.position]));
    const style = getComputedStyle(document.documentElement);
    return {
      view: `${symbols ? "Functions and classes" : "File graph"}, ${shown}`,
      arrows: symbols ? "An arrow points from a function or class to what it uses. Dashed lines mean that it extends or contains the other." : "An arrow points from a file to a file it imports. Dashed lines mean that a class extends one with that name.",
      filters: [
        ...(filters.path.trim() ? [`path contains "${filters.path.trim()}"`] : []),
        ...filters.hiddenTypes.filter((type) => types[type]).map((type) => `without type ${type}`),
        ...filters.hiddenRelations.filter((relation) => relations[relation]).map((relation) => `without "${relation}"`),
        ...(filters.hideHubs ? ["without arrows to the most used files"] : []),
      ],
      down,
      nodeWidth: NODE_WIDTH,
      nodeHeight: NODE_HEIGHT,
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
        return { from: edge.source, to: edge.target, relation, spec: edge.spec, line: edgePath(start, end, edge.data.passes, down)[0], color: style.getPropertyValue(edge.markerEnd.color.slice(4, -1)).trim(), dash: DASHES[relation] };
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
  const thing = symbols ? "functions and classes" : "files";
  const unconnectedCount = total - connected.size;
  let shown = `${displayNodes.length} of ${total} ${thing}`;
  if (path) shown = `Path with ${path.length} files`;
  else if (around) shown = `${displayNodes.length} ${thing} around ${byId.get(selectedId!)?.data.name}${around.total > FOCUS_LIMIT ? `, the nearest of ${around.total}` : ""}`;
  else if (!graph.edges.length) shown += symbols ? " · no connections found" : " · no connections found. Only imports in Python, JavaScript and TypeScript are read.";
  else if (!showUnconnected && unconnectedCount) shown += ` · ${unconnectedCount} without connections hidden`;

  return (
    <ReactFlowProvider>
      <div className="flex h-full flex-col">
        <GraphToolbar
          nodes={graph.nodes}
          selected={Boolean(selectedId)}
          grid={!focused && graph.nodes.length > LARGE}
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
            minZoom={0.01}
            maxZoom={1.6}
            colorMode={theme}
          >
            <Background variant={BackgroundVariant.Dots} color="var(--graph-dot)" gap={20} size={1.2} />
            {minimap ? <MiniMap nodeColor={(node) => categoryColor(String(node.data.category))} pannable zoomable /> : null}
            <Controls showInteractive={false} showFitView={false} position="bottom-left" />
          </ReactFlow>
          <Camera
            viewKey={`${projectKey}:${symbols}:${focused ? `${selectedId}:${focus}` : "all"}:${resets}:${down}`}
            large={!focused && displayNodes.length > LARGE}
            selectedId={selectedId}
            clicked={clicked}
            pathIds={path?.map((step) => step.id).join(" ") ?? ""}
          />
          <div className="pointer-events-none absolute inset-x-3 top-2 flex flex-wrap items-center gap-2 text-[12px] text-secondary">
            <span role="status" className="rounded-control bg-graph-bg px-1.5 py-0.5">{shown}</span>
            {active ? <Button size="sm" className="pointer-events-auto" onClick={() => setFilters(NO_FILTERS)}>Reset filters</Button> : null}
          </div>
          {displayNodes.length ? null : <p className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-secondary">No {thing} match the filters.</p>}
        </DetailLevel>
      </div>
      {menu ? <NodeMenu place={menu} onClose={closeMenu} /> : null}
    </ReactFlowProvider>
  );
}

/** Tells the styles how far the graph is zoomed, without drawing the files again. */
function DetailLevel({ children }: { children: ReactNode }) {
  const level = useStore((state) => (state.transform[2] < 0.6 ? "far" : state.transform[2] < 0.95 ? "middle" : "near"));
  return <div data-zoom={level} className="@container relative min-h-0 flex-1 bg-graph-bg">{children}</div>;
}
