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

/** Other analyzed versions of the same project, and other uploads, which can be versions too because a ZIP says nothing about that. */
export function otherVersions(repos: Repository[], repo: Repository): { same: Repository[]; uploads: Repository[] } {
  const others = repos.filter((item) => item.id !== repo.id && item.status === "ready");
  const name = (item: Repository) => fullName(item).toLowerCase();
  const same = others.filter((item) => sourceOf(item) === sourceOf(repo) && name(item) === name(repo));
  return { same, uploads: others.filter((item) => !same.includes(item) && (sourceOf(item) === "zip" || (sourceOf(repo) === "zip" && item.name.toLowerCase() === repo.name.toLowerCase()))) };
}

/** What changed on GitHub between two analyzed commits, or null when that cannot be known. */
export function githubCompareUrl(from: Repository, to: Repository): string | null {
  const url = githubUrl(to);
  return url && url.toLowerCase() === githubUrl(from)?.toLowerCase() && from.commit && to.commit && from.commit !== to.commit ? `${url}/compare/${from.commit}...${to.commit}` : null;
}

const UNITS = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]] as const;

export function ago(time: string | number, now = Date.now()): string {
  const seconds = (now - new Date(time).getTime()) / 1000;
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-Math.floor(seconds / size), unit);
  }
  return "just now";
}
