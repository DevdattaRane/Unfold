export interface Point {
  x: number;
  y: number;
}

/**
 * A line from a file to another that stays level while it passes a column of files,
 * so it runs between them and not behind one, which would look like that file's own arrow.
 * With down, the graph runs from top to bottom and the columns are rows.
 */
export function routePath(start: Point, passes: Point[], end: Point, thickness: number, down = false): string {
  // The curve is made for left to right. For the other direction x and y change places.
  const turn = ({ x, y }: Point): Point => (down ? { x: y, y: x } : { x, y });
  const text = (x: number, y: number) => (down ? `${y} ${x}` : `${x} ${y}`);
  let path = `M${start.x} ${start.y}`;
  let from = turn(start);
  const curveTo = (to: Point) => {
    const middle = (from.x + to.x) / 2;
    path += ` C${text(middle, from.y)} ${text(middle, to.y)} ${text(to.x, to.y)}`;
  };
  for (const { x, y } of passes.map(turn)) {
    curveTo({ x: x - thickness / 2, y });
    from = { x: x + thickness / 2, y };
    path += ` ${down ? "V" : "H"}${from.x}`;
  }
  curveTo(turn(end));
  return path;
}
