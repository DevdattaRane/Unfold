import { LIMITS } from "../../insights/report.ts";
import { fullName, githubUrl, revisionOf } from "../../services/repository.ts";
import type { Repository } from "../../types/index.ts";

export interface ExportNode {
  id: string;
  name: string;
  path: string;
  type: string;
  lines: number;
  x: number;
  y: number;
  selected: boolean;
}
export interface ExportEdge {
  from: string;
  to: string;
  relation: string;
  /** The text of the import. */
  spec?: string;
  /** The line of source that proves it. */
  sourceLine?: number;
  /** Why the target is a guess. */
  inferred?: string;
  /** The line as SVG path data. */
  line: string;
  color: string;
  dash?: string;
}
/** The graph as it is shown now. */
export interface ExportGraph {
  view: string;
  /** What an arrow means. */
  arrows: string;
  filters: string[];
  down: boolean;
  nodeWidth: number;
  nodeHeight: number;
  /** The names of the columns. */
  headings: { x: number; text: string }[];
  nodes: ExportNode[];
  edges: ExportEdge[];
}
export interface Colors {
  background: string;
  surface: string;
  border: string;
  text: string;
  secondary: string;
  accent: string;
  /** Color of a file type. */
  type: (type: string) => string;
}

function about(repo: Repository, graph: ExportGraph) {
  return {
    project: fullName(repo),
    version: revisionOf(repo),
    commit: repo.commit ?? null,
    source: githubUrl(repo),
    analyzed_at: repo.analyzed_at ?? null,
    view: graph.view,
    arrows: graph.arrows,
    filters: graph.filters,
    limitations: [...LIMITS, ...(repo.warning ? [repo.warning] : [])],
  };
}

function headline(repo: Repository, graph: ExportGraph): string[] {
  const info = about(repo, graph);
  return [
    `${info.project} · ${info.version}`,
    `${info.view} · ${info.filters.length ? `Filters: ${info.filters.join("; ")}` : "No filters"} · ${info.analyzed_at ? `Analyzed ${info.analyzed_at.slice(0, 10)}` : "Date of the analysis unknown"}`,
  ];
}

/** A name for the file, such as unfold-7fd1a60-graph.svg */
export function exportName(repo: Repository, what: string, extension: string) {
  const slug = repo.name.replace(/[^\w.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "project";
  return `${[slug, repo.commit?.slice(0, 7), what].filter(Boolean).join("-")}.${extension}`;
}

export function toJson(repo: Repository, graph: ExportGraph): string {
  return JSON.stringify({
    ...about(repo, graph),
    nodes: graph.nodes.map(({ id, name, path, type, lines, x, y }) => ({ id, name, path, type, lines, x: Math.round(x), y: Math.round(y) })),
    edges: graph.edges.map(({ from, to, relation, spec, sourceLine, inferred }) => ({ from, to, relation, spec, line: sourceLine, inferred })),
  }, null, 2);
}

/** Mermaid reads # as the start of a character code and cannot have quotes in a text. */
const mermaidText = (text: string) => text.replace(/[#"<>`]/g, (sign) => `#${sign.codePointAt(0)};`).replace(/\s+/g, " ");

export function toMermaid(repo: Repository, graph: ExportGraph): string {
  const names = new Map(graph.nodes.map((node, index) => [node.id, `n${index}`]));
  // A brace after %% would start a setting instead of a remark.
  const remarks = [...headline(repo, graph), graph.arrows, ...about(repo, graph).limitations].map((line) => `%% ${line.replace(/[{}]/g, "").replace(/\s+/g, " ")}`);
  return [
    `flowchart ${graph.down ? "TB" : "LR"}`,
    ...remarks,
    ...graph.nodes.map((node) => `  ${names.get(node.id)}["${mermaidText(node.path.endsWith(node.name) ? node.path : `${node.name} · ${node.path}`)}"]`),
    ...graph.edges.map((edge) => `  ${names.get(edge.from)} ${edge.relation === "imports" && !edge.inferred ? "-->" : `-. ${mermaidText(edge.relation)}${edge.inferred ? ", inferred" : ""} .->`} ${names.get(edge.to)}`),
    "",
  ].join("\n");
}

const xml = (text: string) => text
  // XML has no way to write these signs, and one of them makes the whole picture unreadable.
  // oxlint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
  .replace(/[&<>"]/g, (sign) => `&#${sign.codePointAt(0)};`);
const shorten = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

function wrap(text: string, most: number): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > most) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

const MARGIN = 32;
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

export function toSvg(repo: Repository, graph: ExportGraph, colors: Colors): { svg: string; width: number; height: number } {
  const { nodes, edges, nodeWidth, nodeHeight } = graph;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of nodes) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + nodeWidth);
    bottom = Math.max(bottom, y + nodeHeight);
  }
  if (graph.headings.length) top -= 28;
  // Lines that go backwards leave the area of the files a little.
  const width = Math.ceil(Math.max(720, right - left + MARGIN * 2));
  // In a wide picture the title would be too small to read.
  const size = 13 * Math.min(4, Math.max(1, width / 1400));
  const most = Math.floor((width - MARGIN * 2) / (size * 0.56));
  const [title, ...rest] = headline(repo, graph);
  const head = rest.flatMap((line) => wrap(line, most));
  const foot = [graph.arrows, ...about(repo, graph).limitations].flatMap((line) => wrap(line, most));
  const row = size * 1.5;
  const graphTop = MARGIN + row * (head.length + 1.5) + MARGIN;
  const graphBottom = graphTop + bottom - top + MARGIN;
  const height = Math.ceil(graphBottom + row * foot.length + MARGIN);
  const markers = [...new Set(edges.map((edge) => edge.color))];
  const text = (line: string, y: number, more = "") => `<text x="${MARGIN}" y="${y.toFixed(1)}" font-size="${size.toFixed(1)}" fill="${colors.secondary}"${more}>${xml(line)}</text>`;

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">`,
    `<title>${xml(title)}</title>`,
    "<defs>",
    ...markers.map((color, index) => `<marker id="arrow${index}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 1L9 5L0 9z" fill="${color}"/></marker>`),
    "</defs>",
    `<rect width="100%" height="100%" fill="${colors.background}"/>`,
    `<text x="${MARGIN}" y="${(MARGIN + size).toFixed(1)}" font-size="${(size * 1.3).toFixed(1)}" font-weight="600" fill="${colors.text}">${xml(title)}</text>`,
    ...head.map((line, index) => text(line, MARGIN + size + row * (index + 1.2))),
    `<g transform="translate(${MARGIN - left} ${graphTop - top})">`,
    ...edges.map((edge) => `<path d="${edge.line}" fill="none" stroke="${edge.color}" stroke-width="1.3"${edge.dash ? ` stroke-dasharray="${edge.dash}"` : ""} marker-end="url(#arrow${markers.indexOf(edge.color)})"/>`),
    ...graph.headings.map(({ x, text }) => `<text x="${x}" y="${top + 13}" font-size="12" font-weight="500" fill="${colors.secondary}">${xml(text)}</text>`),
    ...nodes.flatMap((node) => [
      `<g transform="translate(${node.x} ${node.y})"><title>${xml(node.path)}</title>`,
      `<rect width="${nodeWidth}" height="${nodeHeight}" rx="6" fill="${colors.surface}" stroke="${node.selected ? colors.accent : colors.border}" stroke-width="${node.selected ? 2 : 1}"/>`,
      `<rect x="8" y="10" width="4" height="${nodeHeight - 20}" rx="2" fill="${colors.type(node.type)}"/>`,
      ...(nodeHeight < 48 ? [`<text x="20" y="${nodeHeight / 2 + 4.5}" font-size="13" fill="${colors.secondary}"><tspan font-weight="500" fill="${colors.text}">${xml(shorten(node.name, 26))}</tspan> ${xml(node.name.length < 20 ? shorten(node.path.split("/").at(-2) ?? "", 26 - node.name.length) : "")}</text>`, "</g>"] : [
      `<text x="20" y="20" font-size="13" font-weight="500" fill="${colors.text}">${xml(shorten(node.name, 24))}</text>`,
      `<text x="20" y="36" font-size="11" fill="${colors.secondary}">${xml(shorten(node.path.endsWith(node.name) ? node.path.split("/").slice(-3, -1).join("/") || "Top folder" : node.path, 30))}</text>`,
      "</g>",
      ]),
    ]),
    "</g>",
    ...foot.map((line, index) => text(line, graphBottom + row * (index + 0.8))),
    "</svg>",
  ].join("\n");
  return { svg, width, height };
}

/** Browsers cannot draw larger pictures than this. */
const LONGEST = 8000;
const PIXELS = 40_000_000;

/** Twice the size for sharp text, or less when the picture would become too large. */
export const pngScale = (width: number, height: number) => Math.min(2, LONGEST / width, LONGEST / height, Math.sqrt(PIXELS / (width * height)));
