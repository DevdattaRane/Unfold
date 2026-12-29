import { useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";

/** A button that opens a small panel below it, or above it near the bottom of the window. Escape or a click elsewhere closes it. */
export function Popover({ label, icon, text, active, width = 256, children }: {
  label: string;
  icon: ReactNode;
  /** Shown next to the icon where there is room. */
  text?: string;
  active?: boolean;
  width?: number;
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <>
      <Button ref={button} variant="ghost" size="sm" popoverTarget={id} aria-label={label} title={label} className={active ? "bg-accent-soft text-accent" : ""}>
        {icon}
        {text ? <span className="hidden @lg:inline">{text}</span> : null}
      </Button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        style={{ width }}
        onBeforeToggle={(event) => {
          if (event.newState !== "open" || !button.current || !panel.current) return;
          const box = button.current.getBoundingClientRect();
          const below = window.innerHeight - box.bottom;
          const above = below < 260 && box.top > below;
          panel.current.style.top = above ? "auto" : `${box.bottom + 6}px`;
          panel.current.style.bottom = above ? `${window.innerHeight - box.top + 6}px` : "auto";
          panel.current.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - width - 8))}px`;
          panel.current.style.maxHeight = `${(above ? box.top : below) - 18}px`;
        }}
        // Entries marked with data-close do their work and close the panel.
        onClick={(event) => {
          if ((event.target as Element).closest("[data-close]")) panel.current?.hidePopover();
        }}
        className="fixed m-0 max-w-[calc(100vw-16px)] overflow-auto rounded-card border border-border bg-surface p-3 text-[12px] text-text shadow-floating"
      >
        {children}
      </div>
    </>
  );
}
