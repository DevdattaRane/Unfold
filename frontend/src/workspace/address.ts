export type GraphMode = "files" | "overview" | "symbols";
export type Panel = "details" | "source" | "chat";

export interface Place {
  fileId: string | null;
  /** null when the panel on the right is closed. */
  panel: Panel | null;
  /** null when the address does not say; the project's size then decides. */
  mode: GraphMode | null;
}

const PANELS: readonly string[] = ["details", "source", "chat"];
const MODES: readonly string[] = ["files", "overview", "symbols"];

/** Reads the open file, panel and graph view from the address, for example ?file=main-py-1a2b&panel=source. */
export function readPlace(params: URLSearchParams): Place {
  const fileId = params.get("file") || null;
  const panel = params.get("panel") ?? "";
  const mode = params.get("view") ?? "";
  return {
    fileId,
    panel: PANELS.includes(panel) ? (panel as Panel) : fileId ? "details" : null,
    mode: MODES.includes(mode) ? (mode as GraphMode) : null,
  };
}

/** The address after a change. Parameters that are not named in the change stay as they are. */
export function writePlace(params: URLSearchParams, change: Partial<Place>): URLSearchParams {
  const place = { ...readPlace(params), ...change };
  if (change.fileId && !change.panel) place.panel ??= "details";
  if (change.panel === null) place.fileId = null;
  // Without a file only the chat has something to show.
  if (change.fileId === null && place.panel !== "chat") place.panel = null;
  const next = new URLSearchParams(params);
  const set = (name: string, value: string | null) => (value ? next.set(name, value) : next.delete(name));
  set("file", place.fileId);
  set("panel", place.fileId && place.panel === "details" ? null : place.panel);
  set("view", place.mode);
  return next;
}
