import { Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../components/layout/useSession";
import { RepositoryRow } from "../components/library/RepositoryRow";
import { useRepositories } from "../components/library/useRepositories";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { Input } from "../components/ui/Input";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState } from "../components/ui/states";
import { fullName } from "../services/repository";
import type { Repository } from "../types";
import { usePanelStore } from "../workspace/usePanelStore";

const VIEWS = {
  all: { label: "All", keep: () => true },
  saved: { label: "Saved", keep: (repo: Repository) => Boolean(repo.saved) },
  failed: { label: "Failed", keep: (repo: Repository) => repo.status === "failed" },
};
const SORTS = { opened: "Last opened", added: "Last added", name: "Name", files: "Most files" };
type View = keyof typeof VIEWS;
type Sort = keyof typeof SORTS;

export function RepositoriesPage() {
  const { user } = useSession();
  const { repos, error, refresh } = useRepositories();
  const opened = usePanelStore((state) => state.opened);
  const [query, setQuery] = useState("");
  const [params, setParams] = useSearchParams();
  const view = params.get("view") as View in VIEWS ? (params.get("view") as View) : "all";
  const sort = params.get("sort") as Sort in SORTS ? (params.get("sort") as Sort) : "opened";
  const choose = (name: string, value: string) => setParams((current) => {
    current.set(name, value);
    return current;
  }, { replace: true });

  const added = (repo: Repository) => Date.parse(repo.created_at);
  const compare: Record<Sort, (a: Repository, b: Repository) => number> = {
    opened: (a, b) => (opened[b.id] ?? 0) - (opened[a.id] ?? 0) || added(b) - added(a),
    added: (a, b) => added(b) - added(a),
    name: (a, b) => fullName(a).localeCompare(fullName(b)),
    files: (a, b) => b.file_count - a.file_count,
  };
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = (repos ?? [])
    .filter(VIEWS[view].keep)
    .filter((repo) => {
      const text = `${fullName(repo)} ${repo.language ?? ""} ${repo.ref ?? ""}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort(compare[sort]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Repositories</h1>
        <Link to="/" className={buttonClass("primary")}>Add a repository</Link>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Repository list"
          options={(Object.keys(VIEWS) as View[]).map((value) => ({ value, label: `${VIEWS[value].label}${repos ? ` ${repos.filter(VIEWS[value].keep).length}` : ""}` }))}
          value={view}
          onChange={(value) => choose("view", value)}
        />
        <div className="min-w-40 flex-1"><Input icon={<Search size={14} />} type="search" aria-label="Find a repository" placeholder="Name, language or branch" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <label className="flex items-center gap-2 text-[12px] text-secondary">
          Sort by
          <select value={sort} onChange={(event) => choose("sort", event.target.value)} className="h-8 rounded-control border border-input bg-surface px-2 text-[13px] text-text">
            {(Object.keys(SORTS) as Sort[]).map((value) => <option key={value} value={value}>{SORTS[value]}</option>)}
          </select>
        </label>
      </div>
      {error ? <p role="alert" className="mb-3 text-[13px] text-danger">{error} <Button size="sm" onClick={() => void refresh()}>Try again</Button></p> : null}
      {!repos && !error ? <p role="status" className="text-[13px] text-secondary">Loading repositories…</p> : null}
      {visible.length ? (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
          {visible.map((repo) => <RepositoryRow key={repo.id} repo={repo} signedIn={Boolean(user)} onChange={() => void refresh()} />)}
        </ul>
      ) : repos ? (
        words.length ? <EmptyState title="Nothing matches your search" action={<Button onClick={() => setQuery("")}>Clear search</Button>} />
          : view === "saved" ? <EmptyState title="Nothing saved yet">Saving marks a project so you find it quickly here. Projects stay in the list without it.</EmptyState>
          : view === "failed" ? <EmptyState title="No failed imports" />
          : <EmptyState title="No repositories yet" action={<Link to="/" className={buttonClass("primary")}>Add a repository</Link>}>Import from GitHub, upload a ZIP, or explore the sample.</EmptyState>
      ) : null}
      <p className="mt-3 text-[12px] text-secondary">
        {user === null ? "Everyone who uses this Unfold without signing in sees these projects. " : ""}Deleting here only removes the analysis from Unfold, never a repository on GitHub.
      </p>
    </main>
  );
}
