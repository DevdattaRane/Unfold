import type { Evidence, FileLink } from "../../types";
import { whyInferred } from "./evidence";
import { useFileActions } from "./useFileActions";

/** The line of source that proves a connection. It says so when the target is only a guess. */
export function EvidenceLink({ from, evidence, short, onOpen }: {
  /** The file with the line. */
  from: FileLink;
  evidence?: Partial<Evidence>;
  /** The file stands beside it, so the line is enough. */
  short?: boolean;
  onOpen?: (id: string, line: number) => void;
}) {
  const { openEvidence } = useFileActions();
  const why = whyInferred(evidence);
  const line = evidence?.line;
  if (!line && !why) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px]">
      {why ? <span title={why} className="cursor-help text-secondary underline decoration-dashed underline-offset-2">inferred<span className="sr-only">: {why}</span></span> : null}
      {line ? (
        <button type="button" title={`Open ${from.path} at line ${line}`} onClick={() => (onOpen ?? openEvidence)(from.id, line)} className="min-h-6 cursor-pointer rounded-code px-1 font-mono text-accent hover:underline">
          {short ? `line ${line}` : `${from.path.split("/").at(-1)}:${line}`}
        </button>
      ) : null}
    </span>
  );
}
