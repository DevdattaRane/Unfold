import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useFileActions } from "./useFileActions";

export interface MenuPlace {
  fileId: string;
  name: string;
  x: number;
  y: number;
}

/** The menu a right-click on a file opens. */
export function NodeMenu({ place, onClose }: { place: MenuPlace; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null);
  const actions = useFileActions();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const element = menu.current;
    element?.querySelector("button")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!element?.contains(event.target as Element)) onClose();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      if (document.activeElement === document.body) before?.focus();
    };
  }, [onClose]);

  const items: [string, (id: string) => void][] = [
    ["Open source", actions.openSource],
    ["Focus on this file", actions.focus],
    ["Show impact", actions.showImpact],
    ["Trace from here", actions.traceFrom],
    ["Trace to here", actions.traceTo],
  ];
  return createPortal(
    <div
      ref={menu}
      role="menu"
      aria-label={`Actions for ${place.name}`}
      style={{ left: Math.min(place.x, window.innerWidth - 200), top: Math.min(place.y, window.innerHeight - 190) }}
      onKeyDown={(event) => {
        if (event.key === "Escape" || event.key === "Tab") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const buttons = [...menu.current!.querySelectorAll("button")];
        const next = buttons.indexOf(document.activeElement as HTMLButtonElement) + step;
        buttons[(next + buttons.length) % buttons.length].focus();
      }}
      className="fixed z-50 w-48 rounded-card border border-border bg-surface p-1 shadow-floating"
    >
      {items.map(([label, run]) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            run(place.fileId);
          }}
          className="block w-full cursor-pointer rounded-control px-2 py-1.5 text-left text-[12px] text-text hover:bg-surface-hover"
        >
          {label}
        </button>
      ))}
    </div>,
    document.fullscreenElement ?? document.body,
  );
}
