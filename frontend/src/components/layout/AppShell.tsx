import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { Link, Outlet, useLocation, useParams } from "react-router-dom";
import { api, RequestError } from "../../services/api";
import { projectKeyFor } from "../../services/projectCache";
import { useAppStore } from "../../store/useAppStore";
import { EXPLORER_MIN, INSPECTOR_MIN, panelSizes } from "../../workspace/panelSizes";
import { DEFAULTS, usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";
import { CommandPalette } from "../palette/CommandPalette";
import { FileExplorer } from "../explorer/FileExplorer";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/buttonClass";
import { ErrorState } from "../ui/states";
import { ActivityRail } from "./ActivityRail";
import { ResizeHandle } from "./ResizeHandle";
import { SkipLink } from "./SkipLink";
import { StatusBar } from "./StatusBar";
import { TopNav } from "./TopNav";
import { useTitle } from "./useTitle";

const RepositoryDrawer = lazy(() =>
  import("./RepositoryDrawer").then((module) => ({ default: module.RepositoryDrawer })),
);

const TITLES: Record<string, string> = { graph: "Graph", explore: "Guided exploration", insights: "Insights", compare: "Compare versions" };

function onWindowResize(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

export function AppShell() {
  const { repoId = "" } = useParams();
  const repository = useAppStore((s) => s.repo);
  const repo = repository?.id === repoId ? repository : null;
  const setRepo = useAppStore((s) => s.setRepo);
  const { pathname } = useLocation();
  const graphPage = pathname.endsWith("/graph");
  useTitle(TITLES[pathname.split("/")[3]] ?? "Overview", repo?.name);
  const { fileId, panel, full, focus, section, from, to, mode, folder, uses, usedBy, show } = useWorkspace();
  const special = graphPage && Boolean(focus || section === "impact" || (section === "trace" && from && to));
  const onMap = graphPage && mode === "overview" && folder !== null;
  const panels = usePanelStore();
  const { noteFile, noteOpened } = panels;
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [loadError, setLoadError] = useState<{ repoId: string; message: string; gone?: boolean } | null>(null);
  const windowWidth = useSyncExternalStore(onWindowResize, () => window.innerWidth);
  const sizes = panelSizes(windowWidth, {
    explorerOpen: panels.explorerOpen,
    explorer: panels.explorerWidth,
    inspectorOpen: panel !== null && !full,
    inspector: panels.inspectorWidth,
  });
  const error = loadError?.repoId === repoId ? loadError.message : "";
  const gone = Boolean(error && loadError?.gone);
  const analyzing = Boolean(repo && repo.status !== "ready" && repo.status !== "failed");
  // The panel lies on top of the page, on small screens and when the source uses the full width.
  const covered = panel !== null && !error && (full || !sizes.inspectorBeside);
  const ready = repo?.status === "ready" && !error;
  // Without room beside the main area, the file list only opens when asked for.
  const explorerOpen = sizes.explorerBeside ? panels.explorerOpen : overlayOpen;
  const setExplorerOpen = (open: boolean) => (sizes.explorerBeside ? panels.set({ explorerOpen: open }) : setOverlayOpen(open));

  useEffect(() => {
    if (!repoId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => api.getRepo(repoId)
      .then((repo) => {
        if (!active) return;
        setRepo(repo);
        setLoadError(null);
        if (repo.status === "failed") setLoadError({ repoId, message: repo.error || "Analysis failed." });
        else if (repo.status !== "ready") timer = setTimeout(refresh, 700);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const message = reason instanceof Error ? reason.message : "Could not load repository.";
        setLoadError({ repoId, message, gone: reason instanceof RequestError && reason.status === 404 });
      });
    void refresh();
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [repoId, setRepo, analyzing]);

  useEffect(() => {
    if (ready && fileId) noteFile(repoId, fileId);
  }, [ready, repoId, fileId, noteFile]);

  useEffect(() => {
    if (ready) noteOpened(repoId);
  }, [ready, repoId, noteOpened]);

  const listOnTop = explorerOpen && !sizes.explorerBeside;
  // Escape goes back one step: first out of the file list on small screens, then out of a graph of one file, then out of the panel, then out of a folder on the map.
  useEffect(() => {
    if (!panel && !special && !listOnTop && !onMap) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], [role=dialog], [role=menu], :popover-open")) return;
      if (listOnTop) return setOverlayOpen(false);
      if ((event.target as Element).closest?.("input, textarea, #file-explorer, .monaco-editor")) return;
      if (full) show({ full: false });
      else if (special) show({ focus: null, from: null, to: null, ...(section === "trace" || section === "impact" ? { section: "relations" } : {}) });
      else if (!panel) show({ folder: uses || usedBy ? folder : null });
      else {
        show({ panel: null });
        document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(fileId ?? "")}"]`)?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel, listOnTop, full, special, onMap, folder, uses, usedBy, section, fileId, show]);

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <SkipLink to="main">Skip to content</SkipLink>
      {panel ? <SkipLink to="[aria-label='Repository panel']">Skip to the side panel</SkipLink> : null}
      <TopNav key={repoId} repoId={repoId} repo={repo} />
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <ActivityRail repoId={repoId} explorerOpen={explorerOpen} onToggleExplorer={() => setExplorerOpen(!explorerOpen)} />
        <div data-workspace className="relative flex min-h-0 min-w-0 flex-1 bg-bg">
          {listOnTop ? <div aria-hidden="true" className="absolute inset-0 z-30 bg-(--overlay)" onClick={() => setOverlayOpen(false)} /> : null}
          {explorerOpen ? (
            <aside
              id="file-explorer"
              aria-label="Files"
              style={{ width: sizes.explorerBeside ? sizes.explorer : 280 }}
              className={`flex min-h-0 shrink-0 flex-col border-r border-border bg-surface ${sizes.explorerBeside ? "relative" : "absolute inset-y-0 left-0 z-30 shadow-floating"}`}
            >
              {ready ? (
                <FileExplorer
                  key={projectKeyFor(repoId, repo.graph_version)}
                  repoId={repoId}
                  projectKey={projectKeyFor(repoId, repo.graph_version)}
                  selectedId={fileId}
                  onSelect={(id) => {
                    show({ fileId: id, panel: "source" });
                    setOverlayOpen(false);
                  }}
                  onClose={() => setExplorerOpen(false)}
                />
              ) : <p className="p-3 text-[12px] text-secondary">{error ? "No files to show." : "Preparing source files…"}</p>}
              {sizes.explorerBeside ? (
                <ResizeHandle label="Resize files panel" controls="file-explorer" usual={DEFAULTS.explorerWidth} side="right" width={sizes.explorer} min={EXPLORER_MIN} max={sizes.explorerMax} onResize={(explorerWidth) => panels.set({ explorerWidth })} />
              ) : null}
            </aside>
          ) : null}
          <main inert={covered} className="min-w-0 flex-1 overflow-hidden bg-bg">
            {error ? (
              <ErrorState
                message={gone ? "This project cannot be opened here" : error}
                hint={gone ? "It was deleted, or it belongs to someone else. The projects of a guest open only in the browser that added them, and those of an account only after signing in." : undefined}
                action={<div className="flex gap-2">{gone ? <Link to="/login" className={buttonClass()}>Sign in</Link> : repo?.status === "failed" ? null : <Button onClick={() => window.location.reload()}>Try again</Button>}<Link to="/repositories" className={buttonClass()}>All repositories</Link></div>} />
            ) : ready || (graphPage && repo?.stage === "preparing_sources") ? <Outlet /> : <p role="status" className="p-4 text-sm text-secondary">{repo?.stage_label || "Loading repository"}…</p>}
          </main>
          {panel && !error ? (
            <aside
              id="repository-panel"
              aria-label="Repository panel"
              style={covered ? { left: explorerOpen && sizes.explorerBeside ? sizes.explorer : 0 } : { width: sizes.inspector }}
              className={`flex min-h-0 flex-col bg-surface ${covered ? "absolute inset-y-0 right-0 z-20" : "relative shrink-0 border-l border-border"}`}
            >
              <Suspense fallback={null}>
                {ready ? <RepositoryDrawer key={repoId} repoId={repoId} projectKey={projectKeyFor(repoId, repo.graph_version)} /> : <p className="p-4 text-sm text-secondary">Preparing source files…</p>}
              </Suspense>
              {!covered ? (
                <ResizeHandle label="Resize repository panel" controls="repository-panel" usual={DEFAULTS.inspectorWidth} side="left" width={sizes.inspector} min={INSPECTOR_MIN} max={sizes.inspectorMax} onResize={(inspectorWidth) => panels.set({ inspectorWidth })} />
              ) : null}
            </aside>
          ) : null}
        </div>
      </div>
      <StatusBar repo={repo} error={error} />
      <CommandPalette repo={ready ? repo : null} onToggleFiles={() => setExplorerOpen(!explorerOpen)} />
    </div>
  );
}
