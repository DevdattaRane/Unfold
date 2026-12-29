import type { ReactNode } from "react";
import { useWorkspace } from "../../workspace/useWorkspace";
import { SegmentedControl } from "../ui/SegmentedControl";

export type Scope = "all" | "focus" | "impact" | "trace";

const FOCUS_STEPS = [{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }] as const;
const IMPACT_STEPS = [...FOCUS_STEPS, { value: "all", label: "All" }] as const;

/** What the graph shows: the whole project, or the files around one of them. Always there, so the graph does not jump. */
export function ScopeBar({ scope, selected, symbols, children }: {
  scope: Scope;
  selected: boolean;
  symbols: boolean;
  /** What is shown now, in words. */
  children: ReactNode;
}) {
  const { focus, depth, section, show } = useWorkspace();
  const options: { value: Scope; label: string }[] = [
    { value: "all", label: "Whole project" },
    { value: "focus", label: "Focus" },
    ...(symbols ? [] : [{ value: "impact" as const, label: "Impact" }]),
    ...(scope === "trace" ? [{ value: "trace" as const, label: "Path" }] : []),
  ];
  const plain = section === "impact" || section === "trace" ? "relations" as const : section;
  function choose(next: Scope) {
    if (next === "impact") show({ section: "impact", focus: null, from: null, to: null });
    else if (next !== "trace") show({ section: plain, focus: next === "focus" ? focus ?? 1 : null, from: null, to: null });
  }
  return (
    <div data-guide-target="graph-scope" className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-surface px-3 py-1 text-[12px]">
      {selected || scope === "trace" ? <SegmentedControl label="Show" options={options} value={scope} onChange={choose} /> : null}
      {scope === "focus" || scope === "impact" ? (
        <div className="flex items-center gap-1.5">
          <span className="text-secondary">Steps</span>
          {scope === "focus"
            ? <SegmentedControl label="Steps to follow" options={FOCUS_STEPS} value={String(focus) as "1"} onChange={(value) => show({ focus: Number(value) })} />
            : <SegmentedControl label="Steps to follow" options={IMPACT_STEPS} value={depth ? String(depth) as "1" : "all"} onChange={(value) => show({ depth: value === "all" ? null : Number(value) })} />}
        </div>
      ) : null}
      {children}
    </div>
  );
}
