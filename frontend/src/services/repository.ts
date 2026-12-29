import type { Repository } from "../types/index.ts";

export type Source = "github" | "zip" | "sample";

export const canOpen = (repo: Repository) => repo.status === "ready" || repo.stage === "preparing_sources";
export const isBusy = (repo: Repository) => !canOpen(repo) && repo.status !== "failed";

/** Projects from before the source was stored only have the owner to tell. */
export function sourceOf(repo: Repository): Source {
  return repo.source ?? (repo.owner === "local" ? "zip" : repo.owner === "unfold-demo" ? "sample" : "github");
}

export const fullName = (repo: Repository) => (sourceOf(repo) === "github" ? `${repo.owner}/${repo.name}` : repo.name);

/** The page of the repository on GitHub, or null for a ZIP or the sample. */
export const githubUrl = (repo: Repository) => (sourceOf(repo) === "github" ? `https://github.com/${repo.owner}/${repo.name}` : null);

/** A file on GitHub exactly as it was analyzed. Without the commit the page could show other code, so then there is no link. */
export function githubFileUrl(repo: Repository | null, path: string, line?: number | null): string | null {
  const url = repo && githubUrl(repo);
  if (!url || !repo.commit) return null;
  return `${url}/blob/${repo.commit}/${path.split("/").map(encodeURIComponent).join("/")}${line ? `#L${line}` : ""}`;
}

/** Which version was analyzed, in words. */
export function revisionOf(repo: Repository): string {
  const source = sourceOf(repo);
  if (source === "sample") return "Bundled sample";
  const commit = repo.commit?.slice(0, 7);
  if (source === "zip") return commit ? `ZIP of commit ${commit}` : "ZIP upload";
  if (!commit) return isBusy(repo) || repo.status === "failed" ? repo.ref ?? "GitHub" : "GitHub, commit unknown";
  if (!repo.ref) return `Default branch at ${commit}`;
  return repo.commit?.startsWith(repo.ref) ? `Commit ${commit}` : `${repo.ref} at ${commit}`;
}

/** The project that already holds this link, or undefined. A link with a branch in it is not compared, as its branch is not known yet. */
export function findImported(repos: Repository[], link: string, ref: string): Repository | undefined {
  const match = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/|git@github\.com:)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(link.trim());
  if (!match) return undefined;
  const name = `${match[1]}/${match[2]}`.toLowerCase();
  return repos.find((repo) => canOpen(repo) && sourceOf(repo) === "github" && fullName(repo).toLowerCase() === name && (repo.ref ?? "") === ref.trim());
}

const UNITS = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]] as const;

export function ago(time: string | number, now = Date.now()): string {
  const seconds = (now - new Date(time).getTime()) / 1000;
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-Math.floor(seconds / size), unit);
  }
  return "just now";
}
