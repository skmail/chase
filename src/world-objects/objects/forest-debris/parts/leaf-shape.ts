/**
 * The outlines of the leaves, for the picture and for the solid leaf. Everything is in parts of the cell of one leaf in the picture:
 * the stalk begins at (0, 0) and the tip lies near (0, 1).
 */
import type { LeafKind } from "./spec.ts";

export const LEAF_KINDS: readonly LeafKind[] = ["oak", "beech", "birch", "maple"];
/** Leaves along one side of the picture. */
export const CELLS = 4;

export interface LeafShape {
  /** Length with the stalk, in metres. */
  long: number;
  /** Where the blade begins, and where it ends. */
  stalk: number;
  tip: number;
  /** Half of the width. */
  half: number;
  /** How far a side vein climbs while it goes outwards. */
  climb: number;
  /** Pairs of side veins. */
  veins: number;
}
export const SHAPES: Record<LeafKind, LeafShape> = {
  oak: { long: 0.112, stalk: 0.075, tip: 0.968, half: 0.29, climb: 0.8, veins: 5 },
  beech: { long: 0.084, stalk: 0.13, tip: 0.965, half: 0.275, climb: 0.85, veins: 7 },
  birch: { long: 0.07, stalk: 0.3, tip: 0.97, half: 0.27, climb: 0.72, veins: 6 },
  maple: { long: 0.128, stalk: 0.34, tip: 0.965, half: 0.45, climb: 0.7, veins: 4 },
};
/** Half of the width of a stalk. */
export const STALK = 0.0085;

/** The lobes of an oak leaf on one side: where the vein leaves the midrib, how far out and up it goes, and how round its end is. */
const OAK: readonly (readonly [foot: number, out: number, up: number, round: number])[] = [
  [0.13, 0.055, 0.045, 0.026], [0.25, 0.115, 0.085, 0.034], [0.38, 0.165, 0.115, 0.042], [0.52, 0.205, 0.13, 0.05], [0.67, 0.165, 0.115, 0.052],
];
/** The midrib with the blade beside it: places and half widths. */
const BODY: readonly (readonly [at: number, half: number])[] = [[0.075, 0.012], [0.2, 0.036], [0.45, 0.075], [0.7, 0.09], [0.86, 0.075], [0.895, 0.073]];
/** The two halves of a leaf are never the same. */
const UNEVEN = 0.032;

/** Two round forms that flow into each other. */
const joined = (a: number, b: number, soft: number) => {
  const t = Math.max(soft - Math.abs(a - b), 0) / soft;
  return Math.max(a, b) + t * t * soft * 0.25;
};
export interface OakSpot {
  /** Distance to the rim. Below 0 it is outside. */
  rim: number;
  /** Distance to the next side vein. */
  vein: number;
}
export function oakSpot(x: number, y: number): OakSpot {
  const far = Math.abs(x);
  let i = 1;
  while (i < BODY.length - 1 && y > BODY[i]![0]) i++;
  const [[a, wa], [b, wb]] = [BODY[i - 1]!, BODY[i]!];
  const t = Math.min(Math.max((y - a) / (b - a), 0), 1);
  const over = Math.max(y - b, a - y, 0);
  let rim = wa + (wb - wa) * t - Math.hypot(far, over);
  let vein = 1;
  for (const [foot, out, up, round] of OAK) {
    const [dy, long] = [y - foot - (x > 0 ? UNEVEN : 0), out * out + up * up];
    const share = Math.min(Math.max((far * out + dy * up) / long, 0), 1);
    const away = Math.hypot(far - out * share, dy - up * share);
    rim = joined(rim, round * (0.62 + 0.38 * share) - away, 0.035);
    vein = Math.min(vein, away);
  }
  return { rim, vein };
}

/** Where the first vein starts, below the foot of the blade in parts of its length, so that a birch leaf has a broad foot. */
const FOOT = { oak: 0, beech: -0.12, birch: -0.17, maple: 0 } as const;
const WIDEST = { beech: 0.86, birch: 0.62 } as const;
const saw = (t: number) => t - Math.floor(t);

/** How far the blade of a beech or birch leaf reaches along the vein that starts at `q` of the midrib. Below 0 there is no blade. */
export function reachAt(kind: "beech" | "birch", q: number): number {
  const { half, veins } = SHAPES[kind];
  const t = (q - FOOT[kind]) / (1 - FOOT[kind]);
  if (t <= 0 || t >= 1) return -1;
  const body = Math.sin(Math.PI * t ** WIDEST[kind]) ** (kind === "birch" ? 0.95 : 0.78);
  if (kind === "beech") return half * body * (1 + 0.025 * Math.cos(q * veins * 2 * Math.PI));
  return half * body * (1.04 - 0.09 * saw(q * veins * 2 + 0.2) - 0.035 * saw(q * veins * 6)) * (1 - 0.18 * Math.max(t - 0.75, 0) * 4);
}

/** The lobes of a maple leaf: angle from the tip, and length. */
export const LOBES = [[0, 1], [0.86, 0.9], [-0.86, 0.9], [1.78, 0.52], [-1.78, 0.52]] as const;
/** Distance of the rim from the end of the stalk, in this direction. */
export function mapleReach(angle: number): number {
  const { tip, stalk } = SHAPES.maple;
  let far = 0;
  for (const [middle, long] of LOBES) {
    const off = Math.abs(angle - middle);
    const tooth = off > 0.1 ? 0.07 * (1 - Math.abs(saw(off / 0.2) - 0.4)) : 0;
    far = Math.max(far, long * (1 - Math.min(off / 0.5, 1) ** 0.75 * 0.54 + tooth));
  }
  // The foot has a bay for the stalk.
  const foot = Math.min(Math.max((2.75 - Math.abs(angle)) / 0.5, 0.08), 1);
  return (tip - stalk) * far * foot;
}

/** A flat leaf as points and faces in its cell. */
export interface FlatLeaf {
  points: [number, number][];
  faces: [number, number, number][];
}
interface Row {
  mid: number;
  right: [number, number];
  left: [number, number];
}

/** The rim of a beech or birch leaf from the foot to the tip, each place with the one on the midrib where its vein starts. */
function smoothRows(kind: "beech" | "birch", count: number): Row[] {
  const { stalk, tip, climb } = SHAPES[kind];
  const long = tip - stalk;
  return Array.from({ length: count }, (_, i) => {
    const q = FOOT[kind] * 0.6 + ((i + 0.6) / count) * (0.97 - FOOT[kind] * 0.6);
    const x = Math.max(reachAt(kind, q), STALK);
    const y = Math.min(stalk + q * long + x * climb, tip - 0.004);
    return { mid: Math.min(stalk + Math.max(q, 0.01) * long, tip - 0.01), right: [x, y], left: [-x, y] };
  });
}

/** The end of each lobe and the bay behind it. With few rows only every second lobe. */
function oakRows(count: number): Row[] {
  const lobes = count >= 6 ? OAK : OAK.filter((_, i) => i % 2 === 1);
  const rim = (foot: number, side: 1 | -1, isBay: boolean): [number, number] => {
    const [, out, up] = OAK.find(([at]) => at >= foot - 1e-6) ?? OAK.at(-1)!;
    const long = Math.hypot(out, up);
    let [far, y] = [0, foot + (side > 0 ? UNEVEN : 0)];
    while (far < 0.4 && oakSpot(far * side, y).rim > 0) [far, y] = [far + (out / long) * 0.004, y + (up / long) * 0.004];
    return [Math.max(far, STALK) * side, y - (isBay ? 0.004 : 0)];
  };
  return lobes.flatMap(([foot], i) => {
    const next = lobes[i + 1]?.[0] ?? 0.8;
    return [foot, (foot + next) / 2 + 0.008].map((at, k): Row => ({ mid: at, right: rim(at, 1, k === 1), left: rim(at, -1, k === 1) }));
  });
}

function solidBlade(kind: Exclude<LeafKind, "maple">, count: number): FlatLeaf {
  const { stalk, tip } = SHAPES[kind];
  const points: [number, number][] = [[-STALK, 0], [0, 0.004], [STALK, 0], [-STALK, stalk], [0, stalk], [STALK, stalk]];
  const faces: [number, number, number][] = [[0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4]];
  const rows = kind === "oak" ? oakRows(count) : smoothRows(kind, count);
  // The end of an oak leaf is a round lobe.
  if (kind === "oak") rows.push({ mid: 0.89, right: [0.071, 0.915], left: [-0.071, 0.915] });
  let [left, mid, right] = [3, 4, 5];
  for (const row of rows) {
    const at = points.push(row.left, [0, row.mid], row.right) - 3;
    faces.push([left, mid, at + 1], [left, at + 1, at], [mid, right, at + 2], [mid, at + 2, at + 1]);
    [left, mid, right] = [at, at + 1, at + 2];
  }
  const end = points.push([0, tip]) - 1;
  faces.push([left, mid, end], [mid, right, end]);
  return { points, faces };
}

function solidMaple(teeth: number): FlatLeaf {
  const { stalk } = SHAPES.maple;
  const points: [number, number][] = [[-STALK, 0], [STALK, 0], [0, stalk]];
  const faces: [number, number, number][] = [[0, 1, 2]];
  const stops = teeth > 5 ? [-2.65, -2.1, -1.78, -1.36, -1.05, -0.86, -0.64, -0.42, -0.2, 0, 0.2, 0.42, 0.64, 0.86, 1.05, 1.36, 1.78, 2.1, 2.65] : [-2.3, -1.78, -1.36, -0.86, -0.42, 0, 0.42, 0.86, 1.36, 1.78, 2.3];
  const first = points.length;
  for (const angle of stops) {
    const far = mapleReach(angle);
    points.push([Math.sin(angle) * far, stalk + Math.cos(angle) * far]);
  }
  for (let i = 0; i + 1 < stops.length; i++) faces.push([2, first + i + 1, first + i]);
  return { points, faces };
}

const known = new Map<string, FlatLeaf>();
function remembered(key: string, make: () => FlatLeaf): FlatLeaf {
  const found = known.get(key) ?? make();
  known.set(key, found);
  return found;
}
/** A leaf with its real outline. `count` rows of veins. */
export const solidLeaf = (kind: LeafKind, count: number): FlatLeaf => remembered(`${kind} ${count}`, () => (kind === "maple" ? solidMaple(count) : solidBlade(kind, count)));

/** A strip a little wider than the leaf at each height, for a picture with holes. */
export const cardFor = (kind: LeafKind, rows: number): FlatLeaf => remembered(`card ${kind} ${rows}`, () => {
  const rim = solidLeaf(kind, 24).points.map(([x, y]) => [Math.abs(x), y] as const);
  const { stalk } = SHAPES[kind];
  const stops = [0, stalk * 0.92, ...Array.from({ length: rows }, (_, i) => stalk + ((i + 1) / rows) * (1 - stalk) * 0.995)];
  const gap = (1 - stalk) / rows;
  const points = stops.flatMap((y, i): [number, number][] => {
    const near = rim.reduce((most, [x, at]) => (Math.abs(at - y) <= gap * 0.75 ? Math.max(most, x) : most), 0);
    const half = i === 0 ? 0.03 : Math.min(near * 1.05 + 0.02, 0.485);
    return [[-half, y], [-half / 2, y], [0, y], [half / 2, y], [half, y]];
  });
  const faces: [number, number, number][] = [];
  for (let r = 0; r + 1 < stops.length; r++) {
    for (let c = 0; c < 4; c++) {
      const [a, b] = [r * 5 + c, (r + 1) * 5 + c];
      if (c < 2) faces.push([a, a + 1, b], [a + 1, b + 1, b]);
      else faces.push([a, a + 1, b + 1], [a, b + 1, b]);
    }
  }
  return { points, faces };
});
