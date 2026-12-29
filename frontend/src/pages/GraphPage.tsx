import { lazy, Suspense, useEffect, useState } from "react";
import { FolderTree, Network } from "lucide-react";
import { useParams } from "react-router-dom";
import { PackageMap } from "../components/graph/PackageMap";
import { FolderOverview } from "../components/graph/FolderOverview";
const ArchitectureGraph = lazy(() => import("../components/graph/ArchitectureGraph").then(module => ({ default: module.ArchitectureGraph })));
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { api } from "../services/api";
import { cached, projectKeyFor } from "../services/projectCache";
import { useAppStore } from "../store/useAppStore";
import type { GraphPayload } from "../types";
import { useWorkspace } from "../workspace/useWorkspace";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState, ErrorState } from "../components/ui/states";

export function GraphPage() {
  const { repoId = "" } = useParams();
  const { mode: chosenMode, show } = useWorkspace();
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const version = useAppStore((state) => state.repo?.graph_version);
  const large = useAppStore(state => (state.repo?.analyzed_files ?? 0) > 500);
  const mode = chosenMode ?? (large ? "overview" : "files");
  const packageView = mode === "overview" && large;
  const projectKey = projectKeyFor(repoId, version);
  const requestKey = `${projectKey}:${mode}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (packageView) return;
    let active = true;
    cached(projectKey, mode, () => api.graph(repoId, mode))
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
  }, [repoId, projectKey, mode, requestKey, packageView]);

  return (
    <section className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2">
        <div>
          <h1 className="text-[13px] font-semibold text-text">Architecture</h1>
          <p className="text-[12px] text-secondary">{mode === "symbols" ? "Python functions, classes and methods · calls, containment and inheritance" : mode === "overview" ? (large ? "Choose a package and a starting file to trace its dependencies." : "Choose a folder to explore its files and dependencies.") : "Follow arrows from each file to the files it depends on."}</p>
        </div>
        <SegmentedControl
          label="Graph view"
          value={mode}
          onChange={(next) => show({ mode: next, fileId: null })}
          options={[
            { value: "overview", label: large ? "Package map" : "Folders", icon: <FolderTree size={13} /> },
            { value: "files", label: large ? "Full graph" : "File graph", icon: <Network size={13} /> },
            { value: "symbols", label: "Functions & classes", icon: <Network size={13} /> },
          ]}
        />
      </header>
      <div className="relative min-h-0 flex-1">
        {packageView ? <PackageMap key={projectKey} projectKey={projectKey} repoId={repoId} openFile={(fileId) => show({ fileId, panel: "source" })} /> : loading ? (
          <div className="absolute inset-0 z-10 grid place-items-center bg-bg p-6">
            <LoadingSkeleton label="Loading architecture" />
          </div>
        ) : null}
        {packageView ? null : error ? (
          <div className="absolute inset-0 z-10 bg-bg">
            <ErrorState message={error} hint="Check that the backend is running and this repository is analyzed." />
          </div>
        ) : !loading && mode === "symbols" && graph?.nodes.length === 0 ? (
          <div className="mx-auto max-w-xl p-6"><EmptyState title="No Python functions or classes found">This view supports Python only. Use the file graph for other languages.</EmptyState></div>
        ) : graph && !loading ? (
          mode === "overview"
            ? <FolderOverview key={projectKey} projectKey={projectKey} graph={graph} repoId={repoId} openFile={(fileId) => show({ fileId })} />
            : <Suspense fallback={<LoadingSkeleton label="Loading graph" />}><ArchitectureGraph repoId={repoId} graph={graph} symbols={mode === "symbols"} /></Suspense>
        ) : null}
      </div>
    </section>
  );
}
