/** Surfaces through a grid of points: the trunk with its roots, the cut face, and layers such as bark and moss that lie on them. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export type Grid = MATHS.Vector3[][];
export interface SheetOptions {
  /** The last column joins the first. */
  wrap: boolean;
  /** The last two are the first corner of the face that asks. */
  uv: (row: number, column: number, faceRow: number, faceColumn: number) => readonly [number, number];
  tint?: (point: MATHS.Vector3, row: number, column: number) => Tint;
  keep?: (row: number, column: number) => boolean;
  /** Turns the faces to the other side. */
  flip?: boolean;
  normals?: Grid;
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from || 1e-9));
  return t * t * (3 - 2 * t);
};

/** Smooth normals, larger faces count more. They point outwards when rows go down and columns go from x to z. */
export function normalsOf(grid: Grid, wrap: boolean, flip = false): Grid {
  const columns = grid[0]!.length;
  const normals = grid.map((row) => row.map(() => new MATHS.Vector3()));
  const [a, b] = [new MATHS.Vector3(), new MATHS.Vector3()];
  for (let r = 0; r + 1 < grid.length; r++) {
    for (let c = 0; c < (wrap ? columns : columns - 1); c++) {
      const next = (c + 1) % columns;
      a.subVectors(grid[r + 1]![next]!, grid[r]![c]!);
      b.subVectors(grid[r + 1]![c]!, grid[r]![next]!);
      a.cross(b);
      if (flip) a.negate();
      for (const [row, column] of [[r, c], [r, next], [r + 1, c], [r + 1, next]] as const) normals[row]![column]!.add(a);
    }
  }
  for (const row of normals) for (const n of row) if (n.lengthSq() < 1e-20) n.set(0, 1, 0); else n.normalize();
  return normals;
}

export function addSheet(skin: Skin, grid: Grid, { wrap, uv, tint = () => [1, 1, 1], keep = () => true, flip = false, normals = normalsOf(grid, wrap, flip) }: SheetOptions): void {
  const columns = grid[0]!.length;
  const tints = grid.map((row, r) => row.map((p, c) => tint(p, r, c)));
  for (let r = 0; r + 1 < grid.length; r++) {
    for (let c = 0; c < (wrap ? columns : columns - 1); c++) {
      if (!keep(r, c)) continue;
      const corners = ([[r, c], [r, c + 1], [r + 1, c + 1], [r + 1, c]] as const).map(([row, column]) => ({
        p: grid[row]![column % columns]!, n: normals[row]![column % columns]!, uv: uv(row, column, r, c), tint: tints[row]![column % columns]!,
      }));
      // The shorter diagonal gives the better form.
      const isFirst = corners[0]!.p.distanceToSquared(corners[2]!.p) <= corners[1]!.p.distanceToSquared(corners[3]!.p);
      for (const picks of isFirst ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) {
        const [i, j, k] = (flip ? picks.toReversed() : picks).map((n) => corners[n]!) as [typeof corners[0] & object, typeof corners[0] & object, typeof corners[0] & object];
        skin.triangle([i.p, j.p, k.p], [i.uv, j.uv, k.uv], { normals: [i.n, j.n, k.n], tints: [i.tint, j.tint, k.tint] });
      }
    }
  }
}

/** The same grid, moved out along its normals. */
export const coatOf = (grid: Grid, normals: Grid, thick: (point: MATHS.Vector3, normal: MATHS.Vector3, row: number, column: number) => number): Grid =>
  grid.map((row, r) => row.map((p, c) => p.clone().addScaledVector(normals[r]![c]!, thick(p, normals[r]![c]!, r, c))));

/** Columns that leave the common way around, such as those of one root: `each` of them together, after row `from`. */
export interface Bunches { each: number; from: number }
/** Texture coordinates that follow the columns. The way around is `around` metres, so the drawing can close without a seam. */
export function flowOf(grid: Grid, around: number, bunches?: Bunches): SheetOptions["uv"] {
  const columns = grid[0]!.length;
  const lengths = grid.map(() => new Float64Array(columns));
  for (let r = 1; r < grid.length; r++) for (let c = 0; c < columns; c++) lengths[r]![c] = lengths[r - 1]![c]! + grid[r]![c]!.distanceTo(grid[r - 1]![c]!);
  const usual = around / columns;
  if (!bunches) return (row, column) => [column * usual, -lengths[row]![column % columns]!];
  const { each, from } = bunches;
  // A root is narrower than its share of the trunk, so its columns come closer together in the drawing too.
  const widths = grid.map((row, r) => Array.from({ length: columns / each }, (_, i) => {
    if (r <= from) return usual;
    let own = 0;
    for (let c = i * each + 1; c < (i + 1) * each - 1; c++) own += row[c]!.distanceTo(row[c + 1]!);
    return lerp(usual, Math.min(own / each, usual), smooth(from, from + (grid.length - from) * 0.4, r));
  }));
  return (row, column, _, faceColumn) => {
    const bunch = Math.floor(faceColumn / each);
    const middle = (bunch + 0.5) * each;
    return [middle * usual + (column - middle) * widths[row]![bunch]!, -lengths[row]![column % columns]!];
  };
}

/** Texture coordinates of a pattern without a direction, such as moss: seen from the side where the face looks to. */
export const boxOf = (grid: Grid): SheetOptions["uv"] => (row, column, r, c) => {
  const columns = grid[0]!.length;
  const p = grid[row]![column % columns]!;
  const n = grid[r + 1]![(c + 1) % columns]!.clone().sub(grid[r]![c]!).cross(grid[r + 1]![c]!.clone().sub(grid[r]![(c + 1) % columns]!));
  const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  return y >= x && y >= z ? [p.x, p.z] : x > z ? [p.z, p.y] : [p.x, p.y];
};

export type Field = (x: number, y: number, z: number) => number;
/** Soft lumps in space, about -1 to 1, with features of one metre. Scale the point for others. */
export function createField(seed: number, octaves = 3): Field {
  const at = (x: number, y: number, z: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const once: Field = (x, y, z) => {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [u, v, w] = [smooth(0, 1, x - i), smooth(0, 1, y - j), smooth(0, 1, z - k)];
    const edge = (b: number, c: number) => lerp(at(i, j + b, k + c), at(i + 1, j + b, k + c), u);
    return lerp(lerp(edge(0, 0), edge(1, 0), v), lerp(edge(0, 1), edge(1, 1), v), w);
  };
  return (x, y, z) => {
    let [sum, size] = [0, 1];
    for (let o = 0; o < octaves; o++, size *= 2) sum += once(x * size + o * 17.3, y * size + o * 5.1, z * size) / size;
    return sum * 0.75;
  };
}
