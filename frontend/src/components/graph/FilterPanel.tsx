import { ListFilter } from "lucide-react";
import { NO_FILTERS, useAppStore } from "../../store/useAppStore";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Popover } from "../ui/Popover";
import { CategoryIcon } from "./CategoryIcon";

export function FilterPanel({ symbols, types, relations, hubCount, unconnectedCount, showUnconnected, active }: {
  symbols: boolean;
  /** How many files or symbols each type has. */
  types: Record<string, number>;
  relations: Record<string, number>;
  hubCount: number;
  unconnectedCount: number;
  showUnconnected: boolean;
  active: number;
}) {
  const filters = useAppStore((state) => state.filters);
  const setFilters = useAppStore((state) => state.setFilters);
  const things = symbols ? "functions and classes" : "files";
  const flip = (list: string[], item: string) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]);

  return (
    <Popover label="Filters" text={active ? `Filters (${active})` : "Filters"} icon={<ListFilter size={14} />} active={active > 0}>
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block font-semibold">Path contains</span>
          <Input value={filters.path} onChange={(event) => setFilters({ path: event.target.value })} placeholder="For example backend/" />
        </label>
        <Choices title="Types">
          {Object.keys(types).sort().map((type) => {
            return (
              <Choice key={type} checked={!filters.hiddenTypes.includes(type)} count={types[type]} onChange={() => setFilters({ hiddenTypes: flip(filters.hiddenTypes, type) })}>
                <CategoryIcon category={type} /> {type}
              </Choice>
            );
          })}
        </Choices>
        {Object.keys(relations).length > 1 ? (
          <Choices title="Connections">
            {Object.keys(relations).sort().map((relation) => (
              <Choice key={relation} checked={!filters.hiddenRelations.includes(relation)} count={relations[relation]} onChange={() => setFilters({ hiddenRelations: flip(filters.hiddenRelations, relation) })}>
                {relation}
              </Choice>
            ))}
          </Choices>
        ) : null}
        <Choices title="Show">
          <Choice checked={showUnconnected} count={unconnectedCount} onChange={() => setFilters({ unconnected: !showUnconnected })}>
            {symbols ? "Without connections" : "Files without connections"}
          </Choice>
          {hubCount ? (
            <Choice checked={!filters.hideHubs} count={hubCount} onChange={() => setFilters({ hideHubs: !filters.hideHubs })}>
              Arrows to the most used {things}
            </Choice>
          ) : null}
        </Choices>
        <Button size="sm" className="w-full" disabled={!active} onClick={() => setFilters(NO_FILTERS)}>Reset filters</Button>
      </div>
    </Popover>
  );
}

function Choices({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function Choice({ checked, count, onChange, children }: { checked: boolean; count: number; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-control px-1.5 py-1 hover:bg-surface-hover">
      <input type="checkbox" checked={checked} onChange={onChange} className="accent-accent" />
      <span className="flex min-w-0 flex-1 items-center gap-1.5">{children}</span>
      <span className="tabular-nums text-muted">{count}</span>
    </label>
  );
}
