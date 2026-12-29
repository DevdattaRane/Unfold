import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowLeft, Braces, FolderTree, Network, X } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
const FolderMap = lazy(() => import("../components/graph/FolderMap").then(module => ({ default: module.FolderMap })));
const ArchitectureGraph = lazy(() => import("../components/graph/ArchitectureGraph").then(module => ({ default: module.ArchitectureGraph })));
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { api } from "../services/api";
import { cached, projectKeyFor } from "../services/projectCache";
import { useAppStore } from "../store/useAppStore";
import type { GraphPayload } from "../types";
import { usePanelStore } from "../workspace/usePanelStore";
import { useWorkspace } from "../workspace/useWorkspace";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { IconButton } from "../components/ui/IconButton";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState, ErrorState } from "../components/ui/states";

/** With more files than this, the names in the full graph are too small to read, so the folders come first. On a phone that is always so. */
const readable = () => (window.innerWidth < 768 ? 0 : 60);

export function GraphPage() {
  const { repoId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const { mode: chosenMode, fileId, show } = useWorkspace();
  const startView = usePanelStore(state => state.startView);
  const hintSeen = usePanelStore(state => state.hintSeen);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const version = useAppStore((state) => state.repo?.graph_version);
  const loaded = useAppStore(state => state.repo?.id === repoId);
  const analyzed = useAppStore(state => state.repo?.analyzed_files ?? 0);
  const remembered = usePanelStore(state => state.graphViews[repoId]);
  const setPanels = usePanelStore(state => state.set);
  const mode = chosenMode ?? remembered ?? (startView !== "auto" ? startView : analyzed > readable() ? "overview" : "files");
  const large = analyzed > 500;
  // Whoever opened a file has found out how it works.
  useEffect(() => {
    if (fileId && !hintSeen) setPanels({ hintSeen: true });
  }, [fileId, hintSeen, setPanels]);
  // A shared link has to open the same view for someone who last used another one.
  useEffect(() => {
    if (loaded && !chosenMode) show({ mode }, true);
  }, [chosenMode, loaded, mode, show]);
  const projectKey = projectKeyFor(repoId, version);
  // The folder map is made from the connections of the files.
  const source = mode === "symbols" ? "symbols" : "files";
  const requestKey = `${projectKey}:${source}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    cached(projectKey, source, () => api.graph(repoId, source))
      .then((result) => {
        if (active) {
          setGraph(result);
          setError("");
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load architecture graph.");
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [repoId, projectKey, source, requestKey]);

  return (
    <section className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border bg-surface px-3 py-1">
        <div className="flex min-w-0 flex-1 basis-60 flex-wrap items-baseline gap-x-2">
          <h1 className="text-[13px] font-semibold text-text">Architecture</h1>
          <p className="text-[12px] text-secondary">{mode === "symbols" ? "Python functions, classes and methods · calls, containment and inheritance" : mode === "overview" ? "What depends on what, by folder." : "An arrow points from a file to a file it imports."}</p>
        </div>
        <div data-guide-target="graph-views">
        <SegmentedControl
          label="Graph view"
          value={mode}
          onChange={(next) => {
            setPanels({ graphViews: { ...usePanelStore.getState().graphViews, [repoId]: next } });
            show({ mode: next });
          }}
          options={[
            { value: "overview", label: "Folder map", icon: <FolderTree size={14} /> },
            { value: "files", label: large ? "Full graph" : "File graph", icon: <Network size={14} /> },
            { value: "symbols", label: "Functions & classes", icon: <Braces size={14} /> },
          ]}
        />
        </div>
      </header>
      {params.get("step") ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-accent-soft px-3 py-1 text-[12px]">
          <Link to={`/r/${repoId}/explore?${params}`} className={buttonClass("accent", "sm")}><ArrowLeft size={14} /> Back to the guided exploration</Link>
          <IconButton label="Leave the guided exploration" className="ml-auto" onClick={() => setParams((current) => { current.delete("step"); return current; }, { replace: true })}><X size={14} /></IconButton>
        </div>
      ) : hintSeen ? null : (
        <div role="note" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-accent-soft px-4 py-1.5 text-[12px] text-text">
          <p className="min-w-0 flex-1 basis-60">New here? Select a file to see what it uses and what uses it, or let the guided exploration lead you.</p>
          <Link to={`/r/${repoId}/explore`} className={buttonClass("secondary", "sm")}>Guided exploration</Link>
          <Button size="sm" variant="ghost" onClick={() => setPanels({ hintSeen: true })}>Got it</Button>
        </div>
      )}
      <div data-guide-target="graph-area" className="relative min-h-0 flex-1">
        {loading ? (
          <div className="absolute inset-0 z-10 grid place-items-center bg-bg p-6">
            <LoadingSkeleton label="Loading architecture" />
          </div>
        ) : null}
        {error ? (
          <div className="absolute inset-0 z-10 bg-bg">
            <ErrorState message={error} />
          </div>
        ) : !loading && mode === "symbols" && graph?.nodes.length === 0 ? (
          <div className="mx-auto max-w-xl p-6"><EmptyState title="No Python functions or classes found">This view supports Python only. Use the file graph for other languages.</EmptyState></div>
        ) : graph && !loading ? (
          <Suspense fallback={<LoadingSkeleton label="Loading graph" />}>
            {mode === "overview" ? <FolderMap graph={graph} /> : <ArchitectureGraph key={mode} projectKey={projectKey} graph={graph} symbols={mode === "symbols"} />}
          </Suspense>
        ) : null}
      </div>
    </section>
  );
}
