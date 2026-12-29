import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"button">, "aria-label" | "title"> & { label: string };

/** A button that shows only an icon. The label is its name for screen readers and its tooltip. */
export function IconButton({ label, className = "", type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-control text-secondary transition-colors hover:bg-surface-hover hover:text-text active:bg-surface-active disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
