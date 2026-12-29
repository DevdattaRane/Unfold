import { MessageSquare } from "lucide-react";
import type { FileRecord } from "../../types";
import { useFileActions } from "../graph/useFileActions";
import { IconButton } from "../ui/IconButton";
import { Listing, type FileNode } from "./lists";
import { useSymbols } from "./useSymbols";

export function Symbols({ repoId, projectKey, file }: { repoId: string; projectKey: string; file: FileRecord }) {
  const { openSource, ask } = useFileActions();
  const { python, symbols, error } = useSymbols(repoId, projectKey, file);
  return (
    <>
      {!python ? (
        <p className="text-secondary">Functions and classes are only listed for Python files.</p>
      ) : error ? (
        <p role="alert" className="text-danger">{error}</p>
      ) : !symbols ? (
        <p role="status" className="text-secondary">Loading functions and classes…</p>
      ) : (
        <Listing
          title="Functions and classes"
          items={symbols}
          empty="None found in this file."
          limit={40}
          render={(node) => (
            <li key={node.id} className="flex items-center rounded-control pr-1 hover:bg-surface-hover">
              <button type="button" onClick={() => openSource(file.id, Number(node.data.line))} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 px-2 py-1 text-left">
                <span className="min-w-0 flex-1 break-all font-mono text-[12px] text-text">{node.data.name}</span>
                <span className="shrink-0 text-[11px] text-secondary">{node.data.category} · <span className="font-mono text-accent">line {String(node.data.line)}</span></span>
              </button>
              <IconButton label={`Ask about ${node.data.name}`} onClick={() => ask({ fileId: file.id, lines: linesOf(node, symbols) }, `Explain ${node.data.name}.`)}><MessageSquare size={13} /></IconButton>
            </li>
          )}
        />
      )}
      <Listing title="Exports" items={file.exports} empty="None found." limit={40} render={(name) => <li key={name} className="break-all px-2 py-0.5 font-mono text-[12px] text-secondary">{name}</li>} />
    </>
  );
}

/** The analysis knows where a function begins. It ends before the next one that is not inside it. */
function linesOf(node: FileNode, symbols: FileNode[]): [number, number] {
  const first = Number(node.data.line);
  const next = symbols.find((other) => Number(other.data.line) > first && !other.data.name.startsWith(`${node.data.name}.`));
  // The backend stops at the end of the file.
  return [first, next ? Number(next.data.line) - 1 : first + 400];
}
