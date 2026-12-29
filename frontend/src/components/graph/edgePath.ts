import { getSmoothStepPath, Position } from "@xyflow/react";
import { NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { routePath, type Point } from "./route";

/** The line of a connection and the place of its label. The graph and the exported picture draw the same one. */
export function edgePath(source: Point, target: Point, passes: Point[] | undefined, down: boolean): [path: string, labelX: number, labelY: number] {
  const [stepPath, labelX, labelY] = getSmoothStepPath({
    sourceX: source.x,
    sourceY: source.y,
    targetX: target.x,
    targetY: target.y,
    sourcePosition: down ? Position.Bottom : Position.Right,
    targetPosition: down ? Position.Top : Position.Left,
    borderRadius: 6,
  });
  // Without a route (the grid of a large project) or backwards (a loop) the plain line is used.
  const forward = down ? target.y > source.y : target.x > source.x;
  return [passes && forward ? routePath(source, passes, target, down ? NODE_HEIGHT : NODE_WIDTH, down) : stepPath, labelX, labelY];
}
