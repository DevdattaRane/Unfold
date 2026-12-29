export type GraphMode = "files" | "overview" | "symbols";
export type Panel = "details" | "source" | "chat";
export type Section = "relations" | "symbols" | "impact" | "trace" | "about";

export interface Place {
  fileId: string | null;
  /** The file that the graph and the lists are about, while the source of another one is open as evidence. */
  subject: string | null;
  /** null when the panel on the right is closed. */
  panel: Panel | null;
  /** The line of the source to show. */
  line: number | null;
  /** The source covers the page instead of standing beside it. */
  full: boolean;
  /** null when the address does not say; the project's size then decides. */
  mode: GraphMode | null;
  /** The part of the file panel that is open. */
  section: Section;
  /** Show only the files within this many steps of the open file. */
  focus: number | null;
  /** How many steps the impact list follows, or null for all. */
  depth: number | null;
  /** The two ends of a traced path. */
  from: string | null;
  to: string | null;
  /** Trace connections in any direction, not only from a file to what it imports. */
  anyDirection: boolean;
  /** The folder whose insides the folder map shows, or null for the whole project. */
  inside: string | null;
  /** The part that is selected on the folder map. */
  folder: string | null;
  /** The part that it uses, or that uses it. Their imports are listed. */
  uses: string | null;
  usedBy: string | null;
}

const PANELS: readonly string[] = ["details", "source", "chat"];
const MODES: readonly string[] = ["files", "overview", "symbols"];
const SECTIONS: readonly string[] = ["relations", "symbols", "impact", "trace", "about"];
const CLOSED = "none";

function readLine(value: string | null) {
  return value && /^[1-9]\d{0,6}$/.test(value) ? Number(value) : null;
}

function readSteps(value: string | null) {
  return value && /^[1-3]$/.test(value) ? Number(value) : null;
}

/** Reads the open file, panel and graph view from the address, for example ?file=main-py-1a2b&panel=source. */
export function readPlace(params: URLSearchParams): Place {
  const fileId = params.get("file") || null;
  const panel = params.get("panel") ?? "";
  const mode = params.get("view") ?? "";
  const section = params.get("tab") ?? "";
  const subject = params.get("of");
  return {
    fileId,
    subject: fileId && subject !== fileId ? subject || null : null,
    panel: PANELS.includes(panel) ? (panel as Panel) : fileId && panel !== CLOSED ? "details" : null,
    line: readLine(params.get("line")),
    full: params.get("full") === "1" && panel === "source" && Boolean(fileId),
    mode: MODES.includes(mode) ? (mode as GraphMode) : null,
    section: SECTIONS.includes(section) ? (section as Section) : "relations",
    focus: readSteps(params.get("focus")),
    depth: readSteps(params.get("depth")),
    from: params.get("from") || null,
    to: params.get("to") || null,
    anyDirection: params.get("any") === "1",
    inside: params.get("inside") || null,
    folder: params.get("folder") || null,
    uses: params.get("uses") || null,
    usedBy: params.get("usedBy") || null,
  };
}

/** The address after a change. Parameters that are not named in the change stay as they are. */
export function writePlace(params: URLSearchParams, change: Partial<Place>): URLSearchParams {
  const place = { ...readPlace(params), ...change };
  if (change.fileId && change.panel === undefined) place.panel ??= "details";
  // A line belongs to one file.
  if (change.fileId !== undefined && change.line === undefined) place.line = null;
  if (change.fileId !== undefined && change.subject === undefined) place.subject = null;
  // Leaving the evidence leads back to what it was about.
  if (place.subject && change.fileId === undefined && (change.panel === null || change.panel === "details")) Object.assign(place, { fileId: place.subject, subject: null, line: null });
  // A graph of one file needs that file, so closing the panel then only gives the room back.
  const keepsFile = Boolean(place.focus || place.section === "impact" || (place.section === "trace" && place.from && place.to));
  if (change.panel === null && !keepsFile) place.fileId = null;
  // Without a file only the chat has something to show.
  if (change.fileId === null && place.panel !== "chat") place.panel = null;
  if (!place.fileId) Object.assign(place, { subject: null, line: null, section: "relations", focus: null, depth: null, from: null, to: null, anyDirection: false });
  // Another part has other connections, and another map other parts.
  if (change.inside !== undefined && change.folder === undefined) place.folder = null;
  if (change.inside !== undefined || change.folder !== undefined) Object.assign(place, { uses: change.uses ?? null, usedBy: change.usedBy ?? null });
  if (change.uses) place.usedBy = null;
  if (change.usedBy) place.uses = null;
  const next = new URLSearchParams(params);
  const set = (name: string, value: string | null) => (value ? next.set(name, value) : next.delete(name));
  set("file", place.fileId);
  set("of", place.subject === place.fileId ? null : place.subject);
  set("panel", !place.fileId ? place.panel : place.panel === "details" ? null : place.panel ?? CLOSED);
  set("line", place.line ? String(place.line) : null);
  set("full", place.full && place.fileId && place.panel === "source" ? "1" : null);
  set("view", place.mode);
  set("tab", place.section === "relations" ? null : place.section);
  set("focus", place.focus ? String(place.focus) : null);
  set("depth", place.depth ? String(place.depth) : null);
  set("from", place.from);
  set("to", place.to);
  set("any", place.anyDirection ? "1" : null);
  set("inside", place.inside);
  set("folder", place.folder);
  set("uses", place.folder && place.uses);
  set("usedBy", place.folder && place.usedBy);
  return next;
}
