import assert from "node:assert/strict";
import { test } from "node:test";
import { folderOf, partIndex, partName, partsOf } from "../src/components/graph/parts.ts";

const files = (...paths: string[]) => paths.map((path) => ({ id: path, path }));
const many = (folder: string, count: number) => Array.from({ length: count }, (_, index) => `${folder}/f${index}.ts`);
const counts = (parts: Map<string, unknown[]>) => Object.fromEntries([...parts].map(([part, list]) => [part, list.length]).sort());

test("large folders are split, small ones stay whole", () => {
  const project = files("README.md", "backend/main.py", ...many("backend/api", 6), ...many("backend/db/sql", 5), ...many("web", 4), "docs/a/b.md");
  assert.deepEqual(counts(partsOf(project)), { ".": 1, "backend/*": 1, "backend/api": 6, "backend/db/sql": 5, docs: 1, web: 4 });
});

test("one folder around everything is opened", () => {
  assert.deepEqual(counts(partsOf(files("src/a/x.ts", "src/b/y.ts"))), { "src/a": 1, "src/b": 1 });
  assert.deepEqual(counts(partsOf(files("src/x.ts", "src/y.ts"))), { src: 2 });
  assert.deepEqual(counts(partsOf([])), {});
});

test("shows the insides of one folder, and not of one with a similar name", () => {
  const project = files("app/a/x.ts", "app/b/y.ts", "app/z.ts", "app2/a/x.ts");
  assert.deepEqual(counts(partsOf(project, "app")), { "app/*": 1, "app/a": 1, "app/b": 1 });
});

test("a large folder is not split when that gives too many parts", () => {
  const project = files(...Array.from({ length: 30 }, (_, index) => `lib/p${index}/x.ts`), "app/a.ts");
  assert.deepEqual(counts(partsOf(project)), { app: 1, lib: 30 });
  // Its insides can still be opened on their own.
  assert.equal(partsOf(project, "lib").size, 30);
});

test("every file has one part, and a part knows its folder", () => {
  const project = files("a.ts", "x/a.ts", "x/y/a.ts");
  assert.deepEqual(Object.keys(partIndex(partsOf(project))).sort(), ["a.ts", "x/a.ts", "x/y/a.ts"]);
  assert.deepEqual([folderOf("."), folderOf("x/*"), folderOf("x/y")], ["", "x", "x/y"]);
  assert.equal(partName("."), "Top folder");
});
