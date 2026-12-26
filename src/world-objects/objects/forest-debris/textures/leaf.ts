/** Sixteen dry leaves on one picture: outline, veins, brown rims, spots, and holes that insects ate. */
import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import type { Noise } from "../../../kit/noise.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { CELLS, LEAF_KINDS, LOBES, mapleReach, oakSpot, reachAt, SHAPES, STALK } from "../parts/leaf-shape.ts";
import type { LeafKind } from "../parts/spec.ts";

const SIDE = 1024 / CELLS;
/** Lowest height of a leaf, clearly over a hole. */
const FLOOR = 0.32;
const rise = (low: number, high: number, value: number) => {
  const t = Math.min(Math.max((value - low) / (high - low), 0), 1);
  return t * t * (3 - 2 * t);
};
/** A fixed random number for each leaf. */
const own = (cell: number, k: number) => {
  const n = Math.sin(cell * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Spot {
  /** Distance to the rim in parts of the cell. Below 0 it is outside. */
  rim: number;
  /** Distance to the midrib and to the next side vein. */
  rib: number;
  vein: number;
  /** 0 at the midrib, 1 at the rim. */
  out: number;
}

/** Its lobes are round, and each has its own vein. */
function oak(x: number, y: number, rough: number): Spot {
  // Slow waves along the rim, so no two lobes are the same.
  const { rim, vein } = oakSpot(x * (1 - rough * 0.05), y + rough * 0.008);
  return { rim: rim + rough * 0.004, rib: y > SHAPES.oak.tip - 0.05 ? Math.hypot(x, y - SHAPES.oak.tip + 0.05) : Math.abs(x), vein, out: 1 - Math.min(rim / 0.09, 1) };
}

/** A place on a beech or birch leaf. */
function pinnate(kind: "beech" | "birch", x: number, y: number, rough: number): Spot {
  const { stalk, tip, climb, veins } = SHAPES[kind];
  const long = tip - stalk;
  const far = Math.abs(x);
  const q = (y - stalk - far * climb) / long;
  const reach = reachAt(kind, q) * (1 + rough * 0.05);
  const phase = q * veins;
  const off = Math.abs(phase - Math.round(phase)) / veins;
  // Across the vein, not along the midrib.
  return { rim: Math.min(reach - far, (tip - y) * 0.9), rib: far, vein: (off * long) / Math.hypot(1, climb), out: far / Math.max(reach, 0.02) };
}

function maple(x: number, y: number, rough: number): Spot {
  const dy = y - SHAPES.maple.stalk;
  const far = Math.hypot(x, dy);
  const angle = Math.atan2(x, dy);
  const reach = mapleReach(angle) * (1 + rough * 0.05);
  let [vein, rib] = [1, 1];
  for (const [middle, long] of LOBES) {
    const [along, side] = [far * Math.cos(angle - middle), Math.abs(far * Math.sin(angle - middle))];
    if (along <= 0) continue;
    rib = Math.min(rib, side + Math.max(along - long * 0.6, 0));
    const phase = (along - side * 0.8) * 13;
    if (side < 0.13) vein = Math.min(vein, Math.abs(phase - Math.round(phase)) / 13 + side * 0.03);
  }
  return { rim: (reach - far) * 0.75, rib, vein, out: far / Math.max(reach, 0.02) };
}

/** Bites from the rim, round holes, and in rotten leaves only the net of the veins. */
function eaten(spot: Spot, [x, y]: readonly [number, number], cell: number, noise: Noise, vars: TextureVars): number {
  const [holes, rot] = [Number(vars.holes), Number(vars.rot)];
  let left = spot.rim;
  const isWhole = Math.min(spot.rib - 0.009, spot.vein - 0.005);
  if (holes > 0.01 && own(cell, 3) < 0.25 + holes * 0.9) {
    const bite = noise.fbm(x + 400, y + 90, { across: 26, up: 26, octaves: 2 });
    left = Math.min(left, (0.5 - holes * 0.36 - bite) * 0.12 + Math.max(-isWhole, 0) * 6);
  }
  if (rot > 0.3 && own(cell, 4) < (rot - 0.25) * 0.8) {
    const net = noise.cells(x, y, 150, 150).edge;
    const gone = noise.fbm(x + 70, y + 700, { across: 11, up: 11, octaves: 3 }) + rot * 0.5 - 0.28;
    if (gone > 0) left = Math.min(left, Math.max((0.3 - net) * 0.03, -isWhole));
  }
  return left;
}

/** How far the midrib of a leaf bends to the side at a height of its cell. */
export const bowAt = (cell: number, v: number): number => (own(cell, 1) - 0.5) * 0.07 * Math.sin(Math.min(v, 1) * Math.PI);

const leafPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const [column, row] = [Math.floor(x / SIDE), Math.floor((1024 - y) / SIDE)];
  const cell = Math.min(row, CELLS - 1) * CELLS + column;
  const kind = LEAF_KINDS[Number(vars[`row${Math.min(row, CELLS - 1)}`])]!;
  const [u, v] = [(x - column * SIDE) / SIDE - 0.5, (1024 - y - row * SIDE) / SIDE];
  const at = u - bowAt(cell, v);
  const rough = noise.fbm(x + 31, y, { across: 26, up: 26, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 130, up: 130, octaves: 2 });
  const spot = kind === "maple" ? maple(at, v, rough) : kind === "oak" ? oak(at, v, rough) : pinnate(kind, at, v, rough);
  const stalk = Math.min(STALK * (v < 0.03 ? 1.5 : 1) - Math.abs(at), v - 0.012);
  const isStalk = v < SHAPES[kind].stalk + 0.01 && stalk > spot.rim;
  const rim = isStalk ? stalk : eaten(spot, [x, y], cell, noise, vars);

  const patch = noise.fbm(x + 200, y + 500, { across: 13, up: 13, octaves: 4 });
  const net = noise.cells(x, y, 110, 110).edge;
  const rib = isStalk ? 1 : 1 - rise(0.004, 0.0125 - Math.min(v, 1) * 0.005, spot.rib);
  const vein = isStalk ? 0 : (1 - rise(0.0015, 0.0085, spot.vein)) * (1 - rise(0.75, 1.02, spot.out) * 0.6);
  // The rim dries first, and dark spots of fungi stand between the veins.
  const dead = rise(0.05, 0.0, spot.rim + patch * 0.035) * (0.3 + own(cell, 5) * 0.7) * (isStalk ? 0 : 1);
  const speck = rise(0.4, 0.62, patch + fine * 0.2) * (0.2 + own(cell, 6) * 0.8);
  const tone = (0.9 + own(cell, 2) * 0.2) * (1 + patch * 0.13 + fine * 0.035 + (net - 0.3) * 0.045 - dead * 0.26 - speck * 0.24);
  const pale = Math.max(rib * 0.42, vein * 0.24);
  const warm = (own(cell, 7) - 0.5) * 0.12;
  const paint = (value: number, light: number, by: number) => (value * tone * (1 + by) + (light - value * tone) * pale);
  const color: [number, number, number] = [paint(r, 205, warm * 0.3), paint(g, 168, -warm * 0.6), paint(b, 118, -warm)];
  const height = 0.56 + Math.min(spot.vein * 3.4, 0.12) + rib * 0.2 + vein * 0.1 + patch * 0.05 + (net - 0.3) * 0.05 + fine * 0.03;
  // One and a half units for the edge, so it is sharp and does not flicker.
  const cover = Number(vars.cut) > 0 ? Math.min(Math.max((rim * SIDE) / 1.6 + 0.5, 0), 1) : 1;
  return [...color, Math.max(height, FLOOR) * cover];
};
const none = () => {};

export interface LeafPicture {
  /** The kind in each of the four rows. */
  rows: readonly LeafKind[];
  metres: number;
  holes: number;
  rot: number;
  isCut: boolean;
}
const tenth = (value: number) => Math.round(value * 10) / 10;
export const leafTexture = ({ rows, metres, holes, rot, isCut }: LeafPicture): TextureSpec => ({
  metres, reliefDepth: 0.0016, tuning: { wear: 0.25, gaps: 0.6 }, pixel: leafPixel, draw: none, relief: none, ...(isCut && { strands: "leaves" }),
  vars: { cut: isCut ? 1 : 0, holes: tenth(holes), rot: tenth(rot), ...Object.fromEntries(rows.map((kind, i) => [`row${i}`, LEAF_KINDS.indexOf(kind)])) },
});
