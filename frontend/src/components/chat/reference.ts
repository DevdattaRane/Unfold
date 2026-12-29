export interface FileReference {
  id: string;
  path: string;
  line?: number;
}

/**
 * The file that a piece of an answer names, such as "src/app.py:12". "unknown" means that it looks like a file,
 * but this project has none with that name. null means that it is something else.
 */
export function fileReference(text: string, files: Map<string, string>): FileReference | "unknown" | null {
  const [, name, line] = /^(?:\.\/)?(.+?)(?:(?::|#L)(\d+)(?:-L?\d+)?)?$/.exec(text) ?? [];
  if (!name) return null;
  const id = files.get(name);
  if (id) return { id, path: name, line: line ? Number(line) : undefined };
  if (!/^[\w@.[\]()-]+(\/[\w@.[\]()-]+)+\.\w{1,6}$/.test(name)) return null;
  // Answers often leave out the first folders. That is fine while only one file fits.
  const fits = [...files.keys()].filter((path) => path.endsWith(`/${name}`));
  return fits.length === 1 ? { id: files.get(fits[0])!, path: fits[0], line: line ? Number(line) : undefined } : "unknown";
}
