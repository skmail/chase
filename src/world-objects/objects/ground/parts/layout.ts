/**
 * Where each kind lies on a mixed piece of ground. The mesh and the picture ask the same functions, so both show the same place.
 *
 * With a seam number, everything near the edge of a tile depends only on its place in the world. When the kinds at the four corners are
 * named, one rule for all tiles lays the ground at the edges, and the own kinds of the tile stay in its middle.
 */
import { UNITS } from "../../../kit/draw.ts";
import { createNoise, type Noise } from "../../../kit/noise.ts";
import { GROUNDS, waveOf, type Kind } from "./kinds.ts";

export const WHERE = ["patches", "path, straight", "path, winding", "path, forked", "ring", "one side", "both sides", "islands", "low places", "high places", "map"] as const;
export type Where = (typeof WHERE)[number];
export interface Layer {
  kind: Kind;
  share: number;
  where: Where;
  scale: number;
  tone: number;
}
export interface Plan {
  width: number;
  depth: number;
  isPatch: boolean;
  seed: number;
  /** 0: the tile fits to copies of itself. Above it, to all tiles with the same number, by their place in the world. */
  seam: number;
  x: number;
  z: number;
  /** The first one covers everything, and the others lie on it. */
  layers: Layer[];
  /** Kinds at the corners: back left, back right, front left, front right. Null: the neighbours have the same settings. */
  corners: Kind[] | null;
  /** How far the own layers reach out from the middle, when there are corners. */
  middle: number;
  border: number;
  ragged: number;
  settle: number;
  water: number;
  tracks: number;
  footprints: number;
  hooves: number;
  glow: number;
}
/** The piece of ground alone, without its kinds. */
type Ground = Pick<Plan, "width" | "depth" | "isPatch" | "seed" | "seam" | "x" | "z">;
/** Noise in metres: how wide its clouds are, how many octaves, and a number for another one. */
export type Clouds = (x: number, z: number, wide: number, octaves: number, salt: number) => number;
type Reach = (x: number, z: number) => number;

export const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, from: number, to: number) => Math.min(Math.max(value, from), to);
/** The distance from the nearest copy of a line that comes again after each `period`. */
export const nearest = (value: number, period: number) => value - period * Math.round(value / period);
export function chance(a: number, b: number, salt: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Every tile has this noise on its edges, whatever its seed is. So each one fits to each other one. */
const EDGE_NOISE = 4711;
/** One unit of the noise is so many metres, so it comes again only after 16 km, and it never fills a table. */
const FAR = 16;

const kept = new Map<number, Noise>();
function noiseOf(seed: number): Noise {
  const known = kept.get(seed) ?? createNoise(seed);
  if (kept.size > 40) kept.clear();
  kept.set(seed, known);
  return known;
}

/** Noise by the place in the world. */
function worldClouds(seed: number, { x: px, z: pz }: Pick<Plan, "x" | "z">): Clouds {
  const noise = noiseOf(seed);
  return (x, z, wide, octaves, salt) => {
    let [sum, weight, total, across] = [0, 1, 0, Math.round((UNITS * FAR) / wide)];
    for (let i = 0; i < octaves; i++) {
      sum += noise.fbm((x + px + salt * 37.3) / FAR, (z + pz + salt * 71.9) / FAR, { across, up: across, octaves: 1 }) * weight;
      total += weight;
      weight *= 0.5;
      across *= 2;
    }
    return sum / total;
  };
}

/** Noise in metres. On a tile it is the same on the edges of all tiles, and inside it belongs to the seed. */
export function createClouds(plan: Ground): Clouds {
  const { isPatch, width, depth, seed, seam } = plan;
  if (isPatch) {
    const own = noiseOf(seed);
    const period = Math.max(width, depth, 6) * 1.3;
    return (x, z, wide, octaves, salt) => {
      const across = Math.max(Math.round(period / wide), 2);
      return own.fbm((x / period + salt * 0.137) * UNITS, (z / period + salt * 0.271) * UNITS, { across, up: across, octaves });
    };
  }
  const reach = Math.min(width, depth) * 0.32;
  // The last hand of a tile in the world belongs to its edge alone, because a picture and a normal look a little to both sides.
  const start = seam > 0 ? Math.min(0.06, reach / 4) : 0;
  const periodic = (noise: Noise): Clouds => (x, z, wide, octaves, salt) =>
    noise.fbm((x / width + 0.5 + salt * 0.137) * UNITS, (z / depth + 0.5 + salt * 0.271) * UNITS, { across: Math.max(Math.round(width / wide), 1), up: Math.max(Math.round(depth / wide), 1), octaves });
  const [edges, own] = seam > 0 ? [worldClouds(seam, plan), worldClouds(seed, plan)] : [periodic(noiseOf(EDGE_NOISE)), periodic(noiseOf(seed))];
  return (...at) => {
    const inside = smooth(start, reach, Math.min(width / 2 - Math.abs(at[0]), depth / 2 - Math.abs(at[1])));
    if (inside <= 0) return edges(...at);
    return inside >= 1 ? own(...at) : mix(edges(...at), own(...at), inside);
  };
}

/** Lines that run through a tile along z: paths, tracks, and the way that somebody walked. They meet the next tile. */
export function laneOf(plan: Plan, clouds: Clouds, wide: number, by: number, salt: number): (z: number) => number {
  const line = plan.seam > 0 && !plan.isPatch ? worldClouds(plan.seam, { ...plan, x: 0 }) : clouds;
  return (z) => line(0, z, wide, 1, salt) * by;
}

/** Round islands or fields with straight borders, in squares of the world. */
function scattered(plan: Plan, share: number, clouds: Clouds, salt: number, isMap: boolean): Reach {
  const { width, depth, x: px, z: pz, seam, seed } = plan;
  const wide = isMap ? 1.7 : 1.25;
  const [columns, rows] = [Math.max(Math.round(width / wide), 1), Math.max(Math.round(depth / wide), 1)];
  const [cw, ch] = [width / columns, depth / rows];
  const cell = Math.min(cw, ch);
  const own = (n: number, count: number) => (seam > 0 ? n : ((n % count) + count) % count);
  const number = (seam || seed) + salt * 101;
  return (x, z) => {
    const [gx, gz] = [(x + px + width / 2) / cw, (z + pz + depth / 2) / ch];
    let [island, isIn, isOut] = [-3, 2 * cell, 2 * cell];
    for (let j = Math.floor(gz) - 1; j <= Math.floor(gz) + 1; j++) {
      for (let i = Math.floor(gx) - 1; i <= Math.floor(gx) + 1; i++) {
        const [a, b] = [own(i, columns), own(j, rows)];
        const away = Math.hypot((i + 0.2 + 0.6 * chance(a, b, number) - gx) * cw, (j + 0.2 + 0.6 * chance(a, b, number + 1) - gz) * ch);
        const id = chance(a, b, number + 2);
        island = Math.max(island, cell * (0.2 + 0.5 * id) * Math.sqrt(share * 1.9) - away);
        if (id < share) isIn = Math.min(isIn, away);
        else isOut = Math.min(isOut, away);
      }
    }
    return isMap ? (isOut - isIn) / 2 : island + clouds(x, z, 0.8, 2, salt) * 0.22;
  };
}

/** A path with a second one that leaves it to the right and one that comes in from the left, so forks meet over the edges. */
function forked({ width, depth }: Plan, half: number, lane: (z: number) => number): Reach {
  const ends = -depth * 0.26;
  return (x, z) => {
    const off = nearest(x - lane(z), width);
    const side = off > 0 ? off / (width / 2 - lane(z)) : off / (-width / 2 - lane(z));
    const at = mix(off > 0 ? depth * 0.1 : -depth * 0.46, ends, smooth(0, 1, side));
    return Math.max(half - Math.abs(off), half * 0.72 - Math.abs(nearest(z - at, depth)) * 0.86);
  };
}

/** All paths of a tile share one line, so gravel lies in the middle of the earth that feet laid bare. */
export const PATH = 13;
/** How far a place lies inside the border of a layer, about in metres. Below 0 it is outside. */
function reachOf(plan: Plan, layer: Layer, clouds: Clouds, salt: number): Reach {
  const { width, depth, isPatch } = plan;
  const { share, where } = layer;
  if (share <= 0) return () => -10;
  if (share >= 1) return () => 10;
  const size = Math.min(width, depth);
  const swell = clamp(size * 0.42, 0.5, 7);
  const half = (share * width) / 2;
  const more = (share * 2 - 1) * 0.55;
  const lane = laneOf(plan, clouds, where === "path, straight" ? 1.4 : 3.1, where === "path, straight" ? 0.12 : Math.min(width * 0.42, 1.6), PATH);
  const ways: Record<Where, () => Reach> = {
    patches: () => {
      // Under one object the other kind comes in from the rim.
      if (isPatch) return (x, z) => (Math.hypot(x / width, z / depth) * 2 - 1.12 + share * 1.15 + clouds(x, z, Math.max(swell * 0.9, 0.5), 3, salt) * 0.34) * size * 0.5;
      return (x, z) => (clouds(x, z, Math.max(swell * 0.9, 0.5), 3, salt) + more) * swell * 0.55;
    },
    "path, straight": () => (x, z) => half - Math.abs(nearest(x - lane(z), width)),
    "path, winding": () => (x, z) => half - Math.abs(nearest(x - lane(z), width)),
    "path, forked": () => forked(plan, half, (z) => lane(z) * 0.4),
    // It ends before the edges, so the next tile starts without it.
    ring: () => (x, z) => half * 0.5 - Math.abs(Math.hypot(x, z) - size * 0.3 + clouds(x, z, 1, 2, salt) * size * 0.07) - smooth(0.84, 0.97, Math.max(Math.abs(x) / width, Math.abs(z) / depth) * 2) * size,
    "one side": () => (x, z) => x - (0.5 - share) * width + clouds(x, z, 1.5, 2, salt) * 0.32,
    "both sides": () => (x, z) => half - Math.abs(nearest(x - width / 2, width)) + clouds(x, z, 1.1, 2, salt) * 0.2,
    islands: () => scattered(plan, share, clouds, salt, false),
    "low places": () => (x, z) => (more - clouds(x, z, swell, 2, 0)) * swell * 0.55,
    "high places": () => (x, z) => (more + clouds(x, z, swell, 2, 0)) * swell * 0.55,
    map: () => scattered(plan, share, clouds, salt, true),
  };
  return ways[where]();
}

type Fill = (x: number, z: number, out: Float64Array) => void;
/** Soft functions change little from one point of a picture to the next, so they are worked out every few centimetres. */
const STEP = 0.03;
/** The same functions, read from a net that ends at the edges of the tile, so two tiles read the same points there. */
export function onNet({ width, depth }: Plan, count: number, fill: Fill): Fill {
  const [across, down] = [Math.max(Math.round(width / STEP), 8), Math.max(Math.round(depth / STEP), 8)];
  const [sx, sz] = [width / across, depth / down];
  // The picture is a square around the piece, and wider than it.
  const [mx, mz] = [sx, sz].map((step) => Math.ceil((Math.max(width, depth) * 0.6) / step) + 2) as [number, number];
  const columns = mx * 2 + 1;
  const table = new Float32Array(columns * (mz * 2 + 1) * count).fill(NaN);
  const room = new Float64Array(8);
  // An odd number of steps has its middle between two points.
  const [ox, oz] = [(across % 2) / 2, (down % 2) / 2];
  const pointAt = (i: number, j: number): number => {
    const at = (j * columns + i) * count;
    if (!Number.isNaN(table[at])) return at;
    fill((i - mx + ox) * sx, (j - mz + oz) * sz, room);
    for (let k = 0; k < count; k++) table[at + k] = room[k]!;
    return at;
  };
  return (x, z, out) => {
    const [u, v] = [clamp(x / sx - ox + mx, 0, mx * 2 - 0.01), clamp(z / sz - oz + mz, 0, mz * 2 - 0.01)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const [a, b, c, d] = [pointAt(i, j), pointAt(i + 1, j), pointAt(i, j + 1), pointAt(i + 1, j + 1)];
    for (let k = 0; k < count; k++) out[k] = (table[a + k]! * (1 - s) + table[b + k]! * s) * (1 - t) + (table[c + k]! * (1 - s) + table[d + k]! * s) * t;
  };
}

/** The rule at the edges is the same for all tiles, whatever they set. */
const RULE = { border: 0.35, ragged: 0.5, settle: 1, scale: 1, tone: 0 };
/** Below this distance nothing grows. */
export const NOWHERE = -5;
/** This far from a border nothing of the other kind is left. */
const SURE = 1.2;

/** What the mesh needs to know about the kinds at a place, mixed by their shares. */
export interface Mixed {
  swell: number;
  rough: number;
  lift: number;
}
export interface Layout {
  plan: Plan;
  clouds: Clouds;
  own: readonly Layer[];
  /** The kinds at the corners, from the lowest to the one that lies over all others. */
  corner: readonly Layer[];
  /** Fills `out` with how far a place lies inside each layer, in metres. */
  reach(isCorner: boolean, x: number, z: number, out: Float64Array): void;
  /** The same for the own part of the tile. */
  ownReach(x: number, z: number): number;
  /** Small bays of a ragged border, in metres. */
  bays(x: number, z: number): number;
  /** 1 where the tile follows its own settings, 0 on its edges when it has corners. */
  isOwn(x: number, z: number): number;
  mixedAt(x: number, z: number): Mixed;
  /** Distance inside the border of what grows, or null without such a border. */
  verge(x: number, z: number): number | null;
}

function cornerLayers({ corners }: Plan): { layers: Layer[]; at: number[][] } {
  if (!corners) return { layers: [], at: [] };
  const kinds = [...new Set(corners)].sort((a, b) => GROUNDS[a].over - GROUNDS[b].over);
  return { layers: kinds.map((kind) => ({ kind, share: 1, where: "patches", scale: RULE.scale, tone: RULE.tone })), at: kinds.map((kind) => [0, 1, 2, 3].filter((n) => corners[n] === kind)) };
}

const grows = ({ kind }: Layer) => GROUNDS[kind].grows === true;
export function createLayout(plan: Plan): Layout {
  const { width, depth, middle, layers } = plan;
  const clouds = createClouds(plan);
  const rule = plan.seam > 0 ? worldClouds(plan.seam, plan) : clouds;
  const reaches = layers.map((layer, i) => (i === 0 ? () => 10 : reachOf(plan, layer, clouds, [3, 3, 13, 23][i]!)));
  const { layers: corner, at } = cornerLayers(plan);
  const start = 0.1 + 0.85 * (1 - middle);

  const reachCorners = (x: number, z: number, out: Float64Array): void => {
    const [u, v] = [smooth(0, 1, x / width + 0.5), smooth(0, 1, z / depth + 0.5)];
    const parts = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
    let below = 0;
    for (let k = 0; k < corner.length; k++) {
      let part = 0;
      for (const n of at[k]!) part += parts[n]!;
      below += part;
      // Its share among the kinds under it: the lowest one that is there covers everything, and one that is not there is gone.
      const g = part <= 0 ? -1 : (part / below) * 2 - 1;
      out[k] = g >= 1 ? 10 : (g + rule(x, z, 1.5, 3, 50 + GROUNDS[corner[k]!.kind].over) * 0.8 * (1 - g * g)) * SURE;
    }
  };
  const ownReach = (x: number, z: number): number => {
    if (corner.length === 0) return 10;
    if (middle <= 0) return -10;
    const inside = 1 - Math.max(Math.abs(x) / width, Math.abs(z) / depth) * 2;
    const g = clamp((inside - start) / Math.min(start - 0.02, 0.35), -1, 1);
    return (g + clouds(x, z, 1.2, 3, 41) * 0.8 * (1 - g * g)) * SURE;
  };
  const reach = (isCorner: boolean, x: number, z: number, out: Float64Array): void => {
    if (isCorner) reachCorners(x, z, out);
    else for (let i = 0; i < reaches.length; i++) out[i] = reaches[i]!(x, z);
  };
  const isOwn = (x: number, z: number) => (corner.length === 0 ? 1 : smooth(0, 0.5, 1 - (Math.abs(x) / width) * 2) * smooth(0, 0.5, 1 - (Math.abs(z) / depth) * 2));

  const room = new Float64Array(8);
  const stackAt = (all: readonly Layer[], x: number): Mixed => {
    const mixed = { swell: 0, rough: 0, lift: 0 };
    all.forEach(({ kind, scale }, i) => {
      const { swell, rough, lift } = GROUNDS[kind];
      const share = i === 0 ? 1 : smooth(-0.1, 0.1, room[i]!);
      if (share === 0) return;
      mixed.swell = mix(mixed.swell, swell, share);
      mixed.rough = mix(mixed.rough, rough, share);
      mixed.lift = mix(mixed.lift, lift + waveOf(kind, (x + plan.x) / scale) * scale, share);
    });
    return mixed;
  };
  const mixedAt = (x: number, z: number): Mixed => {
    const share = smooth(-0.1, 0.1, ownReach(x, z));
    reach(false, x, z, room);
    const own = stackAt(layers, x);
    if (share >= 1) return own;
    reach(true, x, z, room);
    const other = stackAt(corner, x);
    return { swell: mix(other.swell, own.swell, share), rough: mix(other.rough, own.rough, share), lift: mix(other.lift, own.lift, share) };
  };
  const verges = layers.flatMap((layer, i) => (i > 0 && grows(layer) !== grows(layers[0]!) ? [{ i, way: grows(layer) ? 1 : -1 }] : []));
  const verge = (x: number, z: number): number | null => {
    if (ownReach(x, z) < 0) {
      // Among the kinds of the corners it grows on the grass itself, and nowhere else.
      reachCorners(x, z, room);
      const top = corner.findLastIndex((_, k) => room[k]! > 0);
      return top >= 0 && grows(corner[top]!) ? 0.08 : NOWHERE;
    }
    if (verges.length === 0) return null;
    const all = verges.map(({ i, way }) => reaches[i]!(x, z) * way);
    return all.reduce((best, value) => (Math.abs(value) < Math.abs(best) ? value : best));
  };
  const bays = (x: number, z: number) => clouds(x, z, 0.32, 2, 4) * 0.26 + clouds(x, z, 0.085, 2, 5) * 0.11;
  return { plan, clouds, own: layers, corner, reach, ownReach, bays, isOwn, mixedAt, verge };
}

export const cornerRule = RULE;
