import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../services/api";
import { canOpen, fullName, githubUrl, revisionOf, sourceOf } from "../../services/repository";
import type { Repository } from "../../types";
import { Button } from "../ui/Button";

/** Only the steps that the backend reports. */
const STEPS = [
  { stage: "fetching", label: "Downloading from GitHub" },
  { stage: "extracting", label: "Unpacking files" },
  { stage: "scanning", label: "Listing files" },
  { stage: "detecting_imports", label: "Reading imports and building the graph" },
];

/** Follows one import and opens its graph as soon as that is ready. */
export function ImportProgress({ id, signedIn, onRetry, onClose }: {
  id: string;
  signedIn: boolean;
  onRetry: (id: string) => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [repo, setRepo] = useState<Repository | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      let wait = 700;
      try {
        const next = await api.getRepo(id);
        if (!active) return;
        setRepo(next);
        setError("");
        setNow(Date.now());
        if (canOpen(next)) return navigate(`/r/${id}/graph`);
        if (next.status === "failed") return;
      } catch (reason) {
        if (!active) return;
        setError(`${reason instanceof Error ? reason.message : "Could not read the progress."} Trying again…`);
        wait = 3000;
      }
      timer = setTimeout(() => void poll(), wait);
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, navigate]);

  async function stop() {
    setBusy(true);
    try {
      // The backend stops working on a project once it is gone.
      await api.deleteRepo(id);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not stop the import.");
      setBusy(false);
    }
  }

  async function retry() {
    if (!repo) return;
    setBusy(true);
    setError("");
    try {
      const next = await api.importGithub(repo.source_url ?? githubUrl(repo) ?? "", signedIn, repo.ref ?? "");
      // Only the failed entry goes away. If that is not allowed, it stays in the library.
      await api.deleteRepo(id).catch(() => undefined);
      onRetry(next.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start the import again.");
      setBusy(false);
    }
  }

  const failed = repo?.status === "failed";
  const steps = repo && sourceOf(repo) === "github" ? STEPS : STEPS.slice(2);
  const current = steps.findIndex((step) => step.stage === repo?.stage);
  const seconds = repo ? Math.max(0, Math.round((now - Date.parse(repo.created_at)) / 1000)) : 0;
  return (
    <section aria-label="Import" className="rounded-card border border-border bg-surface p-4 text-[13px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="min-w-0 break-all text-[14px] font-semibold">
          {failed ? "Could not import " : "Importing "}{repo ? fullName(repo) : "…"}
          {repo?.commit || repo?.ref ? <span className="ml-2 font-normal text-secondary">{revisionOf(repo)}</span> : null}
        </h2>
        {repo && !failed ? <span className="tabular-nums text-secondary">{seconds} s</span> : null}
      </div>
      {failed ? (
        <p role="alert" className="mt-2 flex gap-2 text-danger"><CircleAlert size={14} className="mt-0.5 shrink-0" /> {repo.error}</p>
      ) : (
        <>
          <ol className="mt-3 space-y-1.5">
            {steps.map((step, index) => (
              <li key={step.stage} aria-current={index === current ? "step" : undefined} className={`flex items-center gap-2 ${index <= current ? "" : "text-muted"}`}>
                <span className="inline-flex size-4 items-center justify-center">
                  {index < current ? <Check size={14} className="text-success" /> : index === current ? <LoaderCircle size={14} className="text-accent motion-safe:animate-spin" /> : <span className="size-1.5 rounded-pill bg-border" />}
                </span>
                {step.label}{index < current ? <span className="sr-only">, done</span> : null}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[12px] text-secondary">The graph opens by itself. You can leave this page; the import goes on and stays in Repositories.</p>
        </>
      )}
      {error ? <p role="alert" className="mt-2 text-danger">{error}</p> : null}
      {repo ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {failed && sourceOf(repo) === "github" ? <Button variant="primary" disabled={busy} onClick={retry}>Try again</Button> : null}
          {failed ? <Button onClick={onClose}>Close</Button> : <Button disabled={busy} onClick={stop}>{busy ? "Stopping…" : "Cancel import"}</Button>}
        </div>
      ) : null}
    </section>
  );
}
