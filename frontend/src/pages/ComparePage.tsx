import { ArrowLeft, ArrowLeftRight, ExternalLink, Minus, Pencil, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConnectionRow } from "../components/graph/ConnectionRow";
import { partName } from "../components/graph/parts";
import { useFileActions } from "../components/graph/useFileActions";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { Badge } from "../components/ui/Badge";
import { PathText } from "../components/ui/PathText";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { Input } from "../components/ui/Input";
import { Section } from "../components/ui/Section";
import { ShowMore } from "../components/ui/ShowMore";
import { EmptyState } from "../components/ui/states";
import { api } from "../services/api";
import { ago, findImported, fullName, githubCompareUrl, githubUrl, otherVersions, revisionOf } from "../services/repository";
import { plural } from "../services/text";
import { useAppStore } from "../store/useAppStore";
import type { Comparison, FileLink, ImportChange, ImportReason, Repository } from "../types";

const REASONS: Record<ImportReason, (change: "added" | "removed") => string> = {
  file: (change) => (change === "added" ? "The importing file is new" : "The importing file was removed"),
  text: () => "The importing file was changed",
  target: (change) => (change === "added" ? "The imported file is new. The import was there before, but did not lead to it" : "The imported file was removed. The import is still there, but no longer leads to it"),
  unreadable: (change) => `The importing file could not be read in the ${change === "added" ? "older" : "newer"} version, so the import may be there too`,
  unknown: () => "It is not known whether the importing file was changed",
  analysis: () => "The importing file has the same text. The difference comes from project settings or from how Unfold read it",
};
/** Differences that do not prove a change of the code. */
const UNSURE: ImportReason[] = ["unreadable", "unknown", "analysis"];
const message = (reason: unknown, other: string) => (reason instanceof Error ? reason.message : other);
const versionName = (repo: Repository) => `${revisionOf(repo)} · ${repo.analyzed_at ? `analyzed ${ago(repo.analyzed_at)}` : `added ${ago(repo.created_at)}`}`;

export function ComparePage() {
  const { repoId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const repo = useAppStore((state) => (state.repo?.id === repoId ? state.repo : null));
  const version = repo?.graph_version;
  const base = params.get("base") ?? "";
  const wanted = `${repoId}:${version}:${base}`;
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [listError, setListError] = useState("");
  const [result, setResult] = useState<{ wanted: string; data?: Comparison; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const refresh = useCallback(() => api.listRepos().then(
    (items) => { setRepos(items); setListError(""); return items; },
    (reason: unknown) => { setListError(message(reason, "Could not load the other versions.")); return []; },
  ), []);
  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!base || !version) return;
    let active = true;
    api.compare(repoId, base).then(
      (data) => { if (active) setResult({ wanted, data }); },
      (reason: unknown) => { if (active) setResult({ wanted, error: message(reason, "Could not compare the versions.") }); },
    );
    return () => { active = false; };
  }, [repoId, base, version, wanted, attempt]);

  if (!repo) return null;
  const choose = (id: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (id) next.set("base", id);
    else next.delete("base");
    return next;
  });
  const { same, uploads } = otherVersions(repos ?? [], repo);
  const current = result?.wanted === wanted ? result : null;
  const listed = [...same, ...uploads];

  return (
    <div className="relative h-full overflow-auto bg-bg px-5 py-6">
      <div className="@container mx-auto max-w-5xl space-y-6 text-[13px]">
        <header>
          <Link to={`/r/${repo.id}/insights`} className="inline-flex min-h-6 items-center gap-1 text-[12px] text-accent hover:underline"><ArrowLeft size={12} /> Insights</Link>
          <h1 className="text-xl font-semibold text-text">Compare versions</h1>
          <p className="mt-0.5 max-w-2xl text-secondary">What changed in the files and imports of {fullName(repo)}, from an older version to the open one.</p>
        </header>

        <section aria-label="Versions" data-guide-target="compare-versions" className="rounded-card border border-border bg-surface px-4 py-3">
          <div className="grid items-end gap-3 @2xl:grid-cols-[1fr_auto_1fr]">
            <label className="block min-w-0">
              <span className="mb-1 block text-[12px] text-secondary">From</span>
              <select value={base} onChange={(event) => choose(event.target.value)} className="h-8 w-full min-w-0 rounded-control border border-input bg-surface px-2 text-text">
                <option value="">{!repos ? "Loading versions…" : listed.length ? "Choose a version" : "No other version yet"}</option>
                {same.length ? <optgroup label="The same project">{same.map((item) => <option key={item.id} value={item.id}>{versionName(item)}</option>)}</optgroup> : null}
                {uploads.length ? <optgroup label="Other projects that may be a version of it">{uploads.map((item) => <option key={item.id} value={item.id}>{fullName(item)} · {versionName(item)}</option>)}</optgroup> : null}
                {base && repos && !listed.some((item) => item.id === base) ? <option value={base}>{current?.data ? `${fullName(current.data.base)} · ${versionName(current.data.base)}` : "Unknown version"}</option> : null}
              </select>
            </label>
            <Button disabled={!base} title="Compare in the other direction" onClick={() => void navigate(`/r/${base}/compare?base=${repoId}`)}><ArrowLeftRight size={14} /> Swap</Button>
            <div className="min-w-0">
              <span className="mb-1 block text-[12px] text-secondary">To, the open version</span>
              <p className="flex min-h-8 items-center text-text">{versionName(repo)}</p>
            </div>
          </div>
          {listError ? <p role="alert" className="mt-2 text-danger">{listError} <Button size="sm" onClick={() => void refresh()}>Try again</Button></p> : null}
          {githubUrl(repo) ? <AddVersion repo={repo} repos={repos ?? []} onRefresh={refresh} onChoose={choose} /> : (
            <p className="mt-3 border-t border-border pt-3 text-[12px] text-secondary">To get another version, upload its ZIP on the start page. It then appears in the list.</p>
          )}
        </section>

        {!base ? (
          <EmptyState title="Choose the older version">Both versions have to be in Unfold. Each keeps its own analysis, so nothing is mixed.</EmptyState>
        ) : current?.error ? (
          <div role="alert" className="rounded-card border border-border bg-surface px-4 py-3 text-danger">{current.error} <Button size="sm" onClick={() => { setResult(null); setAttempt(attempt + 1); }}>Try again</Button></div>
        ) : current?.data ? <Changes key={wanted} from={current.data.base} to={repo} data={current.data} /> : <LoadingSkeleton label="Comparing the versions" />}
      </div>
    </div>
  );
}

/** Imports one more version from GitHub and compares with it as soon as it is analyzed. */
function AddVersion({ repo, repos, onRefresh, onChoose }: { repo: Repository; repos: Repository[]; onRefresh: () => Promise<unknown>; onChoose: (id: string) => void }) {
  const navigate = useNavigate();
  const [ref, setRef] = useState("");
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const wanted = ref.trim();
    const url = githubUrl(repo)!;
    // Without a name the latest version is meant, which may be newer than the one that is here.
    const known = wanted ? findImported(repos.filter((item) => item.id !== repo.id && item.status === "ready"), url, wanted) : undefined;
    if (known) return onChoose(known.id);
    setError("");
    setStage("Starting");
    try {
      const { user } = await api.session();
      let next = await api.importGithub(url, Boolean(user), wanted);
      while (alive.current && next.status !== "ready" && next.status !== "failed") {
        setStage(next.stage_label ?? "Working");
        await new Promise((resolve) => setTimeout(resolve, 1000));
        next = await api.getRepo(next.id);
      }
      if (!alive.current) return;
      if (next.status === "failed") throw new Error(next.error ?? "This version could not be analyzed.");
      await onRefresh();
      setRef("");
      if (wanted) onChoose(next.id);
      else void navigate(`/r/${next.id}/compare?base=${repo.id}`);
    } catch (reason) {
      if (alive.current) setError(message(reason, "Could not import this version."));
    } finally {
      if (alive.current) setStage("");
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 border-t border-border pt-3">
      <label htmlFor="other-version" className="mb-1 block text-[12px] text-secondary">Or import another branch, tag or commit from GitHub. Empty means the latest version of the default branch.</label>
      <div className="flex flex-wrap gap-2">
        <span className="min-w-0 flex-1 basis-48"><Input id="other-version" value={ref} onChange={(event) => setRef(event.target.value)} placeholder="For example v1.0 or 7fd1a60" autoCapitalize="off" autoComplete="off" spellCheck={false} disabled={Boolean(stage)} /></span>
        <Button type="submit" disabled={Boolean(stage)}>{stage ? "Importing…" : "Import and compare"}</Button>
      </div>
      <p role="status" className="mt-1 text-[12px] text-secondary empty:hidden">{stage ? `${stage}. The new version also appears in your repositories.` : ""}</p>
      {error ? <p role="alert" className="mt-1 text-danger">{error}</p> : null}
    </form>
  );
}

function Changes({ from, to, data }: { from: Repository; to: Repository; data: Comparison }) {
  const navigate = useNavigate();
  const { openSource } = useFileActions();
  const { files, imports, folders } = data;
  const github = githubCompareUrl(from, to);
  // A removed file only exists in the older version, so it opens there.
  const openOld = (id: string, line?: number) => void navigate(`/r/${from.id}/graph?view=files&file=${encodeURIComponent(id)}&panel=source${line ? `&line=${line}` : ""}`);
  const sure = (list: ImportChange[]) => list.filter((item) => !UNSURE.includes(item.reason));
  const unsure = [
    ...imports.added.map((item) => ({ ...item, change: "added" as const })),
    ...imports.removed.map((item) => ({ ...item, change: "removed" as const })),
  ].filter((item) => UNSURE.includes(item.reason));
  const added = sure(imports.added);
  const removed = sure(imports.removed);
  const nothing = !files.added.length && !files.removed.length && !files.changed.length && !imports.added.length && !imports.removed.length;
  const warnings = [from, to].filter((item) => item.warning);

  return (
    <>
      <section aria-label="Summary" className="space-y-2">
        <ul className="flex flex-wrap items-center gap-2">
          <li><Change kind="added">{plural(files.added.length, "file")} added</Change></li>
          <li><Change kind="removed">{plural(files.removed.length, "file")} removed</Change></li>
          <li><Change kind="changed">{plural(files.changed.length, "file")} changed</Change></li>
          <li><Change kind="added">{plural(added.length, "import")} added</Change></li>
          <li><Change kind="removed">{plural(removed.length, "import")} removed</Change></li>
          {github ? <li><a href={github} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")}>All lines on GitHub <ExternalLink size={12} /></a></li> : null}
        </ul>
        <p className="text-secondary">{nothing && !files.unknown ? "Both versions have the same files and imports. " : ""}Unchanged: {plural(files.unchanged, "file")} and {plural(imports.unchanged, "import")}.</p>
        {files.unknown ? <p className="text-warning">For {plural(files.unknown, "file")} of the same size it is not known whether the text changed, because one of the versions was analyzed before Unfold compared texts. Analyze it again from the repository list to find out.</p> : null}
        {warnings.map((item) => <p key={item.id} className="text-warning">{revisionOf(item)}: {item.warning} Files can look added or removed because of that.</p>)}
      </section>

      {folders.length ? (
        <Section title="By top folder" note="Imports are counted at the file that imports.">
          <div className="overflow-x-auto" role="region" aria-label="Changes by top folder" tabIndex={0}>
            <table className="w-full min-w-xl text-left tabular-nums">
              <thead className="text-[12px] text-secondary">
                <tr>{["Folder", "Files added", "Files removed", "Files changed", "Imports added", "Imports removed"].map((name, index) => <th key={name} scope="col" className={`py-1.5 pr-3 font-normal ${index ? "text-right" : ""}`}>{name}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {folders.map((folder) => (
                  <tr key={folder.name}>
                    <th scope="row" className="min-w-36 wrap-break-word py-1.5 pr-3 font-mono text-[12px] font-normal">{partName(folder.name)}</th>
                    <Count value={folder.added} sign="+" color="text-success" />
                    <Count value={folder.removed} sign="−" color="text-danger" />
                    <Count value={folder.changed} color="text-warning" />
                    <Count value={folder.imports_added} sign="+" color="text-success" />
                    <Count value={folder.imports_removed} sign="−" color="text-danger" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      <div className="grid items-start gap-6 @3xl:grid-cols-2">
        <Files title="Files added" kind="added" files={files.added} onOpen={openSource} />
        <Files title="Files removed" kind="removed" files={files.removed} note="They open in the older version." onOpen={openOld} />
        <Files title="Files changed" kind="changed" files={files.changed} note="The text is different. The name opens the open version." onOpen={openSource} onOpenOld={openOld} />
      </div>
      <Imports title="Imports added" kind="added" items={added} />
      <Imports title="Imports removed" kind="removed" items={removed} note="The files open in the older version." onOpen={openOld} />
      {unsure.length ? (
        <Section title={`Perhaps not a change of the code (${unsure.length})`} note="These imports are in only one of the two results, but that can come from the analysis.">
          <ShowMore items={unsure} first={8}>
            {(item) => <ConnectionRow key={`${item.change}:${item.from.path}>${item.to.path}`} from={item.from} to={item.to} evidence={item.evidence} onOpen={item.change === "removed" ? openOld : undefined} note={`Only in the ${item.change === "added" ? "newer" : "older"} version. ${REASONS[item.reason](item.change)}.`} />}
          </ShowMore>
        </Section>
      ) : null}
      <p className="text-[12px] text-secondary">Files are matched by path, so a file that was moved counts as removed and added. Only imports in Python, JavaScript and TypeScript are compared, not functions or calls.</p>
    </>
  );
}

const KINDS = {
  added: { icon: Plus, tone: "success", color: "text-success" },
  removed: { icon: Minus, tone: "danger", color: "text-danger" },
  changed: { icon: Pencil, tone: "warning", color: "text-warning" },
} as const;
type Kind = keyof typeof KINDS;

/** Icon and word say the same as the color. */
function Change({ kind, children }: { kind: Kind; children: ReactNode }) {
  const { icon: Icon, tone } = KINDS[kind];
  return <Badge tone={tone}><Icon size={12} className="mr-1" />{children}</Badge>;
}

function Count({ value, sign = "", color }: { value: number; sign?: string; color: string }) {
  return <td className={`py-1.5 pr-3 text-right ${value ? color : "text-muted"}`}>{value ? `${sign}${value}` : 0}</td>;
}

function Files({ title, kind, files, note, onOpen, onOpenOld }: { title: string; kind: Kind; files: FileLink[]; note?: string; onOpen: (id: string) => void; onOpenOld?: (id: string) => void }) {
  if (!files.length) return null;
  const { icon: Icon, color } = KINDS[kind];
  return (
    <Section title={`${title} (${files.length})`} note={note}>
      <ShowMore items={files} first={8}>
        {({ id, path }) => (
          <li key={path} className="flex items-center gap-2 py-1">
            <Icon size={14} className={`shrink-0 ${color}`} aria-label={kind} />
            <button type="button" title={`Open ${path}`} onClick={() => onOpen(id)} className="min-h-6 min-w-0 flex-1 cursor-pointer text-left hover:underline"><PathText path={path} /></button>
            {onOpenOld ? <Button size="sm" variant="ghost" aria-label={`Older version of ${path}`} onClick={() => onOpenOld(id)}>Older version</Button> : null}
          </li>
        )}
      </ShowMore>
    </Section>
  );
}

function Imports({ title, kind, items, note, onOpen }: { title: string; kind: "added" | "removed"; items: ImportChange[]; note?: string; onOpen?: (id: string, line?: number) => void }) {
  if (!items.length) return null;
  return (
    <Section title={`${title} (${items.length})`} note={note}>
      <ShowMore items={items} first={8}>{(item) => <ConnectionRow key={`${item.from.path}>${item.to.path}`} from={item.from} to={item.to} evidence={item.evidence} onOpen={onOpen} note={REASONS[item.reason](kind)} />}</ShowMore>
    </Section>
  );
}
