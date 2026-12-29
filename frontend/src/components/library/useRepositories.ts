import { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import { isBusy } from "../../services/repository";
import type { Repository } from "../../types";

/** All projects of this account, or of this browser for a guest. The list follows running imports. */
export function useRepositories() {
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(() => api.listRepos().then(
    (items) => {
      setRepos(items);
      setError("");
    },
    (reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load repositories."),
  ), []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!repos?.some(isBusy)) return;
    const timer = setTimeout(() => void refresh(), 2000);
    return () => clearTimeout(timer);
  }, [repos, refresh]);
  return { repos, error, refresh };
}
