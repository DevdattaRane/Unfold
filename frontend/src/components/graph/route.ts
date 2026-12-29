export interface Point {
  x: number;
  y: number;
}

/**
 * A line from a file to another that stays level while it passes a column of files,
 * so it runs between them and not behind one, which would look like that file's own arrow.
 */
export function routePath(start: Point, passes: Point[], end: Point, columnWidth: number): string {
  let path = `M${start.x} ${start.y}`;
  let from = start;
  const curveTo = (to: Point) => {
    const middle = (from.x + to.x) / 2;
    path += ` C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
  };
  for (const { x, y } of passes) {
    curveTo({ x: x - columnWidth / 2, y });
    from = { x: x + columnWidth / 2, y };
    path += ` H${from.x}`;
  }
  curveTo(end);
  return path;
}
