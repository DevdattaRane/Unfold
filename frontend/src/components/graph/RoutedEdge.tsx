import { BaseEdge, Position, type EdgeProps } from "@xyflow/react";
import { edgePath } from "./edgePath";
import type { Point } from "./route";

export function RoutedEdge({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, markerEnd, style, label }: EdgeProps) {
  const [path, labelX, labelY] = edgePath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY }, data?.passes as Point[] | undefined, sourcePosition === Position.Bottom);
  return <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} label={label} labelX={labelX} labelY={labelY} />;
}
