import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api, type GitHubRepo } from "../services/api";
import { Button } from "../components/ui/Button";

type Result = GitHubRepo & { description: string | null; stargazers_count: number };

export function PublicSearchPage() {
  const location = useLocation();
  return <SearchResults key={location.search} />;
}

function SearchResults() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const page = Math.max(1, Math.min(50, Number.parseInt(params.get("page") ?? "1", 10) || 1));
  const navigate = useNavigate();
  const [result, setResult] = useState<{items: Result[]; total_count: number} | null>(null);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    if (!query) return;
    async function search() {
      try {
        const args = new URLSearchParams({ q: query + " is:public", page: String(page), per_page: "20" });
        const response = await fetch("https://api.github.com/search/repositories?" + args, { signal: controller.signal, credentials: "omit" });
        if (!response.ok) throw new Error([403,429].includes(response.status) ? "GitHub’s search rate limit was reached. Try again in a minute." : response.status === 422 ? "GitHub could not process this search. Try a more specific query." : "GitHub search is unavailable. Please try again.");
        const data = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Search failed.");
      }
    }
    void search();
    return () => controller.abort();
  }, [query, page]);

  async function open(repo: Result) {
    setOpening(true); setError("");
    try {
      const {user} = await api.session();
      const imported = await api.importGithub(repo.html_url, !!user);
      void navigate(`/?import=${imported.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import repository.");
    } finally { setOpening(false); }
  }
  return <main className="mx-auto max-w-3xl p-5">
    <Button variant="accent" className="-ml-3 mb-4" onClick={() => navigate("/")}><ArrowLeft size={14} /> Unfold home</Button>
    <h1 className="mb-4 text-xl font-semibold">Public GitHub repositories</h1>
    {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
    {!result ? <p role="status">{!error && (query ? "Searching GitHub…" : "Enter a repository name, owner, or keyword above.")}</p> :
      <>{!result.items.length && <p>No public repositories matched your search.</p>}
        <ul className="divide-y divide-border">{result.items.map(repo => <li key={repo.id} className="py-3">
          <button disabled={opening} onClick={() => void open(repo)} className="break-all text-left font-semibold text-accent hover:underline">{repo.full_name}</button>
          <p className="text-sm text-secondary">{repo.description}</p><small className="text-[12px] text-muted">{repo.language} · ★ {repo.stargazers_count.toLocaleString()}</small>
        </li>)}</ul>
        <div className="mt-4 flex gap-2">
          {page > 1 && <Button onClick={() => setParams({q:query,page:String(page-1)})}>Previous</Button>}
          {page * 20 < Math.min(result.total_count,1000) && <Button onClick={() => setParams({q:query,page:String(page+1)})}>Next</Button>}
        </div></>}
  </main>;
}
