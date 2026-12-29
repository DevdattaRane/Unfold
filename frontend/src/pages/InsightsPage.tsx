import { Download, GitCompareArrows, Route } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { partIndex, partName, partsOf } from "../components/graph/parts";
import { EvidenceLink } from "../components/graph/EvidenceLink";
import { ConnectionRow } from "../components/graph/ConnectionRow";
import { exportName } from "../components/graph/exportGraph";
import { FileRow } from "../components/graph/FileRow";
import { useFileActions } from "../components/graph/useFileActions";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { Badge } from "../components/ui/Badge";
import { PathText } from "../components/ui/PathText";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { Section } from "../components/ui/Section";
import { ShowMore } from "../components/ui/ShowMore";
import { ErrorState } from "../components/ui/states";
import { findInsights, LONG_FILE, type Loop, type PartLink } from "../insights/insights";
import { markdownReport } from "../insights/report";
import { api } from "../services/api";
import { download } from "../services/download";
import { cached, projectKeyFor } from "../services/projectCache";
import { plural } from "../services/text";
import { useAppStore } from "../store/useAppStore";
import type { AnalysisOverview, FileRecord, GraphPayload, Repository } from "../types";

interface Loaded {
  projectKey: string;
  analysis: AnalysisOverview;
  files: FileRecord[];
  graph: GraphPayload;
}

export function InsightsPage() {
  const { repoId = "" } = useParams();
  const repo = useAppStore((state) => (state.repo?.id === repoId ? state.repo : null));
  const known = Boolean(repo);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const key = projectKeyFor(repoId, repo?.graph_version);

  useEffect(() => {
    if (!known) return;
    let active = true;
    Promise.all([api.analysis(repoId), cached(key, "tree", () => api.files(repoId)), cached(key, "files", () => api.graph(repoId, "files"))])
      .then(([analysis, { files }, graph]) => { if (active) setLoaded({ projectKey: key, analysis, files, graph }); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load the insights."); });
    return () => { active = false; };
  }, [repoId, key, known]);

  if (error) return <ErrorState message={error} />;
  if (!repo || loaded?.projectKey !== key) return <div className="grid h-full place-items-center bg-bg p-6"><LoadingSkeleton label="Loading insights" /></div>;
  return <InsightList key={key} repo={repo} {...loaded} />;
}

function InsightList({ repo, analysis, files, graph }: Loaded & { repo: Repository }) {
  const byId = useMemo(() => new Map(files.map((file) => [file.id, file])), [files]);
  const found = useMemo(() => findInsights(files, graph.edges, partIndex(partsOf(files))), [files, graph]);
  const row = (note: (file: FileRecord) => string) => (file: FileRecord) => (
    <FileRow key={file.id} id={file.id} path={file.path} note={note(file)} connected={file.in_degree + file.out_degree > 0} badge={file.is_entry ? <Badge>Entry</Badge> : null} />
  );
  return (
    <div className="relative h-full overflow-auto bg-bg px-5 py-6">
      <div className="@container mx-auto max-w-5xl space-y-6 text-[13px]">
        <header data-guide-target="insights-intro" className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-80">
            <h1 className="text-xl font-semibold text-text">Insights</h1>
            <p className="mt-0.5 max-w-2xl text-secondary">Things in the structure that are worth a look, each with the files behind it. They are observations, not mistakes, and there is no score. The code was read, not run.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/r/${repo.id}/compare`} className={buttonClass("secondary")}><GitCompareArrows size={14} /> Compare versions</Link>
            <Button title="Saves the overview and these insights as a Markdown file. Nothing is uploaded." onClick={() => download(exportName(repo, "report", "md"), markdownReport(repo, analysis, files, found), "text/markdown")}><Download size={14} /> Save report</Button>
          </div>
        </header>

        <Insight
          title="Files that import each other in a loop"
          count={found.loops.length}
          none="No import loops were found."
          why="The files of a loop cannot be understood, tested or moved one by one, and the order in which they load can matter."
          limits="Imports used only for types, or written inside a function, count too, although they often do no harm."
        >
          <ShowMore items={found.loops}>{(loop) => <LoopRow key={loop.files.join()} loop={loop} files={byId} edges={graph.edges} />}</ShowMore>
        </Insight>

        <Insight
          title="Imports between the parts"
          count={found.parts.length}
          none="No part of the project imports from another one."
          why="They show which parts depend on which. Two parts that import from each other are hard to separate."
          limits="A part is a folder at the top of the project. The insides of a large folder count on their own, as on the folder map. Unfold does not know which directions you want, so it judges none."
        >
          <ShowMore items={found.parts} first={6}>{(link) => <PartRow key={`${link.from}>${link.to}`} link={link} files={byId} />}</ShowMore>
        </Insight>

        <div className="grid items-start gap-6 @3xl:grid-cols-2">
          <Insight title="Files that many others use" count={found.used.length} none="No file is used by three or more others." why="A change here can reach many files." limits="Three or more users. A shared helper is supposed to have many.">
            <ShowMore items={found.used}>{row((file) => `Used by ${plural(file.in_degree, "file")}`)}</ShowMore>
          </Insight>
          <Insight title="Files that use many others" count={found.using.length} none="No file imports five or more others." why="They depend on much, so many changes elsewhere can reach them." limits="Five or more imports from this project. Normal for a file that puts the program together.">
            <ShowMore items={found.using}>{row((file) => `Imports ${plural(file.out_degree, "file")}`)}</ShowMore>
          </Insight>
          <Insight title="Source files without connections" count={found.alone.length} none="Every source file is connected to another one." why="Nothing in the graph explains what they are for, so they are easy to miss." limits="This does not mean unused. Scripts, tests, settings and files that a framework loads by name are often here.">
            <ShowMore items={found.alone}>{row((file) => plural(file.lines_of_code, "line"))}</ShowMore>
          </Insight>
          <Insight title="Long source files" count={found.long.length} none={`No source file has more than ${LONG_FILE} lines.`} why="They take long to read and may do several jobs." limits={`More than ${LONG_FILE} lines with text. Long is not the same as bad.`}>
            <ShowMore items={found.long}>{row((file) => plural(file.lines_of_code, "line"))}</ShowMore>
          </Insight>
          <Insight title="Imports that were not found" count={found.unresolved.length} none="Every import of a file in this project was found." why="The file may be missing, or made only during a build. Its connection is missing in the graph." limits="Only imports that start with a dot are listed. Others can be packages from outside.">
            <ShowMore items={found.unresolved}>{(file) => (
              <FileRow key={file.id} id={file.id} path={file.path} line={file.import_lines?.[file.unresolved_dependencies[0]]} connected={file.in_degree + file.out_degree > 0} note={file.unresolved_dependencies.map((name) => `${name}${file.import_lines?.[name] ? ` (line ${file.import_lines[name]})` : ""}`).join(", ")} />
            )}</ShowMore>
          </Insight>
          <Insight title="Files that could not be read" count={found.unread.length} none="Every source file could be read." why="Their imports and functions are missing everywhere in Unfold." limits="Newer or unusual syntax can cause this too, not only a mistake in the file.">
            <ShowMore items={found.unread}>{row((file) => file.parse_error ?? "")}</ShowMore>
          </Insight>
        </div>
      </div>
    </div>
  );
}

function Insight({ title, count, none, why, limits, children }: { title: string; count: number; none: string; why: string; limits: string; children: ReactNode }) {
  if (!count) return <Section title={title}><p className="py-1 text-secondary">{none}</p></Section>;
  return (
    <Section title={`${title} (${count.toLocaleString("en")})`} note={why}>
      {children}
      <p className="mt-2 text-[12px] text-secondary"><span className="font-medium text-text">Keep in mind:</span> {limits}</p>
    </Section>
  );
}

function LoopRow({ loop, files, edges }: { loop: Loop; files: Map<string, FileRecord>; edges: GraphPayload["edges"] }) {
  const { inGraph, openSource } = useFileActions();
  const [first, last] = [loop.files[0], loop.files[loop.files.length - 1]];
  return (
    <li className="flex items-start gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-1.5">
          {[...loop.files, first].map((id, index) => (
            <span key={index} className="inline-flex min-w-0 items-center gap-1.5">
              {index ? <span aria-label="imports" role="img" className="text-muted">→</span> : null}
              <button type="button" title={`Open ${files.get(id)?.path}`} onClick={() => openSource(id)} className="min-h-6 cursor-pointer text-left hover:underline"><PathText path={files.get(id)?.path ?? id} /></button>
            </span>
          ))}
        </span>
        <span className="flex flex-wrap gap-x-1.5">
          {loop.files.map((id, index) => {
            const next = loop.files[(index + 1) % loop.files.length];
            const edge = edges.find((item) => item.source === id && item.target === next && item.data?.relationship === "imports");
            return <EvidenceLink key={id} from={{ id, path: files.get(id)?.path ?? id }} evidence={edge?.data} />;
          })}
        </span>
        {loop.size > loop.files.length ? <span className="text-[12px] text-secondary">One loop of a group of {loop.size} files that all reach each other.</span> : null}
      </div>
      <Button size="sm" variant="accent" title="Shows the way from the first file to the last. The last one imports the first again." onClick={() => inGraph({ fileId: first, section: "trace", from: first, to: last, anyDirection: false })}><Route size={14} /> Show in graph</Button>
    </li>
  );
}

function PartRow({ link, files }: { link: PartLink; files: Map<string, FileRecord> }) {
  return (
    <li>
      <details className="py-1">
        <summary className="min-h-6 cursor-pointer rounded-control hover:bg-surface-hover">
          <span className="break-all font-mono text-[12px] text-text">{partName(link.from)} <span aria-label="imports from" role="img">→</span> {partName(link.to)}</span>
          <span className="ml-2 text-[12px] text-secondary">{plural(link.edges.length, "import")}</span>
          {link.mutual ? <span className="ml-2"><Badge tone="info">Both directions</Badge></span> : null}
        </summary>
        <div className="pl-4">
          <ShowMore items={link.edges} first={8} label={`Imports from ${partName(link.from)} to ${partName(link.to)}`}>
            {(edge) => <ConnectionRow key={edge.id} from={{ id: edge.source, path: files.get(edge.source)?.path ?? edge.source }} to={{ id: edge.target, path: files.get(edge.target)?.path ?? edge.target }} evidence={edge.data} />}
          </ShowMore>
        </div>
      </details>
    </li>
  );
}
