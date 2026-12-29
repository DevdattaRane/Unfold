import assert from "node:assert/strict";
import { test } from "node:test";
import { ago, findImported, githubFileUrl, revisionOf, sourceOf } from "../src/services/repository.ts";
import type { Repository } from "../src/types/index.ts";

const commit = "7fd1a60b01f91b314f59955a4e4d4e80d8edf11d";
const repo = (change: Partial<Repository>): Repository => ({
  id: "1", name: "Repo", owner: "Owner", created_at: "2026-01-01T00:00:00Z", status: "ready", stage: "ready", file_count: 1, analyzed_files: 1, ...change,
});

test("older projects show their source by owner", () => {
  assert.equal(sourceOf(repo({})), "github");
  assert.equal(sourceOf(repo({ owner: "local" })), "zip");
  assert.equal(sourceOf(repo({ owner: "unfold-demo" })), "sample");
  assert.equal(sourceOf(repo({ owner: "local", source: "github" })), "github");
});

test("says exactly which version was analyzed, and does not guess", () => {
  assert.equal(revisionOf(repo({ commit })), "Default branch at 7fd1a60");
  assert.equal(revisionOf(repo({ commit, ref: "dev" })), "dev at 7fd1a60");
  assert.equal(revisionOf(repo({ commit, ref: "7fd1a60b" })), "Commit 7fd1a60");
  assert.equal(revisionOf(repo({})), "GitHub, commit unknown");
  assert.equal(revisionOf(repo({ source: "zip" })), "ZIP upload");
});

test("links to a file only when the commit is known", () => {
  assert.equal(githubFileUrl(repo({ commit }), "src/[id]/a b#.ts", 3), `https://github.com/Owner/Repo/blob/${commit}/src/%5Bid%5D/a%20b%23.ts#L3`);
  assert.equal(githubFileUrl(repo({}), "a.ts"), null);
  assert.equal(githubFileUrl(repo({ commit, source: "zip" }), "a.ts"), null);
  assert.equal(githubFileUrl(null, "a.ts"), null);
});

test("finds a repository that was imported before", () => {
  const repos = [repo({ id: "failed", status: "failed", stage: "failed" }), repo({ id: "main" }), repo({ id: "dev", ref: "dev" })];
  for (const link of ["https://github.com/owner/repo", "github.com/owner/repo.git", "owner/repo/", "git@github.com:owner/repo.git"]) {
    assert.equal(findImported(repos, link, "")?.id, "main", link);
  }
  assert.equal(findImported(repos, "owner/repo", " dev ")?.id, "dev");
  assert.equal(findImported(repos, "owner/repo", "other"), undefined);
  assert.equal(findImported(repos, "https://github.com/owner/repo/tree/main", ""), undefined);
  assert.equal(findImported(repos, "https://gitlab.com/owner/repo", ""), undefined);
});

test("writes times in words", () => {
  const now = Date.parse("2026-01-10T12:00:00Z");
  assert.equal(ago("2026-01-10T11:59:30Z", now), "just now");
  assert.equal(ago("2026-01-10T11:00:00Z", now), "1 hour ago");
  assert.equal(ago("2026-01-09T11:00:00Z", now), "yesterday");
  assert.equal(ago("2025-01-01T00:00:00Z", now), "last year");
});
