/**
 * A net of triangles over a grid that is fine only where something needs it. Every triangle is halved across its longest
 * side, and a point pulls in the coarser points that it needs, so there is never a gap between large and small triangles.
 */
export interface Net {
  /** Points along x and z. */
  columns: number;
  rows: number;
  /** Three point numbers for each triangle, counter-clockwise seen from above when z points down the page. */
  triangles: number[];
}
/** Is the point at `column`, `row` needed, which is `step` away from the two ends of the line that it halves? */
export type Needs = (column: number, row: number, step: number, ends: readonly [number, number, number, number]) => boolean;

export function createNet(across: number, down: number, cells: number, needs: Needs): Net {
  const [columns, rows] = [across * cells + 1, down * cells + 1];
  const isUsed = new Uint8Array(columns * rows);
  const use = (column: number, row: number) => {
    if (column >= 0 && row >= 0 && column < columns && row < rows) isUsed[row * columns + column] = 1;
  };
  for (let step = 1; step * 2 <= cells; step *= 2) {
    const wide = step * 2;
    // Points on the sides of the squares, then the middles of the squares.
    for (let row = 0; row < rows; row += step) {
      const isBetween = (row / step) % 2 === 1;
      for (let column = isBetween ? 0 : step; column < columns; column += wide) {
        const ends = isBetween ? ([column, row - step, column, row + step] as const) : ([column - step, row, column + step, row] as const);
        if (!isUsed[row * columns + column] && !needs(column, row, step, ends)) continue;
        use(column, row);
        if (isBetween) [-step, step].forEach((side) => use(column + side, row));
        else [-step, step].forEach((side) => use(column, row + side));
      }
    }
    for (let row = step; row < rows; row += wide) {
      for (let column = step; column < columns; column += wide) {
        const isTurned = (((column - step) / wide + (row - step) / wide) & 1) === 1;
        const turn = isTurned ? -step : step;
        const isWhole = wide === cells;
        if (!isUsed[row * columns + column] && !isWhole && !needs(column, row, step, [column - step, row - turn, column + step, row + turn])) continue;
        use(column, row);
        if (isWhole) continue;
        use(column - step, row + turn);
        use(column + step, row - turn);
      }
    }
  }
  const triangles: number[] = [];
  /** The line from a to b is the longest side. */
  const split = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void => {
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    if (Number.isInteger(mx) && Number.isInteger(my) && isUsed[my * columns + mx]) {
      split(cx, cy, ax, ay, mx, my);
      split(bx, by, cx, cy, mx, my);
    } else triangles.push(ay * columns + ax, by * columns + bx, cy * columns + cx);
  };
  for (let row = 0; row < rows - 1; row += cells) {
    for (let column = 0; column < columns - 1; column += cells) {
      const [right, low, mx, my] = [column + cells, row + cells, column + cells / 2, row + cells / 2];
      split(column, low, right, low, mx, my);
      split(right, low, right, row, mx, my);
      split(right, row, column, row, mx, my);
      split(column, row, column, low, mx, my);
    }
  }
  return { columns, rows, triangles };
}
