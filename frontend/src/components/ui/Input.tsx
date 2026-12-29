import type { ComponentProps, ReactNode } from "react";

/** Text field. With an icon, the icon is drawn inside the field on the left. */
export function Input({ icon, className = "", ...props }: ComponentProps<"input"> & { icon?: ReactNode }) {
  const input = (
    <input
      className={`h-8 w-full min-w-0 rounded-control border border-input bg-surface text-[13px] text-text placeholder:text-muted ${icon ? "pl-8 pr-3" : "px-3"} ${className}`}
      {...props}
    />
  );
  if (!icon) return input;
  return (
    <span className="relative block w-full min-w-0">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted">{icon}</span>
      {input}
    </span>
  );
}
