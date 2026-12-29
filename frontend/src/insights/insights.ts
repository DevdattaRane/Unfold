import { importLinks, linksOf, reach, type Edge, type Links } from "../components/graph/paths.ts";
import type { FileRecord } from "../types/index.ts";

export const LONG_FILE = 500;

export interface Loop {
  /** One loop, in import order. The last file imports the first. */
  files: string[];
  /** All files that can reach each other. */
  size: number;
}

/** shortcut: in a very large group only loops through the first 100 files are compared, so the one shown may not be the shortest. */
const STARTS = 100;

/** Groups of files that import each other in a circle, largest first. */
export function findLoops(edges: Edge[]): Loop[] {
  const links = importLinks(edges);
  return groupsOf(links).map((group) => {
    const members = new Set(group);
    const inside = linksOf(group.flatMap((id) => (links.out.get(id) ?? []).filter((edge) => members.has(edge.target))));
    let best: string[] | null = null;
    for (const start of group.slice(0, STARTS)) {
      const reached = reach(inside, start, "out");
      for (const { source } of inside.in.get(start) ?? []) {
        if (best && reached.get(source)!.steps + 1 >= best.length) continue;
        best = [];
        for (let id: string | undefined = source; id !== undefined; id = reached.get(id)!.edge?.source) best.unshift(id);
      }
      if (best?.length === 2) break;
    }
    return { files: best!, size: group.length };
  }).sort((a, b) => b.size - a.size);
}

/** Tarjan's algorithm for strongly connected components, without recursion because import chains can be long. */
function groupsOf(links: Links): string[][] {
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const waiting: string[] = [];
  const isWaiting = new Set<string>();
  const groups: string[][] = [];
  const enter = (id: string) => {
    order.set(id, order.size);
    low.set(id, order.get(id)!);
    waiting.push(id);
    isWaiting.add(id);
    return { id, next: 0 };
  };
  for (const start of links.out.keys()) {
    if (order.has(start)) continue;
    const path = [enter(start)];
    while (path.length) {
      const place = path[path.length - 1];
      const edge = links.out.get(place.id)?.[place.next++];
      if (edge) {
        if (!order.has(edge.target)) path.push(enter(edge.target));
        else if (isWaiting.has(edge.target)) low.set(place.id, Math.min(low.get(place.id)!, order.get(edge.target)!));
        continue;
      }
      path.pop();
      const parent = path[path.length - 1];
      if (parent) low.set(parent.id, Math.min(low.get(parent.id)!, low.get(place.id)!));
      if (low.get(place.id) !== order.get(place.id)) continue;
      const group = waiting.splice(waiting.lastIndexOf(place.id));
      for (const id of group) isWaiting.delete(id);
      if (group.length > 1) groups.push(group);
    }
  }
  return groups;
}

export interface PartLink {
  from: string;
  to: string;
  edges: Edge[];
  /** The other part imports from this one too. */
  mutual: boolean;
}

/** Imports from one package or top folder to another, most first. */
export function partLinks(edges: Edge[], packages: Record<string, string>): PartLink[] {
  const found = new Map<string, PartLink>();
  const key = (from: string, to: string) => JSON.stringify([from, to]);
  for (const edge of edges) {
    const from = packages[edge.source];
    const to = packages[edge.target];
    if (edge.data?.relationship === "extends" || !from || !to || from === to) continue;
    const link = found.get(key(from, to));
    if (link) link.edges.push(edge);
    else found.set(key(from, to), { from, to, edges: [edge], mutual: false });
  }
  for (const link of found.values()) link.mutual = found.has(key(link.to, link.from));
  return [...found.values()].sort((a, b) => b.edges.length - a.edges.length || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

const byPath = (a: FileRecord, b: FileRecord) => a.path.localeCompare(b.path);

export interface Insights {
  loops: Loop[];
  parts: PartLink[];
  /** Files that at least three others use. */
  used: FileRecord[];
  /** Files that import at least five others. */
  using: FileRecord[];
  alone: FileRecord[];
  long: FileRecord[];
  unresolved: FileRecord[];
  unread: FileRecord[];
}

export function findInsights(files: FileRecord[], edges: Edge[], packages: Record<string, string>): Insights {
  const read = files.filter((file) => file.analyzed && !file.parse_error);
  return {
    loops: findLoops(edges),
    parts: partLinks(edges, packages),
    used: files.filter((file) => file.in_degree >= 3).sort((a, b) => b.in_degree - a.in_degree || byPath(a, b)),
    using: files.filter((file) => file.out_degree >= 5).sort((a, b) => b.out_degree - a.out_degree || byPath(a, b)),
    // An empty file, such as many __init__.py, has nothing to connect.
    alone: read.filter((file) => !file.in_degree && !file.out_degree && file.lines_of_code).sort(byPath),
    long: files.filter((file) => file.analyzed && file.lines_of_code > LONG_FILE).sort((a, b) => b.lines_of_code - a.lines_of_code),
    unresolved: files.filter((file) => file.unresolved_dependencies.length).sort(byPath),
    unread: files.filter((file) => file.parse_error).sort(byPath),
  };
}
