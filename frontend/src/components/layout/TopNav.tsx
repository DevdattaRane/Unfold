import { useState } from "react";
import { Bookmark, MessageSquare, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import type { Repository } from "../../types";
import { useWorkspace } from "../../workspace/useWorkspace";
import { GuideButton } from "../guide/GuideSystem";
import { ThemeToggle } from "../theme/ThemeToggle";
import { Button } from "../ui/Button";
import { RepositorySwitcher } from "./RepositorySwitcher";

export function TopNav({ repoId, repo }: { repoId: string; repo: Repository | null }) {
  const { panel, fileId, show } = useWorkspace();
  const setPalette = useAppStore((state) => state.setPalette);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saveLabel = repo?.saved ? "Remove from saved projects" : "Save project";

  async function toggleSaved() {
    if (!repo) return;
    setSaving(true);
    setSaveError("");
    try {
      const { saved } = await api.saveRepo(repoId, !repo.saved);
      const state = useAppStore.getState();
      if (state.repo?.id === repoId) state.setRepo({ ...state.repo, saved });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not update saved projects.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <header className="relative z-40 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3">
      <div className="flex min-w-0 items-center gap-1">
        <Link to="/" aria-label="Unfold home" title="Unfold home" className="shrink-0 rounded-control p-0.5">
          <img src="/unfold-logo.png" width="28" height="28" alt="" />
        </Link>
        <RepositorySwitcher repoId={repoId} current={repo} />
      </div>
      <button
        type="button"
        aria-label="Search files, functions and actions"
        onClick={() => setPalette("")}
        className="hidden h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control border border-input px-2.5 text-[13px] text-secondary hover:bg-surface-hover md:flex md:max-w-80"
      >
        <Search size={14} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">Search</span>
        <kbd className="shrink-0 text-[11px]">{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <div className="flex shrink-0 items-center gap-1 md:gap-2">
        {repo?.status === "ready" ? (
          <Button variant="ghost" className="max-md:px-2" title={saveLabel} aria-label={saveLabel} disabled={saving} onClick={toggleSaved}>
            <Bookmark size={14} fill={repo.saved ? "currentColor" : "none"} />
            <span className="hidden md:inline">{saving ? "Saving…" : repo.saved ? "Saved" : "Save"}</span>
          </Button>
        ) : null}
        <Button
          variant="ghost"
          className="max-md:px-2"
          aria-label="Ask Unfold"
          title="Ask Unfold"
          aria-pressed={panel === "chat"}
          // Closing the chat goes back to the open file, if there is one.
          onClick={() => show({ panel: panel !== "chat" ? "chat" : fileId ? "details" : null })}
        >
          <MessageSquare size={14} />
          <span className="hidden md:inline">Ask</span>
        </Button>
        <GuideButton />
        <ThemeToggle />
      </div>
      {saveError ? (
        <p role="alert" className="absolute right-3 top-full mt-2 max-w-80 rounded-card border border-border bg-surface px-3 py-2 text-[12px] text-danger shadow-floating">{saveError}</p>
      ) : null}
    </header>
  );
}
