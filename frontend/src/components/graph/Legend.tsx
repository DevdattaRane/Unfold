import { Info } from "lucide-react";
import type { GraphPayload } from "../../types";
import { Popover } from "../ui/Popover";
import { CategoryIcon } from "./CategoryIcon";

export function Legend({ symbols, types, stats, visibleNodes, visibleEdges }: {
  symbols: boolean;
  types: string[];
  stats: GraphPayload["stats"];
  visibleNodes: number;
  visibleEdges: number;
}) {
  const numbers: [string, string, string?][] = [
    [symbols ? "Functions and classes" : "Files", String(stats.nodeCount)],
    ["Connections", String(stats.edgeCount)],
    [symbols ? "Shown" : "Files shown", String(visibleNodes)],
    ["Connections shown", String(visibleEdges)],
    ["Density", stats.density.toFixed(3), "Share of all possible connections that exist"],
  ];
  if (!symbols) numbers.push(["External imports", String(stats.externalDependencies), "Imports of packages outside this repository"]);
  return (
    <Popover label="Legend and numbers" text="Legend" icon={<Info size={14} />}>
      <div className="space-y-3">
        <section>
          <h2 className="mb-1 font-semibold">Arrows</h2>
          <p className="mb-1.5 text-secondary">{symbols ? "A → B: A uses or contains B." : "A → B: A imports B."}</p>
          <ul className="space-y-1">
            <Line className="edge-out">Used by the selected {symbols ? "item" : "file"}</Line>
            <Line className="edge-in">Uses the selected {symbols ? "item" : "file"}, or impact</Line>
            {symbols ? <Line dash="2 3">contains</Line> : null}
            {symbols ? <Line dash="6 4">extends</Line> : null}
          </ul>
        </section>
        {symbols ? null : (
          <section>
            <h2 className="mb-1 font-semibold">How sure it is</h2>
            <ul className="space-y-1">
              <Line>Found in the code. Click the arrow to open its line</Line>
              <Line dash="6 4">Inferred: the line is there, but its target is a guess</Line>
            </ul>
            <p className="mt-1 text-secondary">Imports whose file was not found have no arrow. Insights lists them.</p>
          </section>
        )}
        <section>
          <h2 className="mb-1 font-semibold">Types</h2>
          <ul className="grid grid-cols-2 gap-1">
            {types.map((type) => {
              return <li key={type} className="flex items-center gap-1.5"><CategoryIcon category={type} /> {type}</li>;
            })}
          </ul>
        </section>
        <section>
          <h2 className="mb-1 font-semibold">Numbers</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-0.5">
            {numbers.map(([label, value, hint]) => (
              <div key={label} className="contents">
                <dt className="text-secondary" title={hint}>{label}</dt>
                <dd className="text-right tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Popover>
  );
}

function Line({ className = "", dash, children }: { className?: string; dash?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <svg width="28" height="8" aria-hidden="true" className={className}>
        <path className="react-flow__edge-path" d="M0 4H28" fill="none" strokeDasharray={dash} />
      </svg>
      <span>{children}</span>
    </li>
  );
}
