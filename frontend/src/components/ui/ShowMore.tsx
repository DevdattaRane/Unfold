import { useState, type ReactNode } from "react";
import { Button } from "./Button";

/** A list that starts short. */
export function ShowMore<T>({ items, first = 5, label, children }: { items: T[]; first?: number; label?: string; children: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul aria-label={label} className="mt-1 divide-y divide-border">{(all ? items : items.slice(0, first)).map(children)}</ul>
      {items.length > first ? <Button variant="accent" size="sm" className="-ml-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</Button> : null}
    </>
  );
}
