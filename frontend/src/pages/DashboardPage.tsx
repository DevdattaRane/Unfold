import { useEffect, useState } from "react";
import { ArrowRight, Boxes, FileCode2, GitBranch, Languages } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";
import type { AnalysisOverview, FileRecord } from "../types";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/states";

export function DashboardPage() {
  const { repoId = "" } = useParams();
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<AnalysisOverview | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.analysis(repoId), api.files(repoId)])
      .then(([overview, result]) => {
        if (!active) return;
        setAnalysis(overview);
        setFiles(result.files);
        setSummary(overview.repo_summary || "");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repository analysis.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repoId]);

  async function generateSummary() {
    const previous = summary;
    setBusy(true);
    setError("");
    try {
      await api.summarizeRepo(repoId, Boolean(previous), setSummary);
    } catch (reason) {
      setSummary(previous);
      setError(reason instanceof Error ? reason.message : "Could not generate repository summary.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="grid h-full place-items-center bg-bg p-6"><LoadingSkeleton label="Loading repository analysis" /></div>;
  if (!analysis) return <ErrorState message={error || "No analysis is available."} action={<Button onClick={() => window.location.reload()}>Try again</Button>} />;

  const mostConnected = [...files].sort((a, b) => b.rank - a.rank).slice(0, 5);
  const largest = [...files].sort((a, b) => b.lines_of_code - a.lines_of_code).slice(0, 5);
  const moduleCount = Object.keys(analysis.categories).length;
  const cards = [
    { label: "Repository files", value: analysis.file_count, icon: <FileCode2 size={15} /> },
    { label: "Analyzed files", value: files.filter((file) => file.analyzed).length, icon: <Boxes size={15} /> },
    { label: "Internal dependencies", value: analysis.stats.edgeCount, icon: <GitBranch size={15} /> },
    { label: "Languages", value: Object.keys(analysis.languages).length, icon: <Languages size={15} /> },
  ];

  return (
    <div className="h-full overflow-auto bg-bg px-5 py-5">
      <div className="@container mx-auto max-w-6xl space-y-5">
        <div data-guide-target="dashboard-intro" className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-text">Architecture at a glance</h1>
            <p className="mt-1 text-[13px] text-secondary">
              Static analysis identifies files and imports; runtime behavior is not inferred.
            </p>
          </div>
          <Button variant="primary" onClick={() => navigate(`/r/${repoId}/graph`)}>
            Explore graph <ArrowRight size={14} />
          </Button>
        </div>

        <div className="grid gap-4 @3xl:grid-cols-2">
          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="mb-3 text-[13px] font-semibold text-text">Detected technologies</h2>
            <div className="flex flex-wrap gap-2">
              {analysis.frameworks.concat(analysis.libraries).slice(0, 18).length ? (
                analysis.frameworks.concat(analysis.libraries).slice(0, 18).map((technology) => (
                  <Badge key={technology}>{technology}</Badge>
                ))
              ) : <p className="text-[13px] text-secondary">No framework or library signals were detected.</p>}
            </div>
          </section>
          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="mb-3 text-[13px] font-semibold text-text">Likely application entry points</h2>
            {analysis.entry_points.length ? (
              <div className="space-y-2">
                {analysis.entry_points.map((entry) => (
                  <div key={entry.file_id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono text-accent">{entry.path}</span>
                    <span className="text-secondary">{entry.confidence} · {entry.reason}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-control bg-surface-raised px-3 py-2.5 text-[13px] text-secondary">
                No likely entry point was detected. Explore the file graph to identify the modules with the most connections.
              </div>
            )}
          </section>
        </div>

        <div data-guide-target="dashboard-stats" className="grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-center gap-2 text-[12px] text-secondary">{card.icon}{card.label}</div>
              <div className="mt-2 text-2xl font-semibold tabular-nums text-text">{card.value}</div>
            </div>
          ))}
        </div>

        <div data-guide-target="dashboard-insights" className="grid gap-4 @4xl:grid-cols-3">
          <section className="rounded-card border border-border bg-surface p-4 @4xl:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-text">Architecture summary</h2>
              {summary ? (
                <Button variant="accent" size="sm" onClick={generateSummary} disabled={busy}>
                  {busy ? "Generating…" : "Refresh with Gemma"}
                </Button>
              ) : null}
            </div>
            {summary ? (
              <p className="whitespace-pre-wrap text-[14px] leading-6 text-secondary">{summary}</p>
            ) : (
              <div className="rounded-control bg-surface-raised p-3">
                <p className="text-[13px] leading-5 text-secondary">
                  {analysis.frameworks.length
                    ? `Detected technologies include ${analysis.frameworks.join(", ")}. Generate a repository-specific overview with hosted Gemma.`
                    : "Generate a repository-specific architecture overview with hosted Gemma."}
                </p>
                <Button onClick={generateSummary} disabled={busy} className="mt-3">
                  {busy ? "Generating…" : "Generate with Gemma"}
                </Button>
              </div>
            )}
            {error ? <p role="alert" className="mt-2 text-[12px] text-danger">{error}</p> : null}
          </section>
          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="mb-3 text-[13px] font-semibold text-text">Languages</h2>
            {Object.entries(analysis.languages).length ? (
              <div>
                {(() => {
                  const languages = Object.entries(analysis.languages).sort((a, b) => b[1] - a[1]);
                  const total = languages.reduce((sum, [, count]) => sum + count, 0);
                  const colors = ["var(--accent)", "var(--file-page)", "var(--file-api)", "var(--file-config)", "var(--file-data)", "var(--file-other)"];
                  return (
                    <>
                      <div className="mb-4 flex h-2.5 overflow-hidden rounded-pill bg-surface-raised" aria-label="Language proportions">
                        {languages.map(([language, count], index) => (
                          <span key={language} style={{ width: `${total ? count / total * 100 : 0}%`, backgroundColor: colors[index % colors.length] }} title={`${language}: ${count} files`} />
                        ))}
                      </div>
                      <ul className="space-y-2">
                        {languages.map(([language, count], index) => (
                          <li key={language} className="flex items-center justify-between text-[12px]">
                            <span className="flex items-center gap-2 text-secondary">
                              <span className="h-2 w-2 rounded-pill" style={{ backgroundColor: colors[index % colors.length] }} />
                              {language}
                            </span>
                            <span className="text-secondary">{count} files · {total ? Math.round(count / total * 100) : 0}%</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  );
                })()}
              </div>
            ) : <p className="text-[13px] text-secondary">No supported source languages found.</p>}
            <p className="mt-4 border-t border-border pt-3 text-[12px] text-muted">
              {moduleCount} file categories · graph density {analysis.stats.density.toFixed(3)}
            </p>
          </section>
        </div>

        <div className="grid gap-4 @3xl:grid-cols-2">
          <FileList title="Most connected files" files={mostConnected} metric={(file) => `connectivity ${file.rank}`} />
          <FileList title="Largest source files" files={largest} metric={(file) => `${file.lines_of_code} LOC`} getValue={(file) => file.lines_of_code} />
        </div>
      </div>
    </div>
  );
}

function FileList({
  title,
  files,
  metric = (file) => `rank ${file.rank}`,
  getValue = (file) => file.rank,
}: {
  title: string;
  files: FileRecord[];
  metric?: (file: FileRecord) => string;
  getValue?: (file: FileRecord) => number;
}) {
  const maxValue = Math.max(1, ...files.map(getValue));
  return (
    <section className="rounded-card border border-border bg-surface p-4">
      <h2 className="mb-3 text-[13px] font-semibold text-text">{title}</h2>
      {files.length ? (
        <div className="space-y-2">
          {files.map((file) => (
            <div key={file.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[12px]">
              <span className="truncate font-mono text-secondary" title={file.path}>{file.path}</span>
              <span className="shrink-0 text-muted" title={title === "Most connected files" ? "Higher connectivity rank means this file is more connected in the dependency graph" : undefined}>{metric(file)}</span>
              <div className="col-span-2 h-1 overflow-hidden rounded-pill bg-surface-raised">
                <div className="h-full rounded-pill bg-accent" style={{ width: `${Math.min(100, getValue(file) / maxValue * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : <p className="text-[13px] text-secondary">No source files found.</p>}
    </section>
  );
}
