import { ArrowRight, BookOpen, Folder, Network } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useFileActions } from "../components/graph/useFileActions";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { IconButton } from "../components/ui/IconButton";
import { ErrorState } from "../components/ui/states";
import { api } from "../services/api";
import { cached, projectKeyFor } from "../services/projectCache";
import { ago, fullName, githubUrl, revisionOf, sourceOf } from "../services/repository";
import { useAppStore } from "../store/useAppStore";
import type { AnalysisOverview, FileRecord, GraphPayload, Repository } from "../types";

const LANGUAGE_COLORS = ["var(--accent)", "var(--file-page)", "var(--file-api)", "var(--file-config)", "var(--file-data)", "var(--file-other)"];
const SKIPPED: Record<string, string> = {
  ignored: "in folders such as node_modules, dist or .git",
  unsupported: "images, lock files and other files that are not source text",
  large: "over the size limit",
  secret: "that may hold passwords or keys",
};
const plural = (count: number, word: string) => `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;

interface Loaded {
  projectKey: string;
  analysis: AnalysisOverview;
  files: FileRecord[];
  folders: GraphPayload;
}

export function DashboardPage() {
  const { repoId = "" } = useParams();
  const repo = useAppStore((state) => (state.repo?.id === repoId ? state.repo : null));
  const version = repo?.graph_version;
  const known = Boolean(repo);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const key = projectKeyFor(repoId, version);

  useEffect(() => {
    if (!known) return;
    let active = true;
    Promise.all([api.analysis(repoId), cached(key, "tree", () => api.files(repoId)), cached(key, "overview", () => api.graph(repoId, "overview"))])
      .then(([analysis, { files }, folders]) => { if (active) setLoaded({ projectKey: key, analysis, files, folders }); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load repository analysis."); });
    return () => { active = false; };
  }, [repoId, key, known]);

  if (error) return <ErrorState message={error} action={<Button onClick={() => window.location.reload()}>Try again</Button>} />;
  if (!repo || loaded?.projectKey !== key) return <div className="grid h-full place-items-center bg-bg p-6"><LoadingSkeleton label="Loading repository analysis" /></div>;
  return <Overview key={key} repo={repo} {...loaded} />;
}

function Overview({ repo, analysis, files, folders, projectKey }: Loaded & { repo: Repository }) {
  const url = githubUrl(repo);
  const byId = useMemo(() => new Map(files.map((file) => [file.id, file])), [files]);
  const byPath = useMemo(() => new Map(files.map((file) => [file.path, file])), [files]);
  const readme = files.find((file) => !file.path.includes("/") && /^readme\./i.test(file.name));
  // First what a script really starts, then the files that pull in the most.
  const entries = analysis.entry_points
    .flatMap((entry) => ({ entry, file: byId.get(entry.file_id) }))
    .sort((a, b) => Number(b.entry.confidence === "confirmed") - Number(a.entry.confidence === "confirmed") || (b.file?.out_degree ?? 0) - (a.file?.out_degree ?? 0));
  const connected = files.filter((file) => file.in_degree).sort((a, b) => b.in_degree - a.in_degree || b.out_degree - a.out_degree).slice(0, 8);
  const largest = files.filter((file) => file.analyzed).sort((a, b) => b.lines_of_code - a.lines_of_code).slice(0, 8);
  const technologies = [...analysis.frameworks, ...analysis.libraries];

  return (
    <div className="relative h-full overflow-auto bg-bg px-5 py-6">
      <div className="@container mx-auto max-w-5xl space-y-6 text-[13px]">
        <header data-guide-target="dashboard-intro">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="break-all text-xl font-semibold text-text">{fullName(repo)}</h1>
              <p className="mt-0.5 text-secondary">
                {url ? <a href={repo.commit ? `${url}/tree/${repo.commit}` : url} target="_blank" rel="noreferrer" className="text-accent hover:underline">{revisionOf(repo)}</a> : revisionOf(repo)}
                {" · "}{repo.analyzed_at ? `analyzed ${ago(repo.analyzed_at)}` : `added ${ago(repo.created_at)}`}
              </p>
            </div>
            <Link to={`/r/${repo.id}/graph`} className={buttonClass("primary")}>Explore graph <ArrowRight size={14} /></Link>
          </div>
          {analysis.description ? (
            <p className="mt-3 max-w-3xl text-[15px] leading-6 text-text">
              {analysis.description.text} <Source path={analysis.description.path} files={byPath} />
            </p>
          ) : <p className="mt-3 text-secondary">This project has no README text or package description that says what it is.</p>}
        </header>

        <Section title="Where to start" note="Found by file names, start scripts and main blocks. A likely entry point is a good guess, not a fact." target="dashboard-start">
          <ul className="divide-y divide-border">
            {readme ? <FileRow file={readme} note="What the authors say about the project" icon={<BookOpen size={14} />} /> : null}
            {entries.map(({ entry, file }) => file ? (
              <FileRow key={entry.file_id} file={file} note={entry.reason} badge={entry.confidence === "confirmed" ? <Badge tone="success">Confirmed entry</Badge> : <Badge>Likely entry</Badge>} />
            ) : null)}
          </ul>
          {!entries.length ? <p className="py-2 text-secondary">No entry point was found. The files that others use most, below, are a good place to start.</p> : null}
        </Section>

        <div data-guide-target="dashboard-insights" className="grid items-start gap-6 @3xl:grid-cols-2">
          <Folders repo={repo} graph={folders} projectKey={projectKey} />
          <Section title="Technologies" note="From the packages that the project lists.">
            {technologies.length ? (
              <ul className="divide-y divide-border">
                {technologies.map((name) => (
                  <li key={name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                    <span className="text-text">{name}</span>
                    <span className="flex min-w-0 flex-wrap gap-x-3">{analysis.technology_files?.[name]?.slice(0, 3).map((path) => <Source key={path} path={path} files={byPath} />)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="py-2 text-secondary">None of the frameworks and libraries that Unfold knows are listed.</p>}
          </Section>
          <Section title="Files that others use most" note="A change here can reach many other files.">
            <ul className="divide-y divide-border">
              {connected.map((file) => <FileRow key={file.id} file={file} note={`Used by ${plural(file.in_degree, "file")} · imports ${file.out_degree}`} />)}
            </ul>
            {!connected.length ? <p className="py-2 text-secondary">No file imports another one.</p> : null}
          </Section>
          <Section title="Largest source files" note="Lines with text. Large is not the same as bad.">
            <ul className="divide-y divide-border">
              {largest.map((file) => <FileRow key={file.id} file={file} note={plural(file.lines_of_code, "line")} />)}
            </ul>
            {!largest.length ? <p className="py-2 text-secondary">No Python, JavaScript or TypeScript files.</p> : null}
          </Section>
        </div>

        <Limits repo={repo} files={files} skipped={analysis.skipped} />
        <Statistics analysis={analysis} />
        <AiExplanation repoId={repo.id} saved={analysis.repo_summary ?? ""} />
      </div>
    </div>
  );
}

function Section({ title, note, target, children }: { title: string; note?: string; target?: string; children: ReactNode }) {
  return (
    <section data-guide-target={target} className="min-w-0 rounded-card border border-border bg-surface px-4 py-3">
      <h2 className="text-[14px] font-semibold text-text">{title}</h2>
      {note ? <p className="mb-1 text-[12px] text-secondary">{note}</p> : null}
      {children}
    </section>
  );
}

function FileRow({ file, note, icon, badge }: { file: FileRecord; note: string; icon?: ReactNode; badge?: ReactNode }) {
  const { openSource, focus } = useFileActions();
  return (
    <li className="flex items-center gap-2 py-1">
      <button type="button" title={`Open ${file.path}`} onClick={() => openSource(file.id)} className="-mx-1 min-w-0 flex-1 cursor-pointer rounded-control px-1 py-0.5 text-left hover:bg-surface-hover">
        <span className="flex items-center gap-1.5 font-mono text-[12px] text-accent">{icon}<span className="min-w-0 break-all">{file.path}</span></span>
        <span className="text-[12px] text-secondary">{note}</span>
      </button>
      {badge}
      {file.in_degree + file.out_degree ? <IconButton label={`Show the connections of ${file.name}`} onClick={() => focus(file.id)}><Network size={14} /></IconButton> : null}
    </li>
  );
}

/** The file that proves a statement. */
function Source({ path, files }: { path: string; files: Map<string, FileRecord> }) {
  const { openSource } = useFileActions();
  const file = files.get(path);
  return file ? <button type="button" onClick={() => openSource(file.id)} className="cursor-pointer break-all text-left font-mono text-[12px] text-accent hover:underline">{path}</button> : null;
}

function Folders({ repo, graph, projectKey }: { repo: Repository; graph: GraphPayload; projectKey: string }) {
  const navigate = useNavigate();
  const setMapPlace = useAppStore((state) => state.setMapPlace);
  const setPalette = useAppStore((state) => state.setPalette);
  const [all, setAll] = useState(false);
  const names = new Map(graph.nodes.map((node) => [node.id, node.data.name]));
  const folders = [...graph.nodes].sort((a, b) => (b.data.fileIds?.length ?? 0) - (a.data.fileIds?.length ?? 0));
  return (
    <Section title="Main parts" note="The folders at the top of the project and what they import from each other.">
      <ul className="divide-y divide-border">
        {(all ? folders : folders.slice(0, 8)).map((node) => {
          const uses = [...new Set(graph.edges.filter((edge) => edge.source === node.id).map((edge) => names.get(edge.target)))];
          return (
            <li key={node.id}>
              <button
                type="button"
                onClick={() => {
                  // Very large projects have a package map in place of the folder view, so there the files are listed by search.
                  if (repo.analyzed_files > 500 && node.data.path !== "/") return setPalette(`${node.data.path}/`);
                  setMapPlace({ projectKey, group: repo.analyzed_files > 500 ? "" : node.id, steps: [] });
                  void navigate(`/r/${repo.id}/graph?view=overview`);
                }}
                className="flex w-full cursor-pointer items-start gap-2 rounded-control py-1.5 text-left hover:bg-surface-hover"
              >
                <Folder size={14} className="mt-0.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="break-all text-text">{node.data.path === "/" ? "Files at the top" : node.data.name}</span>
                  {uses.length ? <span className="block text-[12px] text-secondary">Imports from {uses.slice(0, 4).join(", ")}{uses.length > 4 ? ` and ${uses.length - 4} more` : ""}</span> : null}
                </span>
                <span className="shrink-0 text-[12px] tabular-nums text-secondary">{plural(node.data.fileIds?.length ?? 0, "file")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {folders.length > 8 ? <Button variant="accent" size="sm" className="-ml-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${folders.length}`}</Button> : null}
    </Section>
  );
}

function Limits({ repo, files, skipped }: { repo: Repository; files: FileRecord[]; skipped?: Record<string, number> | null }) {
  const analyzed = files.filter((file) => file.analyzed && !file.parse_error);
  const broken = files.filter((file) => file.parse_error);
  const unresolved = files.filter((file) => file.unresolved_dependencies.length);
  const kinds = new Map<string, number>();
  for (const file of files) if (!file.analyzed) kinds.set(file.extension || file.name, (kinds.get(file.extension || file.name) ?? 0) + 1);
  const listed = [...kinds].sort((a, b) => b[1] - a[1]);
  return (
    <Section title="What Unfold understood, and what not">
      <ul className="mt-1 list-disc space-y-1 pl-4 text-secondary marker:text-muted">
        <li><span className="text-text">{analyzed.length} of {files.length} files</span> were read for imports.</li>
        {listed.length ? <li>{plural(files.length - analyzed.length - broken.length, "file")} can be read but {files.length - analyzed.length - broken.length === 1 ? "is" : "are"} not analyzed: {listed.slice(0, 6).map(([kind, count]) => `${count} ${kind}`).join(", ")}{listed.length > 6 ? " and others" : ""}.</li> : null}
        {repo.warning ? <li className="text-warning">{repo.warning}</li> : null}
        {skipped && Object.keys(skipped).length ? (
          <li>Left out during import: {Object.entries(skipped).map(([reason, count]) => `${count.toLocaleString("en")} ${SKIPPED[reason] ?? reason}`).join("; ")}.</li>
        ) : skipped === null && sourceOf(repo) !== "sample" ? <li>Files left out during import were not counted for this older project.</li> : null}
        {broken.length ? <li>These files could not be parsed, so their connections are missing:<Few files={broken} note={(file) => file.parse_error ?? ""} /></li> : null}
        {unresolved.length ? <li>These files import something that was not found in the project:<Few files={unresolved} note={(file) => file.unresolved_dependencies.join(", ")} /></li> : null}
        <li>The code was read, not run. Connections made only while the program runs, such as imports by a computed name, are not shown.</li>
      </ul>
    </Section>
  );
}

function Few({ files, note }: { files: FileRecord[]; note: (file: FileRecord) => string }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="mt-1 divide-y divide-border">{(all ? files : files.slice(0, 5)).map((file) => <FileRow key={file.id} file={file} note={note(file)} />)}</ul>
      {files.length > 5 ? <Button variant="accent" size="sm" className="-ml-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${files.length}`}</Button> : null}
    </>
  );
}

function Statistics({ analysis }: { analysis: AnalysisOverview }) {
  const languages = Object.entries(analysis.languages).sort((a, b) => b[1] - a[1]);
  const total = languages.reduce((sum, [, count]) => sum + count, 0);
  const color = (index: number) => LANGUAGE_COLORS[Math.min(index, LANGUAGE_COLORS.length - 1)];
  return (
    <section data-guide-target="dashboard-stats" className="border-t border-border pt-4 text-[12px] text-secondary">
      <h2 className="sr-only">Numbers</h2>
      <p>{plural(analysis.file_count, "file")} · {plural(analysis.stats.edgeCount, "connection")} between them · {plural(languages.length, "language")}</p>
      {total ? (
        <>
          <div aria-hidden="true" className="mt-3 flex h-1.5 max-w-xl overflow-hidden rounded-pill bg-surface-raised">
            {languages.map(([language, count], index) => <span key={language} style={{ width: `${count / total * 100}%`, backgroundColor: color(index) }} />)}
          </div>
          <ul aria-label="Languages by number of files" className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {languages.map(([language, count], index) => (
              <li key={language} className="flex items-center gap-1.5"><span className="size-2 rounded-pill" style={{ backgroundColor: color(index) }} />{language} {Math.round(count / total * 100)}%</li>
            ))}
            <li>by number of files</li>
          </ul>
        </>
      ) : null}
    </section>
  );
}

function AiExplanation({ repoId, saved }: { repoId: string; saved: string }) {
  const [text, setText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    const previous = text;
    setBusy(true);
    setError("");
    try {
      await api.summarizeRepo(repoId, Boolean(previous), setText);
    } catch (reason) {
      setText(previous);
      setError(reason instanceof Error ? reason.message : "Could not write the explanation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Explanation by AI" note="Optional. Everything above comes from the code itself. This text is written by AI from the analysis and can be wrong.">
      {text ? <p className="mt-2 whitespace-pre-wrap text-[14px] leading-6 text-text">{text}</p> : null}
      {error ? <p role="alert" className="mt-2 text-danger">{error}</p> : null}
      <Button className="mt-2" onClick={generate} disabled={busy}>{busy ? "Writing…" : text ? "Write again" : "Explain this project"}</Button>
    </Section>
  );
}
