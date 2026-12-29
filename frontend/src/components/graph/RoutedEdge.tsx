import { BaseEdge, getSmoothStepPath, Position, type EdgeProps } from "@xyflow/react";
import { NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { routePath, type Point } from "./route";

export function RoutedEdge({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, label }: EdgeProps) {
  const passes = data?.passes as Point[] | undefined;
  const [stepPath, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 6 });
  // Without a route (the grid of a large project) or backwards (a loop) the plain line is used.
  const down = sourcePosition === Position.Bottom;
  const forward = down ? targetY > sourceY : targetX > sourceX;
  const path = passes && forward ? routePath({ x: sourceX, y: sourceY }, passes, { x: targetX, y: targetY }, down ? NODE_HEIGHT : NODE_WIDTH, down) : stepPath;
  return <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} label={label} labelX={labelX} labelY={labelY} />;
}
