import { fullName, githubUrl, revisionOf } from "../services/repository.ts";
import { plural } from "../services/text.ts";
import type { AnalysisOverview, FileRecord, Repository } from "../types/index.ts";
import { LONG_FILE, type Insights } from "./insights.ts";

/** What every export has to say about how far it can be trusted. */
export const LIMITS = [
  "The code was read, not run. Imports by a computed name are missing.",
  "Only imports in Python, JavaScript and TypeScript are followed.",
];

const MOST = 25;
const code = (text: string) => `\`${text.replaceAll("`", "'").replace(/\s+/g, " ")}\``;
/** Text from the project must not become a heading, link, image or HTML in the report. */
const plain = (text: string) => text.replace(/\s+/g, " ").replace(/[\\`*_[\]<>#|!]/g, "\\$&");

function list<T>(items: T[], line: (item: T) => string, none: string): string[] {
  if (!items.length) return [none];
  const lines = items.slice(0, MOST).map((item) => `- ${line(item)}`);
  return items.length > MOST ? [...lines, `- and ${items.length - MOST} more`] : lines;
}

/** The project in one Markdown file, made only from the analysis. */
export function markdownReport(repo: Repository, analysis: AnalysisOverview, files: FileRecord[], insights: Insights, now = new Date()): string {
  const byId = new Map(files.map((file) => [file.id, file.path]));
  const url = githubUrl(repo);
  const languages = Object.entries(analysis.languages).sort((a, b) => b[1] - a[1]).map(([name, count]) => `${plain(name)} (${count})`);
  const read = files.filter((file) => file.analyzed && !file.parse_error).length;
  return [
    `# Architecture of ${plain(fullName(repo))}`,
    "",
    `- Version: ${plain(revisionOf(repo))}${repo.commit ? `, commit ${code(repo.commit)}` : ""}`,
    ...(url ? [`- Source: <${url}>`] : []),
    `- Analyzed: ${repo.analyzed_at ? repo.analyzed_at.slice(0, 10) : "date unknown"}`,
    `- Report made by Unfold: ${now.toISOString().slice(0, 10)}`,
    "",
    ...(analysis.description ? [`> ${plain(analysis.description.text)}`, "", `From ${code(analysis.description.path)}`, ""] : []),
    "## Size",
    "",
    `${plural(files.length, "file")}, ${read} read for imports, ${plural(analysis.stats.edgeCount, "connection")} between them.`,
    ...(languages.length ? ["", `Languages by number of files: ${languages.join(", ")}.`] : []),
    "",
    "## Technologies",
    "",
    ...list([...analysis.frameworks, ...analysis.libraries], plain, "None that Unfold knows."),
    "",
    "## Entry points",
    "",
    ...list(analysis.entry_points, (entry) => `${code(entry.path)}: ${plain(entry.reason)} (${entry.confidence === "confirmed" ? "confirmed" : "likely"})`, "None found."),
    "",
    "## Imports between the parts",
    "",
    ...list(insights.parts, (link) => `${code(link.from)} → ${code(link.to)}: ${plural(link.edges.length, "import")}${link.mutual ? ", in both directions" : ""}`, "No part imports from another one."),
    "",
    "## Import loops",
    "",
    ...list(insights.loops, (loop) => `${plural(loop.size, "file")}, for example ${[...loop.files, loop.files[0]].map((id) => code(byId.get(id) ?? id)).join(" → ")}`, "None found."),
    "",
    "## Files that many others use",
    "",
    ...list(insights.used, (file) => `${code(file.path)}: used by ${file.in_degree}`, "None."),
    "",
    "## Source files without connections",
    "",
    "This does not mean that they are unused.",
    "",
    ...list(insights.alone, (file) => code(file.path), "None."),
    "",
    `## Source files with more than ${LONG_FILE} lines`,
    "",
    ...list(insights.long, (file) => `${code(file.path)}: ${plural(file.lines_of_code, "line")}`, "None."),
    "",
    "## What is missing",
    "",
    ...LIMITS.map((limit) => `- ${limit}`),
    ...(repo.warning ? [`- ${plain(repo.warning)}`] : []),
    `- ${plural(insights.unread.length, "file")} could not be parsed.`,
    `- ${plural(insights.unresolved.length, "file")} ${insights.unresolved.length === 1 ? "imports" : "import"} something that was not found in the project.`,
    "",
  ].join("\n");
}
