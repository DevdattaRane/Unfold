import { reach, type Links } from "./paths.ts";
import { routePath, type Point } from "./route.ts";

export const ROW_WIDTH = 220;
export const ROW_HEIGHT = 32;
const COLUMN = ROW_WIDTH + 64;
const ROW = ROW_HEIGHT + 6;
const LINK = ROW_HEIGHT + 52;
/** At this size a file name of 13 px is 11 px high. */
export const READABLE = 0.85;

export interface Columns {
  /** Per file, how many steps it is away: minus for files that use the start, plus for files it uses. */
  column: Map<string, number>;
  /** From left to right, and each one from top to bottom. */
  columns: [step: number, ids: string[]][];
  /** The connections on a way to or from the start. The others between these files would hide the answer. */
  drawn: Set<string>;
  /** How many connections between these files are left out. */
  left: number;
  /** How many files were found, also above the limit. */
  total: number;
}

/** Puts one file between what uses it and what it uses. */
export function columnsAround(links: Links, start: string, { usedBy, uses, limit, path }: {
  /** Steps to follow in each direction. */
  usedBy: number;
  uses: number;
  limit: number;
  path: (id: string) => string;
}): Columns {
  const users = reach(links, start, "in", usedBy);
  const used = reach(links, start, "out", uses);
  const found = new Map<string, number>([[start, 0]]);
  for (const [id, { steps }] of used) if (steps) found.set(id, steps);
  // A file on both sides is part of a loop. The shorter way counts, and at the same distance that it depends on the start.
  for (const [id, { steps }] of users) if (steps && steps <= (found.get(id) ?? Infinity)) found.set(id, -steps);

  const nearest = [...found].sort((a, b) => Math.abs(a[1]) - Math.abs(b[1])).slice(0, limit);
  const column = new Map(nearest);
  const groups = new Map<number, string[]>();
  for (const [id, step] of nearest) groups.set(step, [...(groups.get(step) ?? []), id]);

  const drawn = new Set<string>();
  let left = 0;
  for (const id of column.keys()) {
    for (const edge of links.out.get(id) ?? []) {
      if (!column.has(edge.target)) continue;
      const forward = column.get(edge.target) === column.get(id)! + 1;
      // What the start uses is only drawn when that is part of the question.
      if ((forward && (uses || id !== start)) || edge.target === start || (id === start && uses)) drawn.add(edge.id);
      else left += 1;
    }
  }

  // Next to the start the files follow their folders. Further out they stand near the file they lead to.
  const place = new Map<string, number>([[start, 0]]);
  for (const step of [...groups.keys()].sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const ids = groups.get(step)!;
    const inner = (id: string) => {
      const next = (step < 0 ? links.out.get(id)?.map((edge) => edge.target) : links.in.get(id)?.map((edge) => edge.source)) ?? [];
      const places = next.filter((other) => column.get(other) === step - Math.sign(step)).map((other) => place.get(other)!);
      return places.reduce((sum, value) => sum + value, 0) / (places.length || 1);
    };
    const height = new Map(ids.map((id) => [id, Math.abs(step) > 1 ? inner(id) : 0]));
    ids.sort((a, b) => height.get(a)! - height.get(b)! || path(a).localeCompare(path(b)));
    ids.forEach((id, index) => place.set(id, (index + 0.5) / ids.length));
  }
  return { column, columns: [...groups].sort((a, b) => a[0] - b[0]), drawn, left, total: found.size };
}

/** Every column is centered on the start. */
export function placeColumns({ columns }: Pick<Columns, "columns">): Map<string, Point> {
  return new Map(columns.flatMap(([step, ids]) =>
    ids.map((id, index): [string, Point] => [id, { x: step * COLUMN, y: (index - (ids.length - 1) / 2) * ROW }])));
}

/** A traced path runs down, like its list in the file panel. */
export function placePath(ids: string[]): Map<string, Point> {
  return new Map(ids.map((id, index) => [id, { x: 0, y: index * LINK }]));
}

/** The line between two files in columns, or in a path that runs down, and the place of its label. A line backwards leaves on the other side. */
export function lineBetween(from: Point, to: Point, down: boolean): [path: string, labelX: number, labelY: number] {
  const forward = down ? to.y > from.y : to.x > from.x;
  // Two files that use each other have two lines, which must not cover each other.
  const beside = forward ? 0 : 8;
  const edge = ({ x, y }: Point, far: boolean): Point =>
    down ? { x: x + ROW_WIDTH / 2 + beside, y: y + (far ? ROW_HEIGHT : 0) } : { x: x + (far ? ROW_WIDTH : 0), y: y + ROW_HEIGHT / 2 + beside };
  const start = edge(from, forward);
  const end = edge(to, !forward);
  return [routePath(start, [], end, 0, down), (start.x + end.x) / 2, (start.y + end.y) / 2];
}

/** Where a new drawing starts. The names always stay readable, so what does not fit is reached by scrolling. */
export function firstView(box: { x: number; y: number; width: number; height: number }, start: Point, pane: { width: number; height: number }, top: number) {
  const pad = 20;
  const width = pane.width - pad * 2;
  const height = pane.height - top - pad * 2;
  const zoom = Math.max(READABLE, Math.min(1, width / box.width, height / box.height));
  const along = (from: number, middle: number, begin: number, length: number, room: number) => {
    if (length * zoom <= room) return from + (room - length * zoom) / 2 - begin * zoom;
    // Too long: the start is in the middle, but no room is wasted beyond the last file.
    const centered = from + room / 2 - middle * zoom;
    return Math.min(from - begin * zoom, Math.max(from + room - (begin + length) * zoom, centered));
  };
  return {
    x: along(pad, start.x + ROW_WIDTH / 2, box.x, box.width, width),
    y: along(top + pad, start.y + ROW_HEIGHT / 2, box.y, box.height, height),
    zoom,
  };
}
