import { FileArchive, FlaskConical, GitBranch } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { GitHubLibrary } from "../components/GitHubLibrary";
import { ImportProgress } from "../components/library/ImportProgress";
import { RepositoryRow } from "../components/library/RepositoryRow";
import { useRepositories } from "../components/library/useRepositories";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { Input } from "../components/ui/Input";
import { api, type Account } from "../services/api";
import { ago, canOpen, findImported, fullName, revisionOf, sourceOf } from "../services/repository";
import type { Repository } from "../types";
import { usePanelStore } from "../workspace/usePanelStore";

export function UploadPage({ user }: { user: Account | null }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const importing = params.get("import");
  const { repos, error: listError, refresh } = useRepositories();
  const opened = usePanelStore((state) => state.opened);
  const fileInput = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [ref, setRef] = useState("");
  const [starting, setStarting] = useState(false);
  const [upload, setUpload] = useState<{ name: string; percent: number } | null>(null);
  const [error, setError] = useState("");
  const [existing, setExisting] = useState<Repository | null>(null);
  const [drag, setDrag] = useState(false);
  const [limits, setLimits] = useState<{ mb: number; files: number } | null>(null);
  const busy = starting || upload !== null;
  const signedIn = user !== null;

  useEffect(() => {
    let active = true;
    // Without the limits the page still works. The backend checks them again.
    api.health().then((health) => { if (active) setLimits({ mb: health.max_upload_mb, files: health.max_files }); }, () => undefined);
    return () => { active = false; };
  }, []);

  // The import is in the address, so it is still shown after a refresh.
  const follow = (id: string) => setParams({ import: id });

  async function start(action: () => Promise<Repository>, fallback: string) {
    setError("");
    setExisting(null);
    setStarting(true);
    try {
      follow((await action()).id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : fallback);
    } finally {
      setStarting(false);
      setUpload(null);
    }
  }

  const importGithub = (url: string, branch = "") => start(() => api.importGithub(url, signedIn, branch), "Could not import this GitHub repository.");

  function submit(event: FormEvent) {
    event.preventDefault();
    const known = findImported(repos ?? [], link, ref);
    if (known) {
      setError("");
      setExisting(known);
    } else void importGithub(link, ref);
  }

  function chooseFile(file: File | undefined) {
    if (!file || busy) return;
    if (!file.name.toLowerCase().endsWith(".zip")) return setError("Only ZIP files can be uploaded.");
    if (limits && file.size > limits.mb * 1024 * 1024) return setError(`This file is larger than the limit of ${limits.mb} MB.`);
    setUpload({ name: file.name, percent: 0 });
    void start(() => api.upload(file, (percent) => setUpload({ name: file.name, percent }), signedIn), "The upload failed.");
  }

  function openSample() {
    const sample = repos?.find((repo) => sourceOf(repo) === "sample" && canOpen(repo));
    if (sample) void navigate(`/r/${sample.id}/graph`);
    else void start(() => api.loadSample(signedIn), "Could not open the sample.");
  }

  const lastUsed = (repo: Repository) => opened[repo.id] ?? Date.parse(repo.created_at);
  const recent = [...(repos ?? [])].sort((a, b) => lastUsed(b) - lastUsed(a)).slice(0, 5);

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">Understand your next codebase.</h1>
        <p className="mt-2 text-[15px] text-secondary">Explore architecture, trace dependencies and discover how a repository works.</p>
        <form onSubmit={submit} className="mt-6">
          <label htmlFor="github-link" className="mb-1.5 block text-[13px] font-medium">GitHub repository</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="github-link"
              icon={<GitBranch size={16} />}
              required
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                setExisting(null);
              }}
              placeholder="https://github.com/owner/repository"
              aria-describedby={error ? "import-error" : "import-hint"}
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              className="h-10 text-[14px]"
            />
            <Button type="submit" variant="primary" size="lg" disabled={busy}>{starting && !upload ? "Starting…" : "Analyze repository"}</Button>
          </div>
          <p id="import-hint" className="mt-1.5 text-[12px] text-secondary">A public repository. The short form owner/repository works too.</p>
          <details className="mt-2 text-[13px]">
            <summary className="w-fit cursor-pointer rounded-control text-secondary hover:text-text">Choose a branch, tag or commit</summary>
            <Input
              value={ref}
              onChange={(event) => {
                setRef(event.target.value);
                setExisting(null);
              }}
              placeholder="Empty means the default branch"
              aria-label="Branch, tag or commit"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              className="mt-2 sm:max-w-80"
            />
          </details>
        </form>
        {error ? <p id="import-error" role="alert" className="mt-3 text-[13px] text-danger">{error}</p> : null}
        {existing ? (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface px-3 py-2 text-[13px]">
            <p className="min-w-0 flex-1 basis-60">
              <span className="font-medium">{fullName(existing)}</span> is already here: {revisionOf(existing)}, added {ago(existing.created_at)}.
            </p>
            <Link to={`/r/${existing.id}/graph`} className={buttonClass("primary", "sm")}>Open it</Link>
            <Button size="sm" disabled={busy} onClick={() => void importGithub(link, ref)}>Import the latest version</Button>
          </div>
        ) : null}
      </div>

      {importing ? <ImportProgress key={importing} id={importing} signedIn={signedIn} onRetry={follow} onClose={() => {
        setParams({});
        void refresh();
      }} /> : null}

      <section
        aria-label="Other ways to start"
        onDragOver={(event) => {
          event.preventDefault();
          setDrag(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrag(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          chooseFile(event.dataTransfer.files[0]);
        }}
        className={`divide-y divide-border rounded-card border text-[13px] ${drag ? "border-dashed border-accent bg-accent-soft" : "border-border"}`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <FileArchive size={16} className="shrink-0 text-muted" />
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="font-medium">Upload a ZIP</h2>
            {upload ? (
              <div role="status" className="text-[12px] text-secondary">
                <p className="truncate">{upload.percent < 100 ? `Uploading ${upload.name}: ${upload.percent}%` : `Checking ${upload.name}…`}</p>
                <progress value={upload.percent} max={100} aria-label="Upload" className="mt-1.5 block h-1 w-full appearance-none overflow-hidden rounded-pill bg-surface-active [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-surface-active [&::-webkit-progress-value]:bg-accent" />
              </div>
            ) : <p className="text-secondary">{drag ? "Drop the ZIP file to upload it." : `Drop one here, or choose it.${limits ? ` Up to ${limits.mb} MB and ${limits.files.toLocaleString("en")} files.` : ""}`}</p>}
          </div>
          {upload ? null : <Button disabled={busy} onClick={() => fileInput.current?.click()}>Choose ZIP</Button>}
          <input
            ref={fileInput}
            type="file"
            accept=".zip"
            hidden
            onChange={(event) => {
              chooseFile(event.target.files?.[0]);
              // So the same file can be chosen again after an error.
              event.target.value = "";
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <FlaskConical size={16} className="shrink-0 text-muted" />
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="font-medium">Try the sample</h2>
            <p className="text-secondary">HelixBoard, a small task app with a Python backend and a React frontend. No sign in needed.</p>
          </div>
          <Button onClick={openSample} disabled={busy}>Explore sample</Button>
        </div>
      </section>
      <p className="-mt-4 text-[12px] leading-5 text-secondary">
        Imports are analyzed in Python, JavaScript and TypeScript, functions and classes in Python. Other text files are listed and can be read. Unfold reads the code and never runs it.
      </p>

      {user?.provider === "github" ? <GitHubLibrary select={(url) => void importGithub(url)} busy={busy} /> : null}

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Recent repositories</h2>
          <Link to="/repositories" className={buttonClass("accent", "sm")}>Show all</Link>
        </div>
        {listError ? <p role="alert" className="text-[13px] text-danger">{listError}</p> : null}
        {recent.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
            {recent.map((repo) => <RepositoryRow key={repo.id} repo={repo} signedIn={signedIn} onChange={() => void refresh()} />)}
          </ul>
        ) : listError ? null : <p className="text-[13px] text-secondary">{repos ? "Nothing here yet. Your projects appear here after the first import." : "Loading…"}</p>}
        {user ? null : (
          <p className="mt-3 text-[12px] text-secondary">
            You are a guest. Only this browser can open the projects you add. <Link to="/login" className="text-accent hover:underline">Sign in</Link> to open them anywhere and to use your private GitHub repositories.
          </p>
        )}
      </section>
    </main>
  );
}
