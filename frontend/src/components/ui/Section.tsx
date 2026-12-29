import type { ReactNode } from "react";

export function Section({ title, note, target, children }: { title: string; note?: ReactNode; target?: string; children: ReactNode }) {
  return (
    <section data-guide-target={target} className="min-w-0 rounded-card border border-border bg-surface px-4 py-3">
      <h2 className="text-[14px] font-semibold text-text">{title}</h2>
      {note ? <p className="mb-1 text-[12px] text-secondary">{note}</p> : null}
      {children}
    </section>
  );
}
