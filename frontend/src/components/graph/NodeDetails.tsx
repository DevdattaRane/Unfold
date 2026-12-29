import { useEffect, useRef, useState } from "react";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/states";

export function NodeDetails({ repoId }: { repoId: string }) {
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  if (!selectedFileId) {
    return (
      <EmptyState title="Select a file to explore">Choose a node in the graph to view its imports, exports, and summary.</EmptyState>
    );
  }
  return <SelectedFileDetails key={`${repoId}:${selectedFileId}`} repoId={repoId} fileId={selectedFileId} />;
}

function SelectedFileDetails({ repoId, fileId }: { repoId: string; fileId: string }) {
  const selectedFile = useAppStore((s) => s.selectedFile);
  const setSelectedFile = useAppStore((s) => s.setSelectedFile);
  const setExplorerOpen = useAppStore((s) => s.setExplorerOpen);
  const [viewState, setViewState] = useState({
    summary: "",
    busy: false,
    error: "",
    loading: true,
  });
  const requestId = useRef(0);
  const summaryInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    api
      .file(repoId, fileId)
      .then((file) => {
        if (!active) return;
        setSelectedFile(file);
        setViewState({
          summary: file.summary || "",
          busy: false,
          error: "",
          loading: false,
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setViewState({
            summary: "",
            busy: false,
            error: err instanceof Error ? err.message : "Could not load file details.",
            loading: false,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [fileId, repoId, setSelectedFile]);

  const file = selectedFile?.id === fileId ? selectedFile : null;
  if (!file) {
    return (
      <div role={viewState.error ? "alert" : "status"} className={`grid min-h-48 place-items-center text-[13px] ${viewState.error ? "text-danger" : "text-secondary"}`}>
        {viewState.error || (viewState.loading ? "Loading file details…" : "File details are unavailable.")}
      </div>
    );
  }

  async function summarize() {
    if (summaryInFlight.current) return;
    const currentRequestId = ++requestId.current;
    summaryInFlight.current = true;
    setViewState((current) => ({ ...current, busy: true, error: "" }));
    try {
      const result = await api.summarizeFile(repoId, fileId, Boolean(viewState.summary));
      if (requestId.current === currentRequestId) {
        setViewState((current) => ({ ...current, summary: result.summary }));
      }
    } catch (err) {
      if (requestId.current === currentRequestId) {
        setViewState((current) => ({
          ...current,
          error: err instanceof Error ? err.message : "Summary generation failed. Please try again.",
        }));
      }
    } finally {
      if (requestId.current === currentRequestId) {
        summaryInFlight.current = false;
        setViewState((current) => ({ ...current, busy: false }));
      }
    }
  }

  return (
    <section data-guide-target="details-file" className="space-y-4">
      <header className="border-b border-border pb-3">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold text-text">{file.name}</div>
          <div className="truncate font-mono text-[11px] text-muted">{file.path}</div>
        </div>
      </header>
      <div className="space-y-4 text-[13px]">
        <div data-guide-target="details-stats" className="grid grid-cols-2 gap-2">
          <Meta label="Type" value={file.category} />
          <Meta label="Lines of code" value={String(file.lines_of_code)} />
          <Meta label="Internal imports" value={String(file.internal_dependencies.length)} hint="Imports resolved to files inside this repository" />
          <Meta label="External imports" value={String(file.external_dependencies.length)} hint="Imports resolved outside this repository" />
          <Meta label="Connection rank" value={String(file.rank)} hint="Higher rank means this file is more connected in the dependency graph" />
        </div>
        {file.is_entry ? (
          <Badge tone="info">Likely entry point</Badge>
        ) : null}
        <div data-guide-target="details-imports">
          <Section title="Internal imports" items={file.internal_dependencies} />
        </div>
        <Section title="Dependents" items={file.dependents} />
        <Section title="External imports" items={file.external_dependencies} />
        <div data-guide-target="details-exports">
          <Section title="Exports" items={file.exports} />
        </div>
        {file.parse_error ? <p role="alert" className="text-danger">{file.parse_error}</p> : null}
        <div data-guide-target="details-summary" className="rounded-card border border-border bg-surface p-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-text">AI summary</h3>
            <Button
              variant="accent"
              size="sm"
              onClick={summarize}
              disabled={viewState.busy}
              aria-busy={viewState.busy}
            >
              {viewState.busy ? "Generating…" : viewState.summary ? "Refresh" : "Generate with Gemma"}
            </Button>
          </div>
          <p aria-live="polite" className="whitespace-pre-wrap text-secondary">
            {viewState.summary || "Not generated yet."}
          </p>
          {viewState.error ? <p role="alert" className="mt-1 text-danger">{viewState.error}</p> : null}
        </div>
        {file.content ? (
          <div>
            <h3 className="mb-1 text-[12px] font-semibold text-text">Code preview</h3>
            <pre className="max-h-48 overflow-auto rounded-control border border-border bg-surface-raised p-3 font-mono text-[11px] leading-5 text-secondary">
              {file.content.slice(0, 1200)}
            </pre>
          </div>
        ) : null}
      </div>
      <Button data-guide-target="details-code-viewer" className="w-full" onClick={() => setExplorerOpen(true)}>
        Open in code viewer
      </Button>
    </section>
  );
}

function Meta({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-control bg-surface-raised px-2.5 py-2" title={hint}>
      <div className="text-[11px] text-secondary">{label}</div>
      <div className="text-text">{value}</div>
    </div>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="mb-1 text-[12px] font-semibold text-text">{title}</h3>
      {items.length === 0 ? (
        <p className="text-secondary">None observed.</p>
      ) : (
        <ul className="space-y-1 font-mono text-[11px] text-secondary">
          {items.slice(0, 12).map((item) => (
            <li key={item} className="truncate">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
