import { FileCode2, Info, MessageSquare, X, type LucideIcon } from "lucide-react";
import type { Panel } from "../../workspace/address";
import { useWorkspace } from "../../workspace/useWorkspace";
import { ChatPanel } from "../chat/ChatPanel";
import { SourceView } from "../explorer/SourceView";
import { FilePanel } from "../inspector/FilePanel";
import { IconButton } from "../ui/IconButton";

const TABS: [Panel, string, LucideIcon][] = [
  ["details", "File", Info],
  ["source", "Source", FileCode2],
  ["chat", "Ask", MessageSquare],
];

export function RepositoryDrawer({ repoId, projectKey }: { repoId: string; projectKey: string }) {
  const { fileId, subject, panel, show } = useWorkspace();
  return (
    <>
      <header className="flex h-10 shrink-0 items-center justify-between border-b border-border pl-2 pr-1.5">
        <div className="flex h-full gap-1" role="tablist" aria-label="Panel views">
          {TABS.map(([tab, label, Icon]) => (
            <button
              key={tab}
              id={`drawer-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={panel === tab}
              aria-controls="drawer-panel"
              // Leaving the evidence opens another file, so the back button has to undo it.
              onClick={() => show({ panel: tab }, subject && tab === "details" ? false : undefined)}
              className={`flex cursor-pointer items-center gap-1.5 border-b-2 px-2.5 text-[13px] font-medium ${
                panel === tab ? "border-accent text-accent" : "border-transparent text-secondary hover:text-text"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        <IconButton label="Close panel" onClick={() => show({ panel: null })}>
          <X size={16} />
        </IconButton>
      </header>
      <div id="drawer-panel" role="tabpanel" aria-labelledby={`drawer-tab-${panel}`} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {panel === "chat" ? (
          <ChatPanel repoId={repoId} projectKey={projectKey} />
        ) : panel === "source" ? (
          <SourceView repoId={repoId} projectKey={projectKey} fileId={fileId} />
        ) : (
          <div className="min-h-0 flex-1 overflow-auto p-4">
            <FilePanel repoId={repoId} />
          </div>
        )}
      </div>
    </>
  );
}
