import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import type { FileRecord, GraphPayload } from "../../types";
import { Listing } from "./lists";

export function Symbols({ repoId, projectKey, file }: { repoId: string; projectKey: string; file: FileRecord }) {
  const python = file.extension === ".py";
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!python) return;
    let active = true;
    cached(projectKey, "symbols", () => api.graph(repoId, "symbols"))
      .then((result) => { if (active) setGraph(result); })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [projectKey, python, repoId]);

  const symbols = (graph?.nodes ?? []).filter((node) => node.data.fileId === file.id).sort((a, b) => Number(a.data.line) - Number(b.data.line));
  return (
    <>
      {!python ? (
        <p className="text-secondary">Functions and classes are only listed for Python files.</p>
      ) : error ? (
        <p role="alert" className="text-danger">{error}</p>
      ) : !graph ? (
        <p role="status" className="text-secondary">Loading functions and classes…</p>
      ) : (
        <Listing
          title="Functions and classes"
          items={symbols}
          empty="None found in this file."
          limit={40}
          render={(node) => (
            <li key={node.id} className="flex items-baseline gap-2 px-2 py-0.5">
              <span className="min-w-0 flex-1 break-all font-mono text-[12px]">{node.data.name}</span>
              <span className="shrink-0 text-[11px] text-secondary">{node.data.category} · line {String(node.data.line)}</span>
            </li>
          )}
        />
      )}
      <Listing title="Exports" items={file.exports} empty="None found." limit={40} render={(name) => <li key={name} className="break-all px-2 py-0.5 font-mono text-[12px] text-secondary">{name}</li>} />
    </>
  );
}
