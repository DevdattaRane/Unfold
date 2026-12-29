import { GitBranch, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { GitHubLibrary } from "../components/GitHubLibrary";
import { Link, useNavigate } from "react-router-dom";
import { api, type Account } from "../services/api";
import type { Repository } from "../types";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { Input } from "../components/ui/Input";

const STAGES = [
  { stage: "fetching", label: "Fetching GitHub repository" },
  { stage: "extracting", label: "Extracting repository files" },
  { stage: "scanning", label: "Scanning directory structure" },
  { stage: "detecting_imports", label: "Detecting imports and dependencies" },
  { stage: "identifying_entry_points", label: "Identifying entry points" },
  { stage: "building_graph", label: "Building architecture graph" },
];

export function UploadPage({ user }: { user?: Account }) {
  const navigate = useNavigate();
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [githubUrl, setGithubUrl] = useState("");
  const [importingGithub, setImportingGithub] = useState(false);
  const [maxUploadMb, setMaxUploadMb] = useState<number | null>(null);
  const [active, setActive] = useState<Repository | null>(null);
  const [recent, setRecent] = useState<Repository[]>([]);
  const [recentError, setRecentError] = useState("");

  useEffect(() => {
    api.listRepos()
      .then(setRecent)
      .catch((reason: unknown) => setRecentError(reason instanceof Error ? reason.message : "Could not load recent repositories."));
  }, []);

  useEffect(() => {
    let active = true;
    api.health()
      .then(({ max_upload_mb }) => {
        if (active) setMaxUploadMb(max_upload_mb);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not read the backend upload limit.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!active || active.status === "ready" || active.status === "failed") return;
    let running = true;
    const timer = setInterval(async () => {
      try {
        const repo = await api.getRepo(active.id);
        if (!running) return;
        setActive(repo);
        if (repo.status === "ready" || repo.stage === "preparing_sources") {
          clearInterval(timer);
          navigate(`/r/${repo.id}/graph`);
        }
        if (repo.status === "failed") clearInterval(timer);
      } catch (reason) {
        if (!running) return;
        clearInterval(timer);
        setError(reason instanceof Error ? reason.message : "Could not retrieve analysis status.");
      }
    }, 700);
    return () => {
      running = false;
      clearInterval(timer);
    };
  }, [active, navigate]);

  async function handleFile(file: File) {
    setError("");
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setError("Only ZIP archives are accepted.");
      return;
    }
    if (maxUploadMb !== null && file.size > maxUploadMb * 1024 * 1024) {
      setError(`File exceeds the ${maxUploadMb} MB upload limit.`);
      return;
    }
    try {
      const repo = await api.upload(file, setProgress, !!user);
      setActive(repo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setProgress(null);
    }
  }

  async function sample() {
    setError("");
    try {
      const repo = await api.loadSample(!!user);
      setActive(repo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load the sample repository.");
    }
  }

  async function importGithub(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await selectRepository(githubUrl);
  }

  async function selectRepository(url: string) {
    setError("");
    setImportingGithub(true);
    try {
      const repo = await api.importGithub(url, !!user);
      setActive(repo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not import this GitHub repository.");
    } finally {
      setImportingGithub(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-center gap-3">
          <img src="/unfold-logo.png" width="32" height="32" alt="" className="shrink-0" />
          <div>
            <h1 className="text-2xl font-semibold text-text">Unfold</h1>
            <p className="text-sm text-secondary">Understand Any Codebase.</p>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="min-w-0 truncate text-lg font-medium">{user ? user.name + "’s workspace" : "Shared guest workspace"}</h2>
          <div className="flex items-center gap-3">
            {user ? <Button variant="accent" onClick={async () => {
              try { await api.logout(); window.location.assign("/login"); }
              catch { setError("Could not sign out. Please try again."); }
            }}>Sign out</Button> : <Link className={buttonClass("accent")} to="/login">Sign in</Link>}
          </div>
        </div>
        {importingGithub && <p role="status" className="mb-3 text-sm text-secondary">Starting GitHub import…</p>}
        {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
        {user?.provider === "github" && <GitHubLibrary select={selectRepository} busy={importingGithub || (!!active && active.status !== "failed" && active.status !== "ready")} />}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
          }}
          className={`rounded-card border border-dashed p-8 text-center transition-colors hover:border-accent/50 sm:p-10 ${
            drag ? "border-accent bg-accent-soft" : "border-border bg-surface"
          }`}
        >
          <Upload className="mx-auto mb-3 text-accent" />
          <p className="text-[15px] font-medium text-text">Drop a repository ZIP here</p>
          <p className="mt-1 text-[13px] text-secondary">
            ZIP archives of source repositories. Python, JavaScript, and TypeScript are analyzed for imports.
          </p>
          <label className={`${buttonClass("primary", "lg")} relative mt-5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}>
            Select ZIP
            <input
              type="file"
              accept=".zip"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
          </label>
          <Button variant="accent" size="lg" onClick={sample} className="ml-2">
            Load HelixBoard sample
          </Button>
          <div className="my-6 flex items-center gap-3 text-[12px] text-muted">
            <span className="h-px flex-1 bg-border" />
            or import from GitHub
            <span className="h-px flex-1 bg-border" />
          </div>
          <form onSubmit={importGithub} className="mx-auto flex max-w-xl flex-col gap-2 sm:flex-row">
            <Input
              icon={<GitBranch size={15} />}
              type="url"
              required
              value={githubUrl}
              onChange={(event) => setGithubUrl(event.target.value)}
              placeholder="https://github.com/owner/repository"
              aria-label="GitHub repository URL"
            />
            <Button type="submit" disabled={importingGithub}>
              {importingGithub ? "Fetching…" : "Analyze Repository"}
            </Button>
          </form>
          <p className="mt-2 text-[12px] text-muted">
            {user?.provider === "github" ? "Public and authorized private repositories" : "Public GitHub repositories"} · {maxUploadMb === null ? "upload limit set by backend" : `max ${maxUploadMb} MB archive`}
          </p>
          {progress !== null ? <p className="mt-3 text-xs text-secondary">Uploading {progress}%</p> : null}
        </div>

        {active ? (
          <div className="mt-6 rounded-card border border-border bg-surface p-4">
            <h2 className="text-[13px] font-semibold text-text">Processing {active.name}</h2>
            <ul className="mt-3 space-y-2">
              {STAGES.map(({ stage, label }, index) => {
                const stageIndex = STAGES.findIndex((item) => item.stage === active.stage);
                const done = active.status === "ready" || stageIndex > index;
                const isCurrent = active.stage === stage;
                return (
                  <li key={label} className="flex items-center gap-2 text-[13px]">
                    <span
                      className={`h-1.5 w-1.5 rounded-pill ${
                      done || isCurrent ? "bg-success" : "bg-border"
                      }`}
                    />
                  <span className={done || isCurrent ? "text-text" : "text-muted"}>{label}</span>
                  </li>
                );
              })}
            </ul>
            {active.error ? <p className="mt-2 text-sm text-danger">{active.error}</p> : null}
          </div>
        ) : null}

        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-text">Recent repositories</h2>
            <div className="flex gap-1"><Button variant="accent" onClick={() => navigate("/repositories?view=saved")}>Saved projects</Button>
            <Button variant="accent" onClick={() => navigate("/repositories")}>
              View all
            </Button></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {recent.length === 0 ? (
              <div className="col-span-full rounded-card border border-border bg-surface px-4 py-5 text-sm text-secondary">
                {recentError || "No repositories yet. Upload a ZIP archive or load the sample to get started."}
              </div>
            ) : (
              recent.map((repo) => (
                <button
                  key={repo.id}
                  onClick={() => navigate((repo.status === "ready" || repo.stage === "preparing_sources") ? `/r/${repo.id}/graph` : "/")}
                  className="rounded-card border border-border bg-surface p-4 text-left transition-colors hover:border-accent/40"
                >
                  <div className="text-sm font-medium text-text">{repo.name}</div>
                  <div className="mt-1 text-[12px] text-muted">
                    {repo.language || "Unknown"} · {repo.file_count} files · {repo.status}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
