import { BaseEdge, Position, type EdgeProps } from "@xyflow/react";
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

export function RoutedEdge({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, markerEnd, style, label }: EdgeProps) {
  const { line, passes, title } = (data ?? {}) as RouteData;
  const [path, labelX, labelY] = line ?? edgePath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY }, passes, sourcePosition === Position.Bottom);
  return (
    <>
      {title ? <title>{title}</title> : null}
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} label={label} labelX={labelX} labelY={labelY} />
    </>
  );
}
