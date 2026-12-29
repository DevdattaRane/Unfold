/** With more parts than this the map is too small to read. */
const MOST = 18;

interface File {
  id: string;
  path: string;
}

/** A folder, or with a star only the files directly in it. "." is the top folder. */
export const partName = (part: string) => (part === "." ? "Top folder" : part);
export const folderOf = (part: string) => (part === "." ? "" : part.replace(/\/\*$/, ""));

function split(files: File[], folder: string): Map<string, File[]> {
  const start = folder ? `${folder}/` : "";
  const parts = new Map<string, File[]>();
  for (const file of files) {
    const [first, ...rest] = file.path.slice(start.length).split("/");
    const part = rest.length ? start + first : folder ? `${folder}/*` : ".";
    const list = parts.get(part);
    if (list) list.push(file);
    else parts.set(part, [file]);
  }
  return parts;
}

/**
 * The folders that explain a project best: the ones at its top, or in one folder, and the insides of the large ones.
 * Many projects have only "backend" and "frontend" at the top, which import nothing from each other.
 */
export function partsOf<T extends File>(files: T[], inside = ""): Map<string, T[]> {
  const members = inside ? files.filter((file) => file.path.startsWith(`${inside}/`)) : files;
  const parts = split(members, inside);
  for (;;) {
    const next = [...parts]
      .filter(([part, list]) => part !== "." && !part.endsWith("/*") && (parts.size === 1 || list.length > members.length / 6))
      .sort((a, b) => b[1].length - a[1].length)
      .map(([part, list]) => ({ part, inner: split(list, part) }))
      // A folder with files only has no insides to show.
      .find(({ part, inner }) => !(inner.size === 1 && inner.has(`${part}/*`)) && (parts.size === 1 || parts.size - 1 + inner.size <= MOST));
    if (!next) break;
    parts.delete(next.part);
    for (const [part, list] of next.inner) parts.set(part, list);
  }
  return parts as Map<string, T[]>;
}

/** Per file, the part it belongs to. */
export function partIndex(parts: Map<string, File[]>): Record<string, string> {
  return Object.fromEntries([...parts].flatMap(([part, files]) => files.map((file) => [file.id, part])));
}
