import type { GraphPayload } from "../../types/index.ts";

export type Edge = GraphPayload["edges"][number];
export interface Links {
  out: Map<string, Edge[]>;
  in: Map<string, Edge[]>;
}
export interface Reached {
  steps: number;
  /** The connection that led here first, or null for the start. */
  edge: Edge | null;
}
export interface PathStep {
  id: string;
  /** The connection from the previous step, or null for the start. */
  edge: Edge | null;
}

export function linksOf(edges: Edge[]): Links {
  const links: Links = { out: new Map(), in: new Map() };
  const add = (map: Map<string, Edge[]>, id: string, edge: Edge) => {
    const list = map.get(id);
    if (list) list.push(edge);
    else map.set(id, [edge]);
  };
  for (const edge of edges) {
    add(links.out, edge.source, edge);
    add(links.in, edge.target, edge);
  }
  return links;
}

/** Everything within the given steps, nearest first. Each id is visited once, so loops end. */
export function reach(links: Links, start: string, direction: "out" | "in" | "both", maxSteps = Infinity): Map<string, Reached> {
  const reached = new Map<string, Reached>([[start, { steps: 0, edge: null }]]);
  // A Map walks over entries that are added during the walk, so it is also the queue.
  for (const [id, { steps }] of reached) {
    if (steps >= maxSteps) break;
    const edges = [
      ...(direction === "in" ? [] : links.out.get(id) ?? []),
      ...(direction === "out" ? [] : links.in.get(id) ?? []),
    ];
    for (const edge of edges) {
      const next = edge.source === id ? edge.target : edge.source;
      if (!reached.has(next)) reached.set(next, { steps: steps + 1, edge });
    }
  }
  return reached;
}

/** The shortest path in arrow direction, or in any direction. Null when there is none. */
export function findPath(links: Links, from: string, to: string, anyDirection = false): PathStep[] | null {
  const reached = reach(links, from, anyDirection ? "both" : "out");
  if (!reached.has(to)) return null;
  const path: PathStep[] = [];
  let id = to;
  while (true) {
    const { edge } = reached.get(id)!;
    path.unshift({ id, edge });
    if (!edge) return path;
    id = edge.source === id ? edge.target : edge.source;
  }
}

/** What a file uses and what uses it, up to the given steps. Not the other users of the files it uses. */
export function neighborhood(links: Links, id: string, maxSteps: number, limit: number): { ids: Set<string>; total: number } {
  const found = [...reach(links, id, "out", maxSteps), ...reach(links, id, "in", maxSteps)]
    .sort((a, b) => a[1].steps - b[1].steps)
    .map(([found]) => found);
  const ids = [...new Set(found)];
  return { ids: new Set(ids.slice(0, limit)), total: ids.length };
}

const importLinksOf = new WeakMap<Edge[], Links>();

/** Imports only. "extends" in the file graph is matched by class name alone, so it can point to the wrong file. */
export function importLinks(edges: Edge[]): Links {
  let links = importLinksOf.get(edges);
  if (!links) {
    links = linksOf(edges.filter((edge) => edge.data?.relationship !== "extends"));
    importLinksOf.set(edges, links);
  }
  return links;
}
