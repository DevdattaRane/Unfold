import { Compass, LayoutDashboard, Lightbulb, Network, PanelLeftClose, PanelLeftOpen, Search, type LucideIcon } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useAppStore } from "../../store/useAppStore";

const VIEWS: [path: string, label: string, icon: LucideIcon][] = [
  ["dashboard", "Overview", LayoutDashboard],
  ["graph", "Graph", Network],
  ["explore", "Explore", Compass],
  ["insights", "Insights", Lightbulb],
];

const item = "flex h-13 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-control text-[11px] transition-colors md:w-full md:flex-none";
const active = "bg-surface-active font-medium text-text";
const idle = "text-secondary hover:bg-surface-hover hover:text-text";

/** Views of the open project. On the left, and at the bottom on phones. */
export function ActivityRail({ repoId, explorerOpen, onToggleExplorer }: {
  repoId: string;
  explorerOpen: boolean;
  onToggleExplorer: () => void;
}) {
  // Keeps the open file and panel when the view changes.
  const { pathname, search } = useLocation();
  // Compare is opened from Insights and has no entry of its own.
  const comparing = pathname.endsWith("/compare");
  const FilesIcon = explorerOpen ? PanelLeftClose : PanelLeftOpen;
  const setPalette = useAppStore((state) => state.setPalette);
  return (
    <nav
      aria-label="Project"
      data-guide-target="app-navigation"
      className="order-last flex shrink-0 gap-1 border-t border-border bg-surface p-1 md:order-first md:w-16 md:flex-col md:border-r md:border-t-0"
    >
      {VIEWS.map(([path, label, Icon]) => (
        <NavLink key={path} to={{ pathname: `/r/${repoId}/${path}`, search }} className={({ isActive }) => `${item} ${isActive || (path === "insights" && comparing) ? active : idle}`}>
          <Icon size={16} />
          {label}
        </NavLink>
      ))}
      <span className="my-1 w-px bg-border md:mx-2 md:my-0 md:h-px md:w-auto" />
      <button type="button" aria-expanded={explorerOpen} aria-controls={explorerOpen ? "file-explorer" : undefined} title={explorerOpen ? "Hide the file list" : "Show the file list"} onClick={onToggleExplorer} className={`${item} ${idle}`}>
        <FilesIcon size={16} />
        Files
      </button>
      <button type="button" onClick={() => setPalette("")} className={`${item} ${idle} md:hidden`}>
        <Search size={16} />
        Search
      </button>
    </nav>
  );
}
