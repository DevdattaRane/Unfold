import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Folder } from "lucide-react";
import { api } from "../../services/api";
import { cached } from "../../services/projectCache";
import { useAppStore } from "../../store/useAppStore";
import type { GraphPayload, MapStep } from "../../types";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { ErrorState } from "../ui/states";

type GraphNode = GraphPayload["nodes"][number];
const row = "rounded-card border border-border bg-surface px-4 py-3 text-left text-[13px] transition-colors hover:bg-surface-hover";

export function PackageMap({ repoId, projectKey, openFile }: { repoId: string; projectKey: string; openFile: (id: string) => void }) {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, retry] = useState(0);
  const place = useAppStore((state) => state.mapPlace);
  const setMapPlace = useAppStore((state) => state.setMapPlace);
  const { group, steps } = place.projectKey === projectKey ? place : { group: "", steps: [] };
  const browsing = Boolean(group);
  useEffect(() => {
    let active = true;
    const fail = (reason: Error) => { if (active) setLoadError(reason.message); };
    if (!counts) cached(projectKey, "packages", () => api.packages(repoId)).then(result => { if (active) setCounts(result); }).catch(fail);
    else if (browsing && !graph) cached(projectKey, "files", () => api.graph(repoId, "files")).then(result => { if (active) setGraph(result); }).catch(fail);
    return () => { active = false; };
  }, [repoId, projectKey, counts, browsing, graph, attempt]);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(6);
  const [symbols, setSymbols] = useState<GraphPayload | null>(null);
  const [error, setError] = useState("");
  const current = steps.at(-1);
  const python = !!current && (current.symbol || current.node.data.path.endsWith(".py"));
  useEffect(() => {
    if (!python || symbols) return;
    let active = true;
    cached(projectKey, "symbols", () => api.graph(repoId, "symbols")).then(result => { if (active) setSymbols(result); })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [python, symbols, repoId, projectKey]);

  function go(group: string, steps: MapStep[] = []) {
    setMapPlace({ projectKey, group, steps });
    setQuery("");
    setLimit(6);
  }
  function follow(node: GraphNode, via: string, symbol = false) {
    go(group, [...steps, { node, via, symbol }]);
  }

  const fileIndex = useMemo(() => new Map(graph?.nodes.map(n => [n.id, n])), [graph]);
  const symbolIndex = useMemo(() => new Map(symbols?.nodes.map(n => [n.id, n])), [symbols]);
  const members = graph?.nodes.filter(node => graph.packages?.[node.id] === group) ?? [];
  const options: { label: string; detail: string; select: () => void }[] = [];
  let heading = "Packages and folders";
  if (!group) {
    for (const [name, files] of Object.entries(counts ?? {}).sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]))) options.push({
      label: name === "." ? "Repository root" : name, detail: `${files} files`,
      select: () => go(name)
    });
  } else if (!current) {
    heading = "Choose a starting file";
    const preferred = (n: GraphNode) => n.data.status === "entry" || /^(index\.[cm]?[jt]sx?|__main__\.py)$/.test(n.data.name);
    for (const node of [...members].sort((a,b) => Number(preferred(b)) - Number(preferred(a)) || a.data.path.length - b.data.path.length)) {
      options.push({ label: node.data.path, detail: preferred(node) ? "Possible entry point" : "", select: () => follow(node, "") });
    }
  } else {
    heading = current.symbol ? "Calls from this symbol" : "Explore this file";
    if (!current.symbol && python) {
      for (const node of symbols?.nodes ?? []) {
        if (node.data.fileId === current.node.id) options.push({label: node.data.name, detail: node.data.category, select: () => follow(node, "defines", true)});
      }
    }
    const edges = current.symbol ? symbols?.edges ?? [] : graph?.edges ?? [];
    const index = current.symbol ? symbolIndex : fileIndex;
    for (const edge of edges) {
      const relation = edge.data?.relationship ?? edge.label ?? "depends on";
      if (edge.source !== current.node.id || (current.symbol && relation !== "calls")) continue;
      const next = index.get(edge.target);
      if (next) options.push({label: current.symbol ? next.data.name : next.data.path, detail: relation, select: () => follow(next, relation, current.symbol)});
    }
  }
  const matches = options.filter(o => o.label.toLowerCase().includes(query.trim().toLowerCase()));
  if (loadError) return <ErrorState message={loadError} action={<Button onClick={() => { setLoadError(""); retry(attempt + 1); }}>Try again</Button>} />;
  if (!counts || (browsing && !graph)) return <p role="status" className="p-5 text-sm text-secondary">{browsing ? "Loading package files…" : "Loading packages…"}</p>;
  return <div className="h-full overflow-auto bg-bg p-5 text-text"><div className="@container mx-auto max-w-4xl space-y-4">
    {group && <nav aria-label="Architecture path" className="flex flex-wrap items-center gap-2 text-sm">
      <button className="text-accent" onClick={() => go("")}>Packages</button><ArrowRight size={14}/>
      <button className="text-accent" onClick={() => go(group)}>{group === "." ? "Repository root" : group}</button>
      {steps.map((step,i) => <span className="inline-flex items-center gap-1" key={i}><ArrowRight size={14}/><span className="text-xs text-secondary">{step.via}</span><button onClick={() => go(group, steps.slice(0,i+1))}>{step.node.data.name}</button></span>)}
    </nav>}
    {current && <div className="rounded-card border border-accent bg-surface p-4"><h2 className="font-semibold">{current.node.data.name}</h2><p className="break-all text-xs text-secondary">{current.node.data.path}</p><Button size="sm" className="mt-3" onClick={() => openFile(String(current.node.data.fileId ?? current.node.id))}>Open source</Button></div>}
    <h2 className="text-lg font-semibold">{heading}</h2>
    {options.length > 6 && <Input aria-label={`Search ${heading.toLowerCase()}`} placeholder="Filter by name or path" value={query} onChange={e => {setQuery(e.target.value); setLimit(6);}}/>}
    <div className="grid gap-2 @lg:grid-cols-2">{matches.slice(0,limit).map((o,i) => <button key={i} className={row} onClick={o.select}>
      {!group && <Folder size={15} className="mr-2 inline text-accent"/>}<span className="break-all">{o.label}</span>{o.detail && <span className="block text-xs text-secondary">{o.detail}</span>}
    </button>)}</div>
    {python && !symbols && <p className="text-sm text-secondary">{error || "Loading Python symbols…"}</p>}
    {!matches.length && (!python || symbols || error) && <p className="text-sm text-secondary">{query ? "No matches." : current?.symbol ? "No further calls resolved by static analysis." : "No internal dependencies detected."}</p>}
    {matches.length > limit && <Button variant="accent" onClick={() => setLimit(limit+6)}>Show more ({matches.length-limit})</Button>}
  </div></div>;
}
