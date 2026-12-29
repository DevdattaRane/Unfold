import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import type { Evidence, FileLink } from "../../types";
import { PathText } from "../ui/PathText";
import { EvidenceLink } from "./EvidenceLink";
import { useFileActions } from "./useFileActions";

/** An import between two files. Both names open the source, and the line proves it. */
export function ConnectionRow({ from, to, evidence, note, onOpen }: { from: FileLink; to: FileLink; evidence?: Partial<Evidence>; note?: ReactNode; onOpen?: (id: string, line?: number) => void }) {
  const { openSource } = useFileActions();
  const open = onOpen ?? openSource;
  const name = ({ id, path }: FileLink) => <button type="button" title={`Open ${path}`} onClick={() => open(id)} className="min-h-6 cursor-pointer text-left hover:underline"><PathText path={path} /></button>;
  return (
    <li className="py-1">
      <span className="flex flex-wrap items-center gap-x-1.5">{name(from)}<ArrowRight size={12} className="shrink-0 text-muted" aria-label="imports" />{name(to)}<EvidenceLink from={from} evidence={evidence} onOpen={onOpen} /></span>
      {note ? <span className="text-[12px] text-secondary">{note}</span> : null}
    </li>
  );
}
