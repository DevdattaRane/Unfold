import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { FileRecord } from "../../types";
import { usePanelStore } from "../../workspace/usePanelStore";
import { useWorkspace } from "../../workspace/useWorkspace";

/** The files opened in this project. They stay after a refresh. */
export function SourceTabs({ repoId, files, currentId }: { repoId: string; files: Map<string, FileRecord>; currentId: string }) {
  const { show } = useWorkspace();
  const ids = usePanelStore((state) => state.tabs[repoId]) ?? [];
  const closeTab = usePanelStore((state) => state.closeTab);
  const current = useRef<HTMLLIElement>(null);
  const open = ids.filter((id) => files.has(id));
  const names = open.map((id) => files.get(id)!.name);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [currentId, open.length]);

  function close(id: string) {
    closeTab(repoId, id);
    if (id !== currentId) return;
    const index = open.indexOf(id);
    const next = open[index + 1] ?? open[index - 1];
    show(next ? { fileId: next } : { panel: "details" });
  }

  return (
    <nav aria-label="Open files" className="shrink-0 overflow-x-auto border-b border-border bg-bg">
      <ul className="flex w-max min-w-full">
        {open.map((id, index) => {
          const file = files.get(id)!;
          const active = id === currentId;
          const folder = file.path.split("/").at(-2);
          return (
            <li
              key={id}
              ref={active ? current : undefined}
              className={`flex h-8 items-center border-r border-border text-[12px] ${active ? "bg-surface text-text" : "text-secondary hover:bg-surface-hover"}`}
              onAuxClick={(event) => {
                if (event.button === 1) close(id);
              }}
            >
              <button type="button" title={file.path} aria-current={active ? "true" : undefined} onClick={() => show({ fileId: id })} className="h-full max-w-52 cursor-pointer truncate pl-3 pr-1">
                {file.name}
                {folder && names.indexOf(file.name) !== names.lastIndexOf(file.name) ? <span className="text-muted"> {folder}</span> : null}
              </button>
              <button type="button" aria-label={`Close ${file.name}`} title="Close" onClick={() => close(id)} className="mr-1 inline-flex size-6 cursor-pointer items-center justify-center rounded-code text-muted hover:bg-surface-active hover:text-text">
                <X size={12} />
              </button>
              <span className="sr-only">{index + 1} of {open.length}</span>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
