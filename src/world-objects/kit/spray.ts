/**
 * Crowns of few triangles: a whole twig with its leaves or needles is one picture on a bent card with holes, not hundreds of shapes.
 * The picture is taken from the real shapes of the generator, seen from above, so it is the same plant.
 *
 *   const pixel: Pixel = (x, y, noise, base, vars) => pressedPixel(pressed("oak", vars, METRES, ROWS, (row) => twig(row, vars)), x, y, noise, base);
 *   const cards = new Sprays({ metres: METRES, rows: ROWS });
 *   cards.add({ path: [root, middle, tip], across, normal: (p) => outwards(p), row: 1, tint });
 *
 * A surface for them has `strands: "leaves"` in its texture, so ask `style.strands` first.
 */
import * as MATHS from "../maths/index.ts";
import { UNITS, type TextureVars } from "./draw.ts";
import type { Noise } from "./noise.ts";
import { HAIR } from "./texture.ts";

type V3 = MATHS.Vector3;
type Rgb = readonly [number, number, number];

/**
 * Shapes to take a picture of, in metres: the twig grows along +x from 0, its sides are at +z and -z, and up is towards the eye.
 * Three numbers for each corner, three corners for each triangle.
 */
export interface Pressed {
  position: ArrayLike<number>;
  /** The tint of each corner, which multiplies the colour of the surface. */
  color: ArrayLike<number>;
  /** The tint is a colour of its own, 0 to 1 as on the screen, such as the bark of the twig between green leaves. */
  own?: boolean;
}

interface Sheet {
  key: string;
  /** 0 where nothing is, up to 1 for the highest place. */
  height: Float32Array;
  /** Red, green and blue as half of the tint, and 255 where it is a colour of its own. */
  tint: Uint8Array;
  /** The colour of the holes, which shines through at the edges and in small copies of the picture. */
  mean: Rgb;
}

/** Points along a side. Two for each point of a picture of 1024, so its edges are smooth. */
const SIDE = 2048;
/** The lowest place of a leaf is well over a hole. */
const FLOOR = 0.3;

/** Where one row of the picture lies, and its heights. */
interface Frame {
  scale: number;
  top: number;
  size: number;
  low: number;
  span: number;
}

/** One triangle, seen from above. Only the highest one stays at each point. */
function press({ height, tint }: Sheet, { position, color, own = false }: Pressed, t: number, { scale, top, size, low, span }: Frame): void {
  const at = t * 9;
  const x = [0, 3, 6].map((k) => position[at + k]! * scale);
  const y = [2, 5, 8].map((k) => position[at + k]! * scale + top + size / 2);
  const area = (x[1]! - x[0]!) * (y[2]! - y[0]!) - (x[2]! - x[0]!) * (y[1]! - y[0]!);
  if (Math.abs(area) < 1e-6) return;
  const [left, right] = [Math.max(Math.ceil(Math.min(...x) - 0.5), 0), Math.min(Math.floor(Math.max(...x) - 0.5), SIDE - 1)];
  const [first, last] = [Math.max(Math.ceil(Math.min(...y) - 0.5), top + 2), Math.min(Math.floor(Math.max(...y) - 0.5), top + size - 3)];
  for (let row = first; row <= last; row++) {
    for (let column = left; column <= right; column++) {
      const [px, py] = [column + 0.5, row + 0.5];
      const b = ((px - x[0]!) * (y[2]! - y[0]!) - (x[2]! - x[0]!) * (py - y[0]!)) / area;
      const c = ((x[1]! - x[0]!) * (py - y[0]!) - (px - x[0]!) * (y[1]! - y[0]!)) / area;
      const a = 1 - b - c;
      if (a < 0 || b < 0 || c < 0) continue;
      const up = position[at + 1]! * a + position[at + 4]! * b + position[at + 7]! * c;
      const i = row * SIDE + column;
      const high = FLOOR + (1 - FLOOR) * Math.min(Math.max((up - low) / span, 0), 1);
      if (high <= height[i]!) continue;
      height[i] = high;
      for (let k = 0; k < 3; k++) tint[i * 4 + k] = Math.min((color[at + k]! * a + color[at + 3 + k]! * b + color[at + 6 + k]! * c) / 2, 1) * 255;
      tint[i * 4 + 3] = own ? 255 : 0;
    }
  }
}

/** The middle one of each kind of list is enough: a single needle that stands up does not make all others flat. */
function heightsOf(shapes: readonly Pressed[]): [number, number] {
  const all = shapes.flatMap(({ position }) => Array.from({ length: position.length / 3 }, (_, i) => position[i * 3 + 1]!)).sort((a, b) => a - b);
  const low = all[Math.floor(all.length * 0.03)] ?? 0;
  return [low, Math.max((all[Math.floor(all.length * 0.97)] ?? 1) - low, 1e-4)];
}

/** A worker paints one picture strip by strip, so only the last few are worth keeping. */
const KEPT = 2;
const sheets: Sheet[] = [];

/** The picture of `rows` different twigs, one under the other, each as long as the picture is wide. Keep `make` free of anything but `vars`. */
export function pressed(name: string, vars: TextureVars, metres: number, rows: number, make: (row: number) => readonly Pressed[]): Sheet {
  // This runs for every point of the picture.
  if (last.vars === vars && last.name === name) return last.sheet!;
  const key = JSON.stringify([name, vars, metres, rows]);
  let sheet = sheets.find((one) => one.key === key);
  if (!sheet) {
    const made: Sheet = { key, height: new Float32Array(SIDE * SIDE), tint: new Uint8Array(SIDE * SIDE * 4), mean: [1, 1, 1] };
    const size = Math.floor(SIDE / rows);
    for (let row = 0; row < rows; row++) {
      const shapes = make(row);
      const [low, span] = heightsOf(shapes);
      for (const shape of shapes) for (let t = 0; t < shape.position.length / 9; t++) press(made, shape, t, { scale: SIDE / metres, top: row * size, size, low, span });
    }
    const sum = [0, 0, 0, 1];
    for (let i = 0; i < made.height.length; i += 7) {
      if (made.height[i] === 0 || made.tint[i * 4 + 3] !== 0) continue;
      for (let k = 0; k < 3; k++) sum[k]! += made.tint[i * 4 + k]! / 127.5;
      sum[3]!++;
    }
    sheet = { ...made, mean: [sum[0]! / sum[3]!, sum[1]! / sum[3]!, sum[2]! / sum[3]!] };
    sheets.unshift(sheet);
    sheets.length = Math.min(sheets.length, KEPT);
  }
  last = { name, vars, sheet };
  return sheet;
}
let last: { name: string; vars: TextureVars | null; sheet: Sheet | null } = { name: "", vars: null, sheet: null };

/** One point of such a picture, for `pixel`. Lower leaves are in the shade of the higher ones. */
export function pressedPixel({ height, tint, mean }: Sheet, x: number, y: number, noise: Noise, base: Rgb): [number, number, number, number] {
  const [px, py] = [(x / UNITS) * SIDE - 0.5, (y / UNITS) * SIDE - 0.5];
  const [left, top] = [Math.floor(px), Math.floor(py)];
  const [fx, fy] = [px - left, py - top];
  let [r, g, b, high, cover] = [0, 0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const i = ((top + (k >> 1) + SIDE) % SIDE) * SIDE + ((left + (k & 1) + SIDE) % SIDE);
    const here = height[i]!;
    if (here === 0) continue;
    const share = ((k & 1) === 1 ? fx : 1 - fx) * (k > 1 ? fy : 1 - fy);
    const light = (0.62 + 0.46 * here) * share;
    const isOwn = tint[i * 4 + 3] !== 0;
    r += (tint[i * 4]! / 127.5) * (isOwn ? 255 : base[0]) * light;
    g += (tint[i * 4 + 1]! / 127.5) * (isOwn ? 255 : base[1]) * light;
    b += (tint[i * 4 + 2]! / 127.5) * (isOwn ? 255 : base[2]) * light;
    high += here * share;
    cover += share;
  }
  if (cover < 0.02) return [base[0] * mean[0], base[1] * mean[1], base[2] * mean[2], 0];
  const grain = 1 + noise.fbm(x, y, { across: 130, up: 130, octaves: 2 }) * 0.12;
  // At an edge the height tells how much of the point is covered, see `cutHoles`.
  return [(r / cover) * grain, (g / cover) * grain, (b / cover) * grain, cover > 0.999 ? Math.min(high, 1) : (cover * HAIR) / 255];
}

export interface Spray {
  /** From the foot of the twig to its tip. Two points make a stiff card, three a bent one. */
  path: readonly V3[];
  /** To one side of the twig, in the plane of its leaves. */
  across: V3;
  /** Which twig of the picture. */
  row: number;
  /** Where the light comes from at a point of the crown: mostly outwards. Cards of one crown then look like one soft body. */
  normal: (p: V3) => V3;
  tint: Rgb;
  /** The tint at the foot, which is deeper in the crown. */
  foot?: Rgb;
  /** Cards through the twig, turned against each other by `open` radians, so none is seen as a flat sheet. */
  sheets?: number;
  open?: number;
  /** Metres of the crown for one metre of the picture. */
  scale?: number;
  /** Width in parts of the row of the picture. */
  wide?: number;
  /** The leaves hang down or stand up at both sides, in parts of their width. */
  fold?: number;
}

/** Collects the cards of one crown. */
export class Sprays {
  private readonly position: number[] = [];
  private readonly normals: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly metres: number;
  private readonly rows: number;

  constructor({ metres, rows }: { metres: number; rows: number }) {
    this.metres = metres;
    this.rows = rows;
  }

  get triangles(): number {
    return this.position.length / 9;
  }

  add({ path, across, row, normal, tint, foot = tint, sheets = 2, open = 1.2, scale = 1, wide = 1, fold = 0 }: Spray): void {
    const { metres, rows } = this;
    const along = path.at(-1)!.clone().sub(path[0]!).normalize();
    const flat = across.clone().addScaledVector(along, -across.dot(along)).normalize();
    const lengths = path.map((p, i) => (i === 0 ? 0 : p.distanceTo(path[i - 1]!)));
    const long = lengths.reduce((sum, one) => sum + one, 0);
    // A short twig is the outer end of a long one.
    const start = Math.max(metres - long / scale, 0);
    const half = (metres / rows / 2) * wide;
    const middle = metres - ((row % rows) + 0.5) * (metres / rows);
    for (let sheet = 0; sheet < sheets; sheet++) {
      const side = flat.clone().applyAxisAngle(along, sheets === 1 ? 0 : (sheet / (sheets - 1) - 0.5) * open);
      const up = side.clone().cross(along).multiplyScalar(-Math.sign(side.clone().cross(along).y || 1) * fold * half * scale);
      // Each second one is the mirror image, so the two do not show the same leaves.
      const way = sheet % 2 === 0 ? 1 : -1;
      const columns = fold === 0 ? [-1, 1] : [-1, 0, 1];
      let gone = 0;
      const grid = path.map((p, i) => {
        gone += lengths[i]!;
        const share = gone / long;
        return columns.map((column) => {
          const at = p.clone().addScaledVector(side, column * half * scale);
          if (column !== 0) at.sub(up);
          const n = normal(at).normalize();
          return { at, n, u: start + (metres - start) * share, v: middle + column * way * half, tint: [0, 1, 2].map((k) => foot[k]! + (tint[k]! - foot[k]!) * share) };
        });
      });
      for (let i = 0; i + 1 < grid.length; i++) {
        for (let k = 0; k + 1 < columns.length; k++) {
          const [a, b, c, d] = [grid[i]![k]!, grid[i + 1]![k]!, grid[i + 1]![k + 1]!, grid[i]![k + 1]!];
          for (const corner of [a, c, b, a, d, c]) {
            this.position.push(corner.at.x, corner.at.y, corner.at.z);
            this.normals.push(corner.n.x, corner.n.y, corner.n.z);
            this.uv.push(corner.u, corner.v);
            this.color.push(...corner.tint);
          }
        }
      }
    }
  }

  /** Widens a box so that it holds every corner. */
  measure(box: MATHS.Box3): void {
    const p = new MATHS.Vector3();
    for (let i = 0; i < this.position.length; i += 3) box.expandByPoint(p.fromArray(this.position, i));
  }

  geometry(): MATHS.BufferGeometry {
    const geometry = new MATHS.BufferGeometry();
    for (const [name, list, size] of [["position", this.position, 3], ["normal", this.normals, 3], ["uv", this.uv, 2], ["color", this.color, 3]] as const) {
      geometry.setAttribute(name, new MATHS.Float32BufferAttribute(list, size));
    }
    return geometry;
  }
}
