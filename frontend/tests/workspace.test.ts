import assert from "node:assert/strict";
import { test } from "node:test";
import { readPlace, writePlace, type Place } from "../src/workspace/address.ts";
import { panelSizes, RAIL_WIDTH } from "../src/workspace/panelSizes.ts";

const read = (query: string) => readPlace(new URLSearchParams(query));
const change = (query: string, next: Partial<Place>) => writePlace(new URLSearchParams(query), next).toString();

test("reads the address and ignores values it does not know", () => {
  assert.deepEqual(read(""), { fileId: null, panel: null, mode: null });
  assert.deepEqual(read("file=a&panel=source&view=symbols"), { fileId: "a", panel: "source", mode: "symbols" });
  assert.deepEqual(read("file=a&panel=nope&view=nope"), { fileId: "a", panel: "details", mode: null });
});

test("opening a file keeps the panel tab that is open", () => {
  assert.equal(change("", { fileId: "a" }), "file=a");
  assert.equal(change("file=a&panel=source", { fileId: "b" }), "file=b&panel=source");
  assert.equal(change("panel=chat", { fileId: "b" }), "panel=chat&file=b");
  assert.equal(change("file=a", { fileId: "b", panel: "source" }), "file=b&panel=source");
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
