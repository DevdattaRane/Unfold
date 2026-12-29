import { Network } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "../ui/IconButton";
import { PathText } from "../ui/PathText";
import { useFileActions } from "./useFileActions";

/** A file in a list on a page: the name opens the source, the button shows it in the graph. */
export function FileRow({ id, path, line, note, connected = true, icon, badge }: {
  id: string;
  path: string;
  line?: number | null;
  note: string;
  connected?: boolean;
  icon?: ReactNode;
  badge?: ReactNode;
}) {
  const { openSource, focus } = useFileActions();
  return (
    <li className="flex items-center gap-2 py-1">
      <button type="button" title={`Open ${path}`} onClick={() => openSource(id, line ?? undefined)} className="-mx-1 min-w-0 flex-1 cursor-pointer rounded-control px-1 py-0.5 text-left hover:bg-surface-hover">
        <span className="flex items-center gap-1.5 text-secondary">{icon}<span className="min-w-0"><PathText path={path} />{line ? <span className="font-mono text-[12px] text-accent">:{line}</span> : null}</span></span>
        <span className="text-[12px] text-secondary">{note}</span>
      </button>
      {badge}
      {connected ? <IconButton label={`Show the connections of ${path.split("/").at(-1)}`} onClick={() => focus(id)}><Network size={14} /></IconButton> : null}
    </li>
  );
}
