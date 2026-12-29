import { ArrowLeft, ArrowRight, Check, Circle } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FileRow } from "../components/graph/FileRow";
import { useFileActions } from "../components/graph/useFileActions";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { Button } from "../components/ui/Button";
import { EmptyState, ErrorState } from "../components/ui/states";
import { api } from "../services/api";
import type { ExplorationStep } from "../types";

export function ExplorePage() {
  const { repoId = "" } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [steps, setSteps] = useState<ExplorationStep[] | null>(null);
  const [error, setError] = useState("");
  const actions = useFileActions();

  useEffect(() => {
    let active = true;
    api.exploration(repoId).then(
      (result) => { if (active) setSteps(result.sections); },
      (reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load the steps."); },
    );
    return () => { active = false; };
  }, [repoId]);

  if (!steps) return error
    ? <ErrorState message={error} action={<Button onClick={() => window.location.reload()}>Try again</Button>} />
    : <div className="grid h-full place-items-center bg-bg p-6"><LoadingSkeleton label="Preparing the steps" /></div>;
  if (!steps.length) return (
    <EmptyState title="Nothing to explore step by step" action={<Button onClick={() => navigate(`/r/${repoId}/graph`)}>Open the graph</Button>}>
      The analysis found no entry points, imports or descriptions in this project.
    </EmptyState>
  );

  const asked = steps.findIndex((step) => step.id === params.get("step"));
  const index = asked >= 0 ? asked : Math.max(0, steps.findIndex((step) => !step.completed));
  const step = steps[index];
  const done = steps.filter((item) => item.completed).length;
  const go = (next: number) => setParams((current) => {
    current.set("step", steps[next].id);
    return current;
  });

  async function save(work: () => Promise<unknown>, change: (item: ExplorationStep) => ExplorationStep) {
    setError("");
    try {
      await work();
      setSteps((current) => current?.map(change) ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your progress.");
    }
  }

  function start() {
    const { kind, file, from, to, line } = step.action;
    if (kind === "folders") void navigate(`/r/${repoId}/graph?view=overview`);
    else if (kind === "trace" && from && to) actions.inGraph({ fileId: from, section: "trace", from, to, anyDirection: false });
    else if (!file) return;
    else if (kind === "source") actions.openSource(file, line ?? undefined);
    else if (kind === "focus") actions.focus(file);
    // On a phone the list would be hidden behind the graph.
    else if (window.innerWidth < 768) actions.showImpact(file);
    else actions.inGraph({ fileId: file, section: "impact" });
  }

  return (
    <div className="relative h-full overflow-auto bg-bg px-5 py-6">
      <div className="@container mx-auto max-w-5xl text-[13px]">
        <header data-guide-target="explore-intro" className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-text">Guided exploration</h1>
            <p className="mt-0.5 text-secondary">A way through this project in {steps.length} steps, made from its files and imports. Skip what you like.</p>
          </div>
          <div className="flex items-center gap-2 text-[12px] text-secondary">
            <span role="status">{done} of {steps.length} done</span>
            {done ? <Button size="sm" variant="ghost" onClick={() => { if (window.confirm("Start over? All steps become open again.")) void save(() => api.resetExploration(repoId), (item) => ({ ...item, completed: false })); }}>Start over</Button> : null}
          </div>
        </header>
        <div className="grid items-start gap-4 @3xl:grid-cols-[240px_1fr]">
          <nav aria-label="Steps" data-guide-target="explore-steps">
            <ol className="flex flex-wrap gap-1 @3xl:flex-col">
              {steps.map((item, position) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={position === index ? "step" : undefined}
                    title={item.title}
                    onClick={() => go(position)}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-left ${position === index ? "bg-surface-active font-medium text-text" : "text-secondary hover:bg-surface-hover hover:text-text"}`}
                  >
                    {item.completed ? <Check size={14} className="shrink-0 text-success" /> : <span className="w-3.5 shrink-0 text-center text-[12px] tabular-nums">{position + 1}</span>}
                    <span className="@max-3xl:sr-only">{item.title}</span>
                    {item.completed ? <span className="sr-only">, done</span> : null}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <section aria-labelledby="step-title" className="min-w-0 rounded-card border border-border bg-surface p-4">
            <p className="text-[12px] text-secondary">Step {index + 1} of {steps.length}</p>
            <h2 id="step-title" className="mt-0.5 text-[16px] font-semibold text-text">{step.title}</h2>
            <p className="mt-1 text-[14px] text-text">{step.goal}</p>
            <p className="mt-1 text-secondary">{step.explanation}</p>
            {step.action.label ? <Button variant="primary" className="mt-3" onClick={start}>{step.action.label}</Button> : null}
            {step.files.length ? (
              <ul aria-label="Files" className="mt-3 divide-y divide-border border-t border-border">
                {step.files.map((file) => <FileRow key={`${file.id}:${file.line ?? ""}`} {...file} />)}
              </ul>
            ) : null}
            {step.relations.length ? (
              <ol aria-label="Connections" className="mt-3 divide-y divide-border border-t border-border">
                {step.relations.map(({ from, to, note }) => (
                  <li key={`${from.id}>${to.id}`} className="py-1.5">
                    <span className="flex flex-wrap items-center gap-x-1.5 font-mono text-[12px]">
                      <button type="button" title={`Open ${from.path}`} onClick={() => actions.openSource(from.id)} className="cursor-pointer break-all text-left text-accent hover:underline">{from.path}</button>
                      <ArrowRight size={12} className="shrink-0 text-muted" aria-label="imports" />
                      <button type="button" title={`Open ${to.path}`} onClick={() => actions.openSource(to.id)} className="cursor-pointer break-all text-left text-accent hover:underline">{to.path}</button>
                    </span>
                    <span className="text-[12px] text-secondary">{note}</span>
                  </li>
                ))}
              </ol>
            ) : null}
            {error ? <p role="alert" className="mt-3 text-danger">{error}</p> : null}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Button disabled={!index} onClick={() => go(index - 1)}><ArrowLeft size={13} /> Back</Button>
              <Button aria-pressed={Boolean(step.completed)} onClick={() => void save(() => api.toggleExploration(repoId, step.id), (item) => (item.id === step.id ? { ...item, completed: !item.completed } : item))}>
                {step.completed ? <Check size={13} className="text-success" /> : <Circle size={13} />} {step.completed ? "Done" : "Mark as done"}
              </Button>
              <Button className="ml-auto" disabled={index === steps.length - 1} onClick={() => go(index + 1)}>Next <ArrowRight size={13} /></Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
