import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import type { FileLink } from "../../types";
import { useFileActions } from "./useFileActions";

/** An import between two files. Both names open the source. */
export function ConnectionRow({ from, to, note, onOpen }: { from: FileLink; to: FileLink; note?: ReactNode; onOpen?: (id: string) => void }) {
  const { openSource } = useFileActions();
  const open = onOpen ?? openSource;
  const name = ({ id, path }: FileLink) => <button type="button" title={`Open ${path}`} onClick={() => open(id)} className="min-h-6 cursor-pointer break-all text-left text-accent hover:underline">{path}</button>;
  return (
    <li className="py-1">
      <span className="flex flex-wrap items-center gap-x-1.5 font-mono text-[12px]">{name(from)}<ArrowRight size={12} className="shrink-0 text-muted" aria-label="imports" />{name(to)}</span>
      {note ? <span className="text-[12px] text-secondary">{note}</span> : null}
    </li>
  );
}
