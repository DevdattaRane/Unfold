import assert from "node:assert/strict";
import { test } from "node:test";
import { fuzzy, search } from "../src/components/palette/fuzzy.ts";

const paths = ["backend/services/auth_service.py", "backend/routes/auth.py", "frontend/src/store/authStore.ts", "authors/list.txt", "README.md"];
const find = (query: string) => search(query, paths, (path) => path, 10).map(({ item }) => item);

test("a file name counts more than a folder name", () => {
  assert.equal(find("auth")[0], "backend/routes/auth.py");
  assert.equal(find("auth").at(-1), "authors/list.txt");
});

test("finds letters that are not next to each other, and several words", () => {
  assert.equal(find("authserv")[0], "backend/services/auth_service.py");
  assert.deepEqual(find("as").slice(0, 2).sort(), ["backend/services/auth_service.py", "frontend/src/store/authStore.ts"]);
  assert.deepEqual(find("store auth"), ["frontend/src/store/authStore.ts"]);
  assert.deepEqual(find("auth zzz"), []);
  assert.equal(fuzzy("auth", "backend/utils/hash.py"), null);
});

test("a folder lists its files", () => {
  assert.deepEqual(find("backend/routes/"), ["backend/routes/auth.py"]);
});

test("reports which letters matched", () => {
  assert.deepEqual(fuzzy("md", "README.md")!.hits, [7, 8]);
  assert.deepEqual(fuzzy("rd", "README.md")!.hits, [0, 3]);
  assert.deepEqual(fuzzy("b", "İab")!.hits, [2]);
  assert.equal(fuzzy("", "README.md")!.hits.length, 0);
});

test("five thousand paths are searched quickly", () => {
  const many = Array.from({ length: 5000 }, (_, i) => `packages/module_${i}/src/some/deep/folder/file_name_${i}.py`);
  const started = performance.now();
  assert.equal(search("fname499", many, (path) => path, 5).length, 5);
  assert.ok(performance.now() - started < 250);
});
