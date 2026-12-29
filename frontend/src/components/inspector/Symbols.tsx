import type { FileRecord } from "../../types";
import { useFileActions } from "../graph/useFileActions";
import { Listing } from "./lists";
import { useSymbols } from "./useSymbols";

export function Symbols({ repoId, projectKey, file }: { repoId: string; projectKey: string; file: FileRecord }) {
  const { openSource } = useFileActions();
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
            <li key={node.id}>
              <button type="button" onClick={() => openSource(file.id, Number(node.data.line))} className="flex w-full cursor-pointer items-baseline gap-2 rounded-control px-2 py-1 text-left hover:bg-surface-hover">
                <span className="min-w-0 flex-1 break-all font-mono text-[12px] text-accent">{node.data.name}</span>
                <span className="shrink-0 text-[11px] text-secondary">{node.data.category} · line {String(node.data.line)}</span>
              </button>
            </li>
          )}
        />
      )}
      <Listing title="Exports" items={file.exports} empty="None found." limit={40} render={(name) => <li key={name} className="break-all px-2 py-0.5 font-mono text-[12px] text-secondary">{name}</li>} />
    </>
  );
}
