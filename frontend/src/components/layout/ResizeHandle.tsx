import { useRef } from "react";

/** The line between a side panel and the main area. Drag it, or focus it and use the arrow keys. */
export function ResizeHandle({ label, side, width, min, max, onResize }: {
  label: string;
  /** The edge of the panel the handle sits on. */
  side: "left" | "right";
  width: number;
  min: number;
  max: number;
  onResize: (width: number) => void;
}) {
  const start = useRef<{ x: number; width: number } | null>(null);
  const grows = side === "right" ? 1 : -1;
  const resize = (next: number) => onResize(Math.max(min, Math.min(next, max)));
  const stop = () => {
    start.current = null;
  };
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { x: event.clientX, width };
      }}
      onPointerMove={(event) => {
        if (start.current) resize(start.current.width + (event.clientX - start.current.x) * grows);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        resize(width + (event.key === "ArrowRight" ? 24 : -24) * grows);
      }}
      className={`group absolute inset-y-0 z-10 w-2 cursor-col-resize touch-none ${side === "left" ? "-left-1" : "-right-1"}`}
    >
      <span className="absolute inset-y-0 left-1/2 w-px group-hover:bg-accent group-focus-visible:bg-accent" />
    </div>
  );
}
