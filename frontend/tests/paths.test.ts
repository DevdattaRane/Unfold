import assert from "node:assert/strict";
import { test } from "node:test";
import { findPath, importLinks, linksOf, neighborhood, reach, type Edge } from "../src/components/graph/paths.ts";
import { routePath } from "../src/components/graph/route.ts";

const edge = (pair: string, relationship = "imports"): Edge => {
  const [source, target] = pair.split(">");
  return { id: `${pair}:${relationship}`, source, target, data: { relationship } };
};
const graph = (...pairs: string[]) => linksOf(pairs.map((pair) => edge(pair)));
const ids = (path: { id: string }[] | null) => path?.map((step) => step.id).join(" ");

test("finds the shortest path in arrow direction", () => {
  const links = graph("a>b", "b>c", "c>d", "a>c");
  assert.equal(ids(findPath(links, "a", "d")), "a c d");
  assert.equal(findPath(links, "a", "d")![1].edge!.id, "a>c:imports");
  assert.equal(findPath(links, "d", "a"), null);
  assert.equal(ids(findPath(links, "d", "a", true)), "d c a");
});

test("loops end, and a file reaches itself in no steps", () => {
  const links = graph("a>b", "b>c", "c>a", "c>c");
  assert.equal(ids(findPath(links, "a", "c")), "a b c");
  assert.equal(findPath(links, "a", "x"), null);
  assert.equal(ids(findPath(links, "a", "a")), "a");
  assert.deepEqual([...reach(links, "a", "in").keys()], ["a", "c", "b"]);
});

test("impact follows importers up to the chosen steps", () => {
  const links = graph("b>a", "c>b", "d>c", "a>z");
  const steps = (max?: number) => [...reach(links, "a", "in", max)].map(([id, { steps }]) => `${id}${steps}`).join(" ");
  assert.equal(steps(), "a0 b1 c2 d3");
  assert.equal(steps(2), "a0 b1 c2");
  assert.equal(steps(1), "a0 b1");
  assert.equal(reach(links, "a", "in").get("c")!.edge!.target, "b");
});

test("a neighborhood has no other users of a shared file, and keeps the nearest", () => {
  const links = graph("a>shared", "other>shared", "user>a", "user2>user", "shared>deep");
  assert.deepEqual([...neighborhood(links, "a", 1, 50).ids].sort(), ["a", "shared", "user"]);
  assert.deepEqual([...neighborhood(links, "a", 2, 50).ids].sort(), ["a", "deep", "shared", "user", "user2"]);
  const limited = neighborhood(links, "a", 2, 3);
  assert.deepEqual([...limited.ids].sort(), ["a", "shared", "user"]);
  assert.equal(limited.total, 5);
});

test("class names do not count as imports", () => {
  const links = importLinks([edge("a>b"), edge("a>c", "extends")]);
  assert.deepEqual([...reach(links, "a", "out").keys()], ["a", "b"]);
});

test("a long chain and a large graph stay fast", () => {
  const pairs = Array.from({ length: 5000 }, (_, i) => `${i}>${i + 1}`);
  const started = performance.now();
  assert.equal(findPath(graph(...pairs), "0", "5000")!.length, 5001);
  assert.ok(performance.now() - started < 500);
});

test("a line stays level beside every column it passes", () => {
  assert.equal(routePath({ x: 0, y: 0 }, [], { x: 100, y: 40 }, 20), "M0 0 C50 0 50 40 100 40");
  assert.equal(routePath({ x: 0, y: 0 }, [{ x: 100, y: 30 }], { x: 200, y: 0 }, 20), "M0 0 C45 0 45 30 90 30 H110 C155 30 155 0 200 0");
  // From top to bottom it is the same line with x and y changed.
  assert.equal(routePath({ x: 0, y: 0 }, [{ x: 30, y: 100 }], { x: 0, y: 200 }, 20, true), "M0 0 C0 45 30 45 30 90 V110 C30 155 0 155 0 200");
});
