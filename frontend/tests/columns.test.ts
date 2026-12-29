import assert from "node:assert/strict";
import { test } from "node:test";
import { columnsAround, firstView, lineBetween, placeColumns, READABLE } from "../src/components/graph/columns.ts";
import { whyInferred } from "../src/components/graph/evidence.ts";
import { linksOf, type Edge } from "../src/components/graph/paths.ts";

const links = (...pairs: string[]) => linksOf(pairs.map((pair): Edge => {
  const [source, target] = pair.split(">");
  return { id: pair, source, target, data: { relationship: "imports" } };
}));
const around = (graph: ReturnType<typeof links>, start: string, usedBy = 1, uses = 1, limit = 50) =>
  columnsAround(graph, start, { usedBy, uses, limit, path: (id) => id });

test("a file stands between what uses it and what it uses, without the arrows of its neighbours", () => {
  const found = around(links("b>me", "a>me", "me>z", "me>y", "a>b", "a>y", "other>y"), "me");
  assert.deepEqual(found.columns, [[-1, ["a", "b"]], [0, ["me"]], [1, ["y", "z"]]]);
  assert.deepEqual([...found.drawn].sort(), ["a>me", "b>me", "me>y", "me>z"]);
  assert.equal(found.left, 2);
});

test("impact has one column per step and draws every shortest way", () => {
  const found = around(links("b>me", "a>me", "c>b", "c>a", "d>c", "d>me", "me>x"), "me", Infinity, 0);
  assert.deepEqual(found.columns, [[-2, ["c"]], [-1, ["a", "b", "d"]], [0, ["me"]]]);
  assert.deepEqual([...found.drawn].sort(), ["a>me", "b>me", "c>a", "c>b", "d>me"]);
  assert.equal(found.left, 1);
});

test("a file in a loop is shown once, and both directions are drawn", () => {
  const found = around(links("a>me", "me>a", "me>me"), "me", 2, 2);
  assert.deepEqual(found.columns, [[-1, ["a"]], [0, ["me"]]]);
  assert.ok(found.drawn.has("a>me") && found.drawn.has("me>a"));
  // Impact only asks who is affected.
  assert.deepEqual([...around(links("a>me", "me>a"), "me", 2, 0).drawn], ["a>me"]);
});

test("files further out stand near the file they lead to", () => {
  const found = around(links("a>me", "b>me", "x>b", "y>a"), "me", 2);
  assert.deepEqual(found.columns[0], [-2, ["y", "x"]]);
});

test("the nearest files are kept, and the number of all is known", () => {
  const found = around(links("a>me", "b>a", "c>b"), "me", Infinity, 0, 3);
  assert.deepEqual([...found.column.keys()], ["me", "a", "b"]);
  assert.equal(found.total, 4);
});

test("a new drawing keeps the names readable and never starts beside the files", () => {
  const pane = { width: 680, height: 500 };
  const view = (box: { x: number; y: number; width: number; height: number }) => firstView(box, { x: 0, y: 0 }, pane, 28);
  assert.equal(view({ x: 0, y: 0, width: 220, height: 32 }).zoom, 1);
  const tall = view({ x: -284, y: -2000, width: 788, height: 4032 });
  assert.equal(tall.zoom, READABLE);
  // The file itself is in the middle of the room below the headings.
  assert.equal(Math.round(16 * tall.zoom + tall.y), 28 + 20 + 216);
  // Five columns to the left: the file is the last one and stays in sight.
  const wide = view({ x: -1420, y: -100, width: 1640, height: 232 });
  assert.equal(Math.round(220 * wide.zoom + wide.x), 660);
  for (const place of placeColumns(around(links("a>me"), "me")).values()) assert.equal(place.y, 0);
});

test("a line backwards leaves on the other side, so two files that use each other have two lines", () => {
  const [forward] = lineBetween({ x: 0, y: 0 }, { x: 284, y: 0 }, false);
  assert.ok(forward.startsWith("M220 16") && forward.endsWith("284 16"));
  const [back] = lineBetween({ x: 284, y: 0 }, { x: 0, y: 0 }, false);
  assert.ok(back.startsWith("M284 24") && back.endsWith("220 24"));
  const [up, , middle] = lineBetween({ x: 0, y: 84 }, { x: 0, y: 0 }, true);
  assert.ok(up.startsWith("M118 84") && up.endsWith("118 32"));
  assert.equal(middle, 58);
});

test("a guessed target says why, and an unknown reason still counts as a guess", () => {
  const edge = (data: Edge["data"]): Edge => ({ id: "1", source: "a", target: "b", data });
  assert.equal(whyInferred(edge({ relationship: "imports", line: 3 })), null);
  assert.equal(whyInferred(edge({ relationship: "imports" })), null);
  assert.equal(whyInferred(edge({ relationship: "extends", line: 3 })), null);
  assert.match(whyInferred(edge({ relationship: "extends" }))!, /class with this name/);
  assert.match(whyInferred(edge({ relationship: "imports", line: 3, inferred: "alias" }))!, /@\//);
  assert.ok(whyInferred(edge({ relationship: "imports", line: 3, inferred: "new" })));
});
