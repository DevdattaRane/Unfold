import assert from "node:assert/strict";
import { test } from "node:test";
import { exportName, pngScale, toJson, toMermaid, toSvg, type ExportGraph } from "../src/components/graph/exportGraph.ts";
import type { Edge } from "../src/components/graph/paths.ts";
import { findInsights, findLoops, partLinks } from "../src/insights/insights.ts";
import { markdownReport } from "../src/insights/report.ts";
import { githubCompareUrl, otherVersions } from "../src/services/repository.ts";
import type { AnalysisOverview, FileRecord, Repository } from "../src/types/index.ts";

const edge = (pair: string, relationship = "imports"): Edge => {
  const [source, target] = pair.split(">");
  return { id: `${pair}:${relationship}`, source, target, data: { relationship } };
};
const edges = (...pairs: string[]) => pairs.map((pair) => edge(pair));
const file = (path: string, change: Partial<FileRecord> = {}) => ({ id: path, path, name: path, analyzed: true, lines_of_code: 10, in_degree: 0, out_degree: 0, unresolved_dependencies: [], ...change }) as FileRecord;
const repo = (change: Partial<Repository> = {}): Repository => ({
  id: "1", name: "Repo", owner: "Owner", source: "github", created_at: "", status: "ready", stage: "ready", file_count: 1, analyzed_files: 1, commit: "7fd1a60b01f91b314f59955a4e4d4e80d8edf11d", analyzed_at: "2026-12-01T10:00:00Z", ...change,
});

/** Every step of a loop has to be a real import. */
const isLoop = (files: string[], list: Edge[]) => files.every((id, index) => list.some((item) => item.source === id && item.target === files[(index + 1) % files.length]));

test("finds loops, each with a real path, and nothing where there is none", () => {
  const list = edges("a>b", "b>c", "c>a", "c>d", "d>c", "x>y", "y>x", "m>n");
  const loops = findLoops(list);
  assert.deepEqual(loops.map((loop) => loop.size), [4, 2]);
  assert.deepEqual([...loops[0].files].sort(), ["c", "d"]);
  assert.ok(loops.every((loop) => isLoop(loop.files, list)));
  const triangle = edges("a>b", "b>c", "c>a");
  assert.equal(findLoops(triangle)[0].files.length, 3);
  assert.ok(isLoop(findLoops(triangle)[0].files, triangle));
  assert.deepEqual(findLoops(edges("a>b", "a>c", "b>d", "c>d")), []);
  assert.deepEqual(findLoops([edge("a>b"), edge("b>a", "extends")]), []);
});

test("a very long chain of imports does not break the search", () => {
  const list = Array.from({ length: 20000 }, (_, index) => edge(`f${index}>f${index + 1}`));
  assert.deepEqual(findLoops(list), []);
});

test("imports between parts keep their evidence", () => {
  const parts = partLinks([...edges("a>b", "a>c", "b>a", "b>c"), edge("c>a", "extends")], { a: "ui", b: "api", c: "api" });
  assert.deepEqual(parts.map(({ from, to, edges, mutual }) => [from, to, edges.length, mutual]), [["ui", "api", 2, true], ["api", "ui", 1, true]]);
});

test("files alone are source files that were read and are not empty", () => {
  const files = [file("alone.py"), file("empty.py", { lines_of_code: 0 }), file("notes.md", { analyzed: false }), file("broken.py", { parse_error: "line 1" }), file("used.py", { in_degree: 3 })];
  const found = findInsights(files, [], {});
  assert.deepEqual(found.alone.map((item) => item.path), ["alone.py"]);
  assert.deepEqual(found.unread.map((item) => item.path), ["broken.py"]);
  assert.deepEqual(found.used.map((item) => item.path), ["used.py"]);
});

const graph: ExportGraph = {
  view: "File graph", arrows: "An arrow is an import.", filters: ['path contains "<x>"'], down: false, nodeWidth: 200, nodeHeight: 48, headings: [{ x: 0, text: "Uses & <more>" }],
  nodes: [
    { id: "a", name: 'a"<b>&#.py', path: 'app/a"<b>&#.py', type: "File", lines: 3, x: -50, y: 0, selected: true },
    { id: "b", name: "b\u0001.py", path: "b\u0001.py", type: "API", lines: 1, x: 300, y: 80, selected: false },
  ],
  edges: [{ from: "a", to: "b", relation: "imports", spec: "b", line: "M0 0L1 1", color: "#111111" }, { from: "b", to: "a", relation: "extends", line: "M1 1L0 0", color: "#222222", dash: "6 4" }],
};
const colors = { background: "#fff", surface: "#fff", border: "#ccc", text: "#000", secondary: "#555", accent: "#60c", type: () => "#090" };

test("names from the project cannot break an exported picture", () => {
  const { svg, width, height } = toSvg(repo(), graph, colors);
  assert.ok(!svg.includes("<b>") && !svg.includes("<x>") && !svg.includes("\u0001"));
  assert.ok(svg.includes("Owner/Repo · Default branch at 7fd1a60") && svg.includes("Analyzed 2026-12-01") && svg.includes("read, not run"));
  assert.equal((svg.match(/<g[ >]/g) ?? []).length, (svg.match(/<\/g>/g) ?? []).length);
  assert.ok(width >= 614 && height > 128);
});

test("Mermaid and JSON hold the shown files, connections and where they come from", () => {
  const mermaid = toMermaid(repo({ warning: "Cut {off}" }), graph);
  assert.ok(mermaid.startsWith("flowchart LR\n%% Owner/Repo"));
  assert.ok(mermaid.includes('n0["app/a#34;#60;b#62;&#35;.py"]') && mermaid.includes("n0 --> n1") && mermaid.includes("n1 -. extends .-> n0"));
  assert.ok(mermaid.includes("%% Cut off"));
  const json = JSON.parse(toJson(repo(), graph));
  assert.deepEqual([json.project, json.commit, json.view, json.nodes.length, json.edges[0].spec], ["Owner/Repo", repo().commit, "File graph", 2, "b"]);
  assert.ok(json.limitations.length && json.filters.length);
});

test("file names and picture sizes stay in their limits", () => {
  assert.equal(exportName(repo({ name: "../a b/c" }), "graph", "svg"), "a-b-c-7fd1a60-graph.svg");
  assert.equal(exportName(repo({ name: "日本", commit: null }), "graph", "svg"), "project-graph.svg");
  assert.equal(pngScale(1000, 500), 2);
  assert.ok(40000 * pngScale(40000, 30000) <= 8000);
});

test("the report names the version and does not let project text become markup", () => {
  const analysis = { entry_points: [{ file_id: "a", path: "a`.py", confidence: "confirmed", reason: "main block" }], languages: { Python: 2 }, frameworks: [], libraries: [], stats: { edgeCount: 2 }, description: { text: "Hi <img src=x> [a](b)\n# Title", path: "README.md" } } as unknown as AnalysisOverview;
  const files = [file("a"), file("b")];
  const report = markdownReport(repo(), analysis, files, findInsights(files, edges("a>b", "b>a"), { a: "x", b: "y" }), new Date("2026-12-29"));
  assert.ok(report.includes("Default branch at 7fd1a60") && report.includes("Analyzed: 2026-12-01") && report.includes("made by Unfold: 2026-12-29"));
  assert.ok(report.includes("\\<img") && report.includes("\\[a\\](b) \\# Title") && report.includes("`a'.py`"));
  assert.ok(/2 files, for example `(a` → `b` → `a|b` → `a` → `b)`/.test(report) && report.includes("read, not run"));
});

test("only versions of the same project are offered first", () => {
  const list = [repo(), repo({ id: "2", owner: "OWNER" }), repo({ id: "3", name: "Other" }), repo({ id: "4", status: "failed" }), repo({ id: "5", source: "zip", owner: "local" })];
  assert.deepEqual(otherVersions(list, list[0]).same.map((item) => item.id), ["2"]);
  assert.deepEqual(otherVersions(list, list[0]).uploads.map((item) => item.id), ["5"]);
  assert.deepEqual(otherVersions(list, list[4]).uploads.map((item) => item.id), ["1", "2"]);
  assert.equal(githubCompareUrl(list[0], list[1]), null);
  assert.equal(githubCompareUrl(list[0], repo({ commit: "abc" })), `https://github.com/Owner/Repo/compare/${repo().commit}...abc`);
  assert.equal(githubCompareUrl(list[2], repo({ commit: "abc" })), null);
});
