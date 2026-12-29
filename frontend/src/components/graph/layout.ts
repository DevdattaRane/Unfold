import dagre from "dagre";
import type { Edge, Node } from "@xyflow/react";
import type { Point } from "./route";

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 48;

export interface Layout {
  nodes: Node[];
  /** Per edge, the places where it passes a column of files. */
  passes: Map<string, Point[]>;
}

export function layoutGraph(nodes: Node[], edges: Edge[]): Layout {
  // Keep large repositories compact and group neighboring source paths together.
  // Place isolated files last so hiding them leaves a contiguous graph.
  if (nodes.length > 500 || edges.length === 0) {
    const connected = new Set(edges.flatMap(edge => [edge.source, edge.target]));
    const ordered = [...nodes].sort((a, b) =>
      Number(connected.has(b.id)) - Number(connected.has(a.id)) ||
      String(a.data.path ?? a.id).localeCompare(String(b.data.path ?? b.id))
    );
    const columns = Math.ceil(Math.sqrt(connected.size || nodes.length));
    const placed = ordered.map((node, index) => ({
      ...node,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      position: {
        x: (index % columns) * (NODE_WIDTH + 72),
        y: Math.floor(index / columns) * (NODE_HEIGHT + 36),
      },
    }));
    return { nodes: placed, passes: new Map() };
  }

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: "LR",
    ranker: "network-simplex",
    nodesep: 20,
    ranksep: 90,
    edgesep: 12,
    marginx: 48,
    marginy: 48,
  });

  const sortedNodes = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  const sortedEdges = [...edges].sort((a, b) =>
    `${a.source}->${a.target}`.localeCompare(`${b.source}->${b.target}`)
  );

  sortedNodes.forEach((node) => {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });
  sortedEdges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });
  dagre.layout(graph);

  const columns = new Set(sortedNodes.map((node) => Math.round(graph.node(node.id).x)));
  const passes = new Map(sortedEdges.map((edge) => {
    const points: Point[] = graph.edge(edge.source, edge.target).points;
    return [edge.id, points.slice(1, -1).filter((point) => columns.has(Math.round(point.x)))];
  }));

  const placed = sortedNodes.map((node) => {
    const position = graph.node(node.id);
    return {
      ...node,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      position: {
        x: position.x - NODE_WIDTH / 2,
        y: position.y - NODE_HEIGHT / 2,
      },
    };
  });
  return { nodes: placed, passes };
}
