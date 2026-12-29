import {
  Boxes,
  FileCode,
  FileJson,
  Layout,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Server,
  Settings,
  Workflow,
} from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { categoryColor } from "./categoryColor";

const ICONS: Record<string, typeof Puzzle> = {
  Component: Puzzle,
  Page: Layout,
  Store: Boxes,
  API: Server,
  Utility: Workflow,
  Schema: FileJson,
  Config: Settings,
  File: FileCode,
};

export function TypeFilters({
  counts,
  collapsed,
  onToggle,
}: {
  counts: Record<string, number>;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const hidden = useAppStore((s) => s.hiddenCategories);
  const toggle = useAppStore((s) => s.toggleCategory);
  const reset = useAppStore((s) => s.resetFilters);
  const categories = Object.keys(counts).sort();

  return (
    <div className="pointer-events-auto relative flex min-h-9 w-[220px] flex-col">
      <div
        aria-hidden={collapsed}
        className={`flex min-h-0 flex-col overflow-hidden transition-[max-height] duration-200 ease-in-out ${
          collapsed ? "max-h-0" : "max-h-[min(70vh,500px)]"
        }`}
      >
        <aside
          inert={collapsed}
          className={`min-h-0 w-[220px] overflow-y-auto rounded-card border border-border bg-surface p-3 shadow-floating transition-transform duration-200 ease-in-out ${
            collapsed ? "-translate-x-[232px]" : "translate-x-0"
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-text">Type filters</h2>
            <div className="flex shrink-0 items-center">
              <Button variant="accent" size="sm" onClick={reset}>Show all</Button>
              <IconButton label="Collapse type filters" onClick={onToggle}>
                <PanelLeftClose size={14} />
              </IconButton>
            </div>
          </div>
          <div className="space-y-1">
            {categories.map((category) => {
              const Icon = ICONS[category] ?? FileCode;
              const on = !hidden.includes(category);
              return (
                <label
                  key={category}
                  className="flex cursor-pointer items-center gap-2 rounded-control px-1.5 py-1.5 hover:bg-surface-hover"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-control border border-border bg-surface-raised">
                    <Icon size={13} color={categoryColor(category)} />
                  </span>
                  <span className="flex-1 text-[12px] text-text">{category}</span>
                  <span className="text-[11px] text-muted">{counts[category]}</span>
                  <input type="checkbox" checked={on} onChange={() => toggle(category)} className="accent-accent" />
                </label>
              );
            })}
          </div>
        </aside>
      </div>
      {collapsed ? (
        <span className="absolute left-0 top-0 rounded-control border border-border bg-surface shadow-floating">
          <IconButton label="Expand type filters" onClick={onToggle}>
            <PanelLeftOpen size={14} />
          </IconButton>
        </span>
      ) : null}
    </div>
  );
}
