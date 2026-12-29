import type { ReactNode } from "react";

interface Option<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  iconOnly?: boolean;
}

/** A small group of choices where one is always selected. */
export function SegmentedControl<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 items-center gap-0.5 rounded-control border border-border bg-surface-raised p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.iconOnly ? option.label : undefined}
          title={option.iconOnly ? option.label : undefined}
          onClick={() => onChange(option.value)}
          className={`inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-code text-[12px] transition-colors ${option.iconOnly ? "w-7" : "px-2.5"} ${
            option.value === value ? "bg-surface font-medium text-accent" : "text-secondary hover:text-text"
          }`}
        >
          {option.icon}
          {option.iconOnly ? null : option.label}
        </button>
      ))}
    </div>
  );
}
