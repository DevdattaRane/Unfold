import assert from "node:assert/strict";
import { test } from "node:test";
import { fileReference } from "../src/components/chat/reference.ts";
import { readEvents, type ChatEvent } from "../src/components/chat/stream.ts";

const files = new Map([["src/app.py", "1"], ["src/routes/auth.py", "2"], ["lib/routes/index.ts", "3"], ["web/routes/index.ts", "4"], ["README.md", "5"]]);

test("finds the file and line that an answer names", () => {
  assert.deepEqual(fileReference("src/app.py", files), { id: "1", path: "src/app.py", line: undefined });
  assert.deepEqual(fileReference("src/app.py:12", files), { id: "1", path: "src/app.py", line: 12 });
  assert.deepEqual(fileReference("./src/app.py#L3-L9", files), { id: "1", path: "src/app.py", line: 3 });
  assert.deepEqual(fileReference("routes/auth.py:4-8", files), { id: "2", path: "src/routes/auth.py", line: 4 });
  assert.equal((fileReference("README.md", files) as { id: string }).id, "5");
});

test("never links a file that is invented or not clear", () => {
  assert.equal(fileReference("src/invented.py:3", files), "unknown");
  assert.equal(fileReference("routes/index.ts", files), "unknown");
  for (const text of ["place()", "app.py", "npm run dev", "https://example.com/a.js", "a / b", ""]) assert.equal(fileReference(text, files), null, text);
});

test("reads events that arrive in pieces, also inside a letter", async () => {
  const bytes = new TextEncoder().encode('data: {"text": "Grüße"}\n\ndata: {"text": "!"}\r\n\r\ndata: {"done": true}');
  const events: ChatEvent[] = [];
  await readEvents(new ReadableStream({
    start(controller) {
      for (let at = 0; at < bytes.length; at += 3) controller.enqueue(bytes.slice(at, at + 3));
      controller.close();
    },
  }), (event) => events.push(event));
  assert.deepEqual(events, [{ text: "Grüße" }, { text: "!" }, { done: true }]);
});
