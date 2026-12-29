import { useRef } from "react";

/** The line between a side panel and the main area. Drag it, or focus it and use the arrow keys, Home and End. A double click gives it its first width. */
export function ResizeHandle({ label, controls, side, width, usual, min, max, onResize }: {
  label: string;
  /** The id of the panel. */
  controls: string;
  /** The edge of the panel the handle sits on. */
  side: "left" | "right";
  width: number;
  /** The width of a new browser. */
  usual: number;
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
      aria-valuetext={`${width} pixels wide`}
      aria-controls={controls}
      title="Drag to resize. Double click for the usual width."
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
      onDoubleClick={() => resize(usual)}
      onKeyDown={(event) => {
        const next = { ArrowRight: width + 24 * grows, ArrowLeft: width - 24 * grows, Home: min, End: max, Enter: usual }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        resize(next);
      }}
      className={`group absolute inset-y-0 z-10 w-2 cursor-col-resize touch-none ${side === "left" ? "-left-1" : "-right-1"}`}
    >
      <span className="absolute inset-y-0 left-1/2 w-px group-hover:bg-accent group-focus-visible:bg-accent" />
    </div>
  );
}
