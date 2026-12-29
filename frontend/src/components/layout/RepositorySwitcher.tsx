import { Check, ChevronsUpDown } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../services/api";
import type { Repository } from "../../types";

const item = "flex items-center justify-between gap-3 rounded-control px-2 py-1.5 text-[13px] text-text hover:bg-surface-hover";

export function RepositorySwitcher({ repoId, current }: { repoId: string; current: Repository | null }) {
  const menu = useRef<HTMLDivElement>(null);
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [error, setError] = useState("");
  const view = useLocation().pathname.split("/")[3] || "graph";
  const close = () => menu.current?.hidePopover();

  return (
    <>
      <button
        type="button"
        popoverTarget="repository-switcher"
        aria-label={`Switch repository. Open now: ${current?.name ?? "loading"}`}
        className="flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-control px-2 text-[13px] text-text hover:bg-surface-hover"
      >
        {current?.owner && current.owner !== "local" ? <span className="hidden truncate text-secondary md:inline">{current.owner} /</span> : null}
        <span className="truncate font-medium">{current?.name ?? "Repository"}</span>
        <ChevronsUpDown size={14} className="shrink-0 text-muted" />
      </button>
      <div
        ref={menu}
        id="repository-switcher"
        popover="auto"
        onToggle={(event) => {
          if (event.newState !== "open") return;
          api.listRepos()
            .then((items) => {
              setRepos(items);
              setError("");
            })
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load repositories."));
        }}
        className="fixed left-3 top-12 m-0 w-80 max-w-[calc(100vw-24px)] rounded-card border border-border bg-surface p-1.5 shadow-floating"
      >
        <nav aria-label="Repositories">
          {error ? <p role="alert" className="px-2 py-1.5 text-[12px] text-danger">{error}</p> : null}
          {!repos && !error ? <p role="status" className="px-2 py-1.5 text-[12px] text-secondary">Loading repositories…</p> : null}
          <ul className="max-h-72 overflow-auto">
            {repos?.map((repo) => (
              <li key={repo.id}>
                <Link to={`/r/${repo.id}/${view}`} onClick={close} aria-current={repo.id === repoId ? "true" : undefined} className={item}>
                  <span className="min-w-0">
                    <span className="block truncate">{repo.name}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {repo.status === "ready" ? `${repo.language || "Unknown language"} · ${repo.file_count} files` : repo.status === "failed" ? "Analysis failed" : "Analyzing…"}
                    </span>
                  </span>
                  {repo.id === repoId ? <Check size={14} className="shrink-0 text-accent" /> : null}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-border pt-1">
            <Link to="/repositories" onClick={close} className={item}>All repositories</Link>
            <Link to="/" onClick={close} className={item}>Add a repository</Link>
            <Link to="/search" onClick={close} className={item}>Search GitHub</Link>
            <Link to="/settings" onClick={close} className={item}>Settings</Link>
          </div>
        </nav>
      </div>
    </>
  );
}
