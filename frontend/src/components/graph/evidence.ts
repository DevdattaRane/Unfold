import type { Evidence } from "../../types/index.ts";

const REASONS: Record<string, string> = {
  "class-name": "A class with this name is in that file, but the file is not imported. It can be another class.",
  alias: "No configuration explains “@/”. Unfold took the usual source folder.",
  "package-entry": "The start file that package.json names is not in this project. Unfold took the usual source file.",
  "several-matches": "More than one file fits this import. Unfold took the one Python would most likely find first.",
};

/** Why the target of a connection is only a guess, or null when the code names it. See docs/evidence.md. */
export function whyInferred(data: Partial<Evidence> | undefined): string | null {
  if (data?.inferred) return REASONS[data.inferred] ?? "The target is a guess.";
  // Before lines were kept, every parent class was found by its name alone.
  return data?.relationship === "extends" && !data.line ? REASONS["class-name"] : null;
}
