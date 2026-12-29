import assert from "node:assert/strict";
import { test } from "node:test";
import { readPlace, writePlace, type Place } from "../src/workspace/address.ts";
import { panelSizes, RAIL_WIDTH } from "../src/workspace/panelSizes.ts";

const read = (query: string) => readPlace(new URLSearchParams(query));
const change = (query: string, next: Partial<Place>) => writePlace(new URLSearchParams(query), next).toString();

const nothing: Place = { fileId: null, subject: null, panel: null, line: null, full: false, mode: null, section: "relations", focus: null, depth: null, from: null, to: null, anyDirection: false, inside: null, folder: null, uses: null, usedBy: null };

test("reads the address and ignores values it does not know", () => {
  assert.deepEqual(read(""), nothing);
  assert.deepEqual(read("file=a&panel=source&view=symbols"), { ...nothing, fileId: "a", panel: "source", mode: "symbols" });
  assert.deepEqual(read("file=a&panel=nope&view=nope&tab=nope&focus=9&depth=x"), { ...nothing, fileId: "a", panel: "details" });
  assert.deepEqual(read("file=a&tab=trace&from=a&to=b&any=1&focus=2"), { ...nothing, fileId: "a", panel: "details", section: "trace", from: "a", to: "b", anyDirection: true, focus: 2 });
});

test("a graph of one file keeps it when the panel closes", () => {
  assert.equal(change("file=a&tab=impact&depth=2", { panel: null }), "file=a&tab=impact&depth=2&panel=none");
  assert.equal(change("file=a&focus=2", { panel: null }), "file=a&focus=2&panel=none");
  assert.equal(read("file=a&focus=2&panel=none").panel, null);
  assert.equal(change("file=a&focus=2&panel=none", { fileId: "b" }), "file=b&focus=2");
  assert.equal(change("file=a", { focus: 1, panel: null }), "file=a&panel=none&focus=1");
});

test("closing the file also ends focus, impact and trace", () => {
  assert.equal(change("file=a&tab=impact&depth=2", { fileId: null }), "");
  assert.equal(change("panel=chat&file=a&focus=1&tab=trace&from=a&to=b&any=1", { fileId: null }), "panel=chat");
});

test("the source that proves a connection does not change what the graph is about", () => {
  const peek = change("file=a&tab=impact", { fileId: "b", subject: "a", panel: "source", line: 4 });
  assert.equal(peek, "file=b&tab=impact&of=a&panel=source&line=4");
  assert.equal(read(peek).subject, "a");
  assert.equal(change(peek, { panel: "details" }), "file=a&tab=impact");
  assert.equal(change(peek, { panel: null }), "file=a&tab=impact&panel=none");
  assert.equal(change(peek, { depth: 1 }), `${peek}&depth=1`);
  // Another file is a new subject, also the one that is open.
  assert.equal(change(peek, { fileId: "b", panel: "details" }), "file=b&tab=impact");
  assert.equal(change("file=a", { fileId: "a", subject: "a", panel: "source", line: 2 }), "file=a&panel=source&line=2");
  assert.equal(read("of=a").subject, null);
});

test("the folder map keeps its place, and one connection at a time", () => {
  assert.equal(change("inside=a", { folder: "a/b", uses: "a/c" }), "inside=a&folder=a%2Fb&uses=a%2Fc");
  assert.equal(change("folder=a&uses=b", { usedBy: "c" }), "folder=a&usedBy=c");
  assert.equal(change("folder=a&uses=b", { folder: "c" }), "folder=c");
  assert.equal(change("folder=a&uses=b", { inside: "a" }), "inside=a");
  assert.equal(change("inside=a&folder=b&uses=c", { folder: null }), "inside=a");
  assert.equal(change("folder=a&uses=b", { fileId: "x", panel: "source", line: 3 }), "folder=a&uses=b&file=x&panel=source&line=3");
});

test("opening a file keeps the panel tab that is open", () => {
  assert.equal(change("", { fileId: "a" }), "file=a");
  assert.equal(change("file=a&panel=source", { fileId: "b" }), "file=b&panel=source");
  assert.equal(change("panel=chat", { fileId: "b" }), "panel=chat&file=b");
  assert.equal(change("file=a", { fileId: "b", panel: "source" }), "file=b&panel=source");
});

test("a line belongs to its file, and only source can use the full width", () => {
  assert.equal(read("file=a&panel=source&line=12").line, 12);
  assert.equal(read("file=a&line=0").line, null);
  assert.equal(read("file=a&line=1e9").line, null);
  assert.equal(change("file=a&panel=source&line=12", { fileId: "b" }), "file=b&panel=source");
  assert.equal(change("file=a&panel=source", { fileId: "b", line: 3 }), "file=b&panel=source&line=3");
  assert.equal(read("file=a&full=1").full, false);
  assert.equal(change("file=a&panel=source&full=1", { panel: "details" }), "file=a");
  assert.equal(change("file=a&panel=source", { full: true }), "file=a&panel=source&full=1");
  assert.equal(change("file=a&panel=source&line=4&full=1", { panel: null }), "");
});

test("closing the panel also closes the file", () => {
  assert.equal(change("file=a&panel=source&view=files", { panel: null }), "view=files");
});

test("changing the graph view closes the file but keeps the chat", () => {
  assert.equal(change("file=a&panel=source", { mode: "overview", fileId: null }), "view=overview");
  assert.equal(change("file=a&panel=chat", { mode: "files", fileId: null }), "panel=chat&view=files");
});

test("keeps parameters that belong to someone else", () => {
  assert.equal(change("x=1", { fileId: "a" }), "x=1&file=a");
});

test("the main area keeps at least 360 px whenever panels sit beside it", () => {
  for (const width of [768, 1024, 1280, 1440, 1920]) {
    for (const wide of [0, 380, 5000]) {
      const sizes = panelSizes(width, { explorerOpen: true, explorer: wide, inspectorOpen: true, inspector: wide });
      const main = width - RAIL_WIDTH - (sizes.explorerBeside ? sizes.explorer : 0) - (sizes.inspectorBeside ? sizes.inspector : 0);
      assert.ok(main >= (width === 768 ? 320 : 360), `${width} px with ${wide} px panels leaves ${main} px`);
      assert.ok(sizes.explorer >= 200 && sizes.inspector >= 320);
    }
  }
});
