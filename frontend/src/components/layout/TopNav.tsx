import { useState } from "react";
import { api } from "../../services/api";
import { Bookmark, ArrowLeft, BookOpen, GitBranch, LayoutDashboard, MessageSquare, Network } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAppStore } from "../../store/useAppStore";
import { GuideButton } from "../guide/GuideSystem";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/buttonClass";
import { IconButton } from "../ui/IconButton";

export function TopNav({ repoId }: { repoId: string }) {
  const repo = useAppStore((s) => s.repo);
  const currentRepo = repo?.id === repoId ? repo : null;
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const setExplorerOpen = useAppStore((s) => s.setExplorerOpen);
  const navigate = useNavigate();

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const tab = (to: string, label: string, Icon: typeof Network) => (
    <NavLink
      to={to}
      aria-label={label}
      title={label}
      className={({ isActive }) =>
        `flex h-14 items-center gap-1.5 border-b-2 px-2 text-[12px] transition-colors sm:px-3 sm:text-[13px] ${
          isActive
            ? "border-accent text-accent"
            : "border-transparent text-secondary hover:border-border hover:text-text"
        }`
      }
    >
      <Icon size={14} />
      <span className="hidden sm:inline">{label}</span>
    </NavLink>
  );

  return (
    <header data-guide-target="app-navigation" className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-3">
      <div className="flex min-w-0 items-center gap-3">
        <IconButton label="Back to home" onClick={() => navigate("/")}>
          <ArrowLeft size={16} />
        </IconButton>
        <div className="flex items-center gap-2">
          <img src="/unfold-logo.png" width="32" height="32" alt="" className="shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium">{currentRepo?.name || "Repository"}</div>
            <div className="truncate font-mono text-[11px] text-muted">
              {currentRepo?.owner || "local"}/{currentRepo?.name || "—"}
            </div>
          </div>
        </div>
      </div>
      <nav className="flex h-full items-center gap-0.5 sm:gap-1">
        {tab(`/r/${repoId}/dashboard`, "Dashboard", LayoutDashboard)}
        {tab(`/r/${repoId}/syllabus`, "Syllabus", BookOpen)}
        {tab(`/r/${repoId}/graph`, "Graph", Network)}
      </nav>
      <div className="flex items-center gap-2">
        {currentRepo?.status === "ready" && <Button
          variant="ghost"
          title={currentRepo.saved ? "Remove from saved projects" : "Save project"}
          aria-label={currentRepo.saved ? "Remove from saved projects" : "Save project"}
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            setSaveError("");
            try {
              const { saved } = await api.saveRepo(repoId, !currentRepo.saved);
              const state = useAppStore.getState();
              if (state.repo?.id === repoId) state.setRepo({ ...state.repo, saved });
            } catch (error) {
              setSaveError(error instanceof Error ? error.message : "Could not update saved projects.");
            } finally {
              setSaving(false);
            }
          }}
        >
          <Bookmark size={14} fill={currentRepo.saved ? "currentColor" : "none"} />
          <span className="hidden sm:inline">{saving ? "Saving…" : currentRepo.saved ? "Saved" : "Save project"}</span>
        </Button>}
        {saveError && <span role="alert" className="text-xs text-danger">{saveError}</span>}
        <NavLink
          to="/repositories"
          aria-label="Repositories"
          title="Repositories"
          className={buttonClass("ghost")}
        >
          <GitBranch size={14} />
          <span className="hidden sm:inline">Repositories</span>
        </NavLink>
        <Button
          aria-label="Open Unfold AI chat"
          title="Chat"
          onClick={() => {
            setExplorerOpen(false);
            setChatOpen(true);
          }}
        >
          <MessageSquare size={14} />
          <span className="hidden sm:inline">Chat</span>
        </Button>
        <GuideButton />
      </div>
    </header>
  );
}
