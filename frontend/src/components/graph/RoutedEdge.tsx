import { BaseEdge, Position, type EdgeProps } from "@xyflow/react";
import { useMemo } from "react";
import { edgePath } from "./edgePath";
import type { Point } from "./route";

export interface RouteData extends Record<string, unknown> {
  /** Where the line passes a column of files. */
  passes?: Point[];
  /** What the line means, shown when the mouse rests on it. */
  title?: string;
  /** The finished line, when the files cannot be moved. */
  line?: [path: string, labelX: number, labelY: number];
}

function middleOf(path: string): Point {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", path);
  return line.getPointAtLength(line.getTotalLength() / 2);
}

export function RoutedEdge({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, markerEnd, style, label }: EdgeProps) {
  const { line, passes, title } = (data ?? {}) as RouteData;
  const [path, midX, midY] = line ?? edgePath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY }, passes, sourcePosition === Position.Bottom);
  const around = Boolean(label) && !line;
  // A line that goes around files does not pass the middle between its ends.
  const { x: labelX, y: labelY } = useMemo(() => (around ? middleOf(path) : { x: midX, y: midY }), [around, midX, midY, path]);
  return (
    <>
      {title ? <title>{title}</title> : null}
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} label={label} labelX={labelX} labelY={labelY} />
    </>
  );
}
