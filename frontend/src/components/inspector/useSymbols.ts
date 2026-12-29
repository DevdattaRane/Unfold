import { useEffect, useMemo, useState } from "react";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import type { FileRecord, GraphPayload } from "../../types";

/** The functions and classes of a file, in the order of the file. Only Python has them; null while loading. */
export function useSymbols(repoId: string, projectKey: string, file: FileRecord | null) {
  const python = file?.extension === ".py";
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
  const symbols = useMemo(
    () => graph?.nodes.filter((node) => node.data.fileId === file?.id).sort((a, b) => Number(a.data.line) - Number(b.data.line)) ?? null,
    [file?.id, graph],
  );
  return { python, symbols, error };
}
