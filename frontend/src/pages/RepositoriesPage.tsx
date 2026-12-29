import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../services/api";
import type { Repository } from "../types";
import { Button } from "../components/ui/Button";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState } from "../components/ui/states";

export function RepositoriesPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const navigate = useNavigate();

  const [params, setParams] = useSearchParams();
  const savedOnly = params.get("view") === "saved";
  const visible = savedOnly ? repos.filter((repo) => repo.saved) : repos;

  const refresh = async () => {
    try {
      setRepos(await api.listRepos());
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load repositories.");
    }
  };

  useEffect(() => {
    let active = true;
    api.listRepos()
      .then((items) => {
        if (active) setRepos(items);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repositories.");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-bg px-6 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold text-text"><img src="/unfold-logo.png" width="32" height="32" alt="Unfold" className="shrink-0" />Repositories</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={() => navigate("/")}>Upload another</Button>
          </div>
        </div>
        <div className="mb-4">
          <SegmentedControl
            label="Repository list"
            options={[{ value: "all", label: "All repositories" }, { value: "saved", label: "Saved projects" }]}
            value={savedOnly ? "saved" : "all"}
            onChange={(view) => setParams(view === "saved" ? { view } : {})}
          />
        </div>
        {error ? <p role="alert" className="mb-3 text-[12px] text-danger">{error}</p> : null}
        <div className="space-y-2">
          {visible.map((repo) => (
            <div key={repo.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card border border-border bg-surface px-4 py-3">
              <div className="min-w-0 flex-1 basis-60">
                <div className="font-medium text-text">{repo.name}</div>
                <div className="text-[12px] text-muted">
                  {new Date(repo.created_at).toLocaleString()} · {repo.language || "—"} · {repo.file_count} files ·{" "}
                  {repo.status}
                </div>
                {repo.status === "failed" && repo.error ? <p className="mt-1 text-[12px] text-danger">{repo.error}</p> : null}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="sm"
                  onClick={() => (repo.status === "ready" || repo.stage === "preparing_sources") && navigate(`/r/${repo.id}/graph`)}
                >
                  Open
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === repo.id}
                  onClick={async () => {
                    setBusyId(repo.id);
                    try {
                      await api.reanalyze(repo.id);
                      await refresh();
                    } catch (reason) {
                      setError(reason instanceof Error ? reason.message : "Could not reanalyze repository.");
                    } finally {
                      setBusyId("");
                    }
                  }}
                >
                  {busyId === repo.id ? "Working…" : "Reanalyze"}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busyId === repo.id}
                  onClick={async () => {
                    if (!window.confirm(`Delete ${repo.name}? This cannot be undone.`)) return;
                    setBusyId(repo.id);
                    try {
                      await api.deleteRepo(repo.id);
                      await refresh();
                    } catch (reason) {
                      setError(reason instanceof Error ? reason.message : "Could not delete repository.");
                    } finally {
                      setBusyId("");
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
          {!visible.length && !error ? (
            <EmptyState
              title={savedOnly ? "No saved projects" : "No repositories yet"}
              action={savedOnly ? null : <Button variant="primary" onClick={() => navigate("/")}>Add a repository</Button>}
            >
              {savedOnly ? "Open an analyzed repository and choose Save project to find it here." : "Upload a ZIP archive, import from GitHub, or load the HelixBoard sample."}
            </EmptyState>
          ) : null}
        </div>
      </div>
    </div>
  );
}
