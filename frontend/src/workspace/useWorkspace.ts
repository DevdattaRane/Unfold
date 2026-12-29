import { useCallback } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { readPlace, writePlace, type Place } from "./address";

/** Whether the file graph is on the page. Its own bar then has the choice of focus, impact and steps. */
export function useBesideGraph() {
  const { mode } = useWorkspace();
  return useLocation().pathname.endsWith("/graph") && mode === "files";
}

/** The open file, panel and graph view. They live in the address, so refresh, back and links keep them. */
export function useWorkspace() {
  const [params, setParams] = useSearchParams();
  const show = useCallback(
    (change: Partial<Place>, replace?: boolean) =>
      setParams((current) => writePlace(current, change), {
        // A new file or view, or a closed panel, is a step the back button undoes. Switching panel tabs is not.
        replace: replace ?? (!["fileId", "line", "mode", "focus", "from", "to", "inside", "folder", "uses", "usedBy"].some((name) => name in change) && change.panel !== null),
      }),
    [setParams],
  );
  return { ...readPlace(params), show };
}
