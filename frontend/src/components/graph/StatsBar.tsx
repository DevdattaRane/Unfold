import type { GraphPayload } from "../../types";

export function StatsBar({
  stats,
  visibleNodes,
  visibleEdges,
  scope,
}: {
  stats: GraphPayload["stats"];
  visibleNodes: number;
  visibleEdges: number;
  scope: string;
}) {
  const items = [
    ["Nodes", String(stats.nodeCount)],
    ["Edges", String(stats.edgeCount)],
    ["Density", stats.density.toFixed(3)],
    ["Scope", scope],
    ["Visible nodes", String(visibleNodes)],
    ["Visible edges", String(visibleEdges)],
    ["Internal", String(stats.internalDependencies)],
    ["External", String(stats.externalDependencies)],
  ];
  return (
    <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-card border border-border bg-surface px-4 py-1.5 text-[11px] shadow-floating">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="flex items-center gap-1.5"
          title={label === "Internal"
            ? "Imports resolved to files inside this repository"
            : label === "External"
              ? "Imports resolved outside this repository"
              : label === "Density"
                ? "Ratio of observed edges to possible graph connections"
                : undefined}
        >
          <span className="text-muted">{label}</span>
          <span className="tabular-nums text-text">{value}</span>
        </div>
      ))}
    </div>
  );
}
