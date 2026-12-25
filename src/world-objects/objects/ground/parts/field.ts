/** What the ground is like at any place: its height, where the second kind lies, and its tone. */
import type { Rng } from "../../../kit/rng.ts";
import { GROUNDS, TILE, waveOf, type Kind } from "./kinds.ts";
import { mix, smooth, type Clouds, type Layout } from "./layout.ts";

export interface Settings {
  kind: Kind;
  second: Kind;
  blend: number;
  isPatch: boolean;
  width: number;
  depth: number;
  relief: number;
  level: number;
  hollows: number;
  tracks: number;
  wet: number;
  tone: number;
  exaggeration: number;
  /** It has one picture of its own with all kinds. */
  isMixed: boolean;
  /** How large the drawing of the only kind is. */
  scale: number;
}
export interface Field {
  settings: Settings;
  height(x: number, z: number): number;
  /** Above 0 there is the second kind. About the distance from the border in metres. */
  second(x: number, z: number): number;
  /** The same without its small bays. */
  secondNear(x: number, z: number): number;
  /** The distance inside the border of what grows, in metres, or null without such a border. */
  verge(x: number, z: number): number | null;
  /** 1 where the tile follows its own settings, 0 on edges that follow the rule for all tiles. */
  isOwn(x: number, z: number): number;
  /** 0 in the middle, 1 at the rim of a patch. For a tile it is 1 on its edges. */
  rim(x: number, z: number): number;
  /** Where the rim of a patch lies in a direction. */
  rimAt(angle: number): [number, number];
  /** How deep a puddle is, 0 to 1. */
  hollow(x: number, z: number): number;
  /** Soft tones: light and warmth, about -1 to 1. */
  tones(x: number, z: number): [number, number];
  /** Bends the texture a little, in metres, so nobody sees it repeat. */
  sway(x: number, z: number): [number, number];
}

/** A narrower tile cannot hold a whole picture without squeezing it, so it shows a part, there and back. */
const NARROW = 1.25;
/** The place on the picture, in metres. It repeats a whole number of times on a tile, so it goes on over every edge. */
export function along(place: number, side: number, scale: number): number {
  const tile = TILE * scale;
  return side < NARROW * scale ? Math.abs(place) : (place / side + 0.5) * Math.max(Math.round(side / tile), 1) * tile;
}
/** What the ground does at an edge with named corners: the swells of plain earth, by the place in the world. */
const EDGE = { high: 0.0375, wide: 1.7, light: 1.4, warm: 2 };

/** More bays than this around a patch are finer than its net. */
const MOST_BAYS = 100;

/** The uneven outline of a patch: broad lobes with small bays. It fills its width and depth exactly. */
function createOutline({ width, depth }: Settings, rng: Rng) {
  const size = Math.min(width, depth);
  const waves = [2, 3, 4, 5, 7].map((count) => ({ count, by: rng.range(0.4, 1) * 0.085 / Math.sqrt(count), from: rng.range(0, 7) }));
  const around = (Math.PI * (width + depth)) / 2;
  for (const long of [0.42, 0.25, 0.15, 0.09].filter((wide) => around / wide < MOST_BAYS)) waves.push({ count: Math.max(Math.round(around / long), 8), by: Math.min((long * 0.075) / size, 0.02) * rng.range(0.7, 1), from: rng.range(0, 7) });
  const reach = (angle: number) => waves.reduce((sum, { count, by, from }) => sum + Math.sin(angle * count + from) * by, 1);
  const ends = { left: 0, right: 0, near: 0, far: 0 };
  for (let i = 0; i < 1440; i++) {
    const angle = (i / 1440) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * reach(angle), Math.sin(angle) * reach(angle)];
    ends.left = Math.min(ends.left, x);
    ends.right = Math.max(ends.right, x);
    ends.near = Math.min(ends.near, z);
    ends.far = Math.max(ends.far, z);
  }
  const [sx, sz] = [width / (ends.right - ends.left), depth / (ends.far - ends.near)];
  const [mx, mz] = [(ends.right + ends.left) / 2, (ends.far + ends.near) / 2];
  return {
    at: (angle: number): [number, number] => [(Math.cos(angle) * reach(angle) - mx) * sx, (Math.sin(angle) * reach(angle) - mz) * sz],
    middle: [-mx * sx, -mz * sz] as const,
    part: (x: number, z: number) => {
      const [qx, qz] = [x / sx + mx, z / sz + mz];
      return Math.hypot(qx, qz) / reach(Math.atan2(qz, qx));
    },
  };
}

/** Puddles, and the ruts of a cart, which need 1.3 m. A narrow piece has one path. */
function createHollows({ hollows, width }: Settings, clouds: Clouds, swell: number) {
  const ruts = width > 2 ? [-0.66, 0.66] : [0];
  const hollowAt = (x: number, z: number) => (hollows > 0 ? smooth(0.02, 0.24, clouds(x, z, swell * 0.7, 2, 6) + (hollows - 1) * 0.24) : 0);
  const rutAt = (x: number, z: number) => {
    const from = x + clouds(x, z, 1.6, 1, 7) * 0.09;
    let deep = 0;
    for (const at of ruts) {
      const off = Math.abs(from - at) / 0.13;
      deep += Math.exp(-(off ** 4)) - 0.35 * Math.exp(-(((off - 1.75) / 0.6) ** 2));
    }
    return deep;
  };
  return { hollowAt, rutAt };
}

/** Soft tones by the place in the tile, and on edges that follow the rule, by the place in the world. */
function createTones({ width, depth }: Settings, clouds: Clouds, isOwn: (x: number, z: number) => number): Field["tones"] {
  const size = Math.min(width, depth);
  return (x, z) => {
    const own = isOwn(x, z);
    const mine: Place = own > 0 ? [clouds(x, z, Math.max(size * 0.3, 0.8), 3, 8), clouds(x, z, Math.max(size * 0.5, 1.2), 2, 9)] : [0, 0];
    if (own >= 1) return [...mine];
    return [mix(clouds(x, z, EDGE.light, 3, 8), mine[0], own), mix(clouds(x, z, EDGE.warm, 2, 9), mine[1], own)];
  };
}

type Place = readonly [number, number];
/** `layout` is there for ground with a picture of its own. */
export function createField(settings: Settings, rng: Rng, clouds: Clouds, layout: Layout | null): Field & { middle: Place } {
  const { kind, second, blend, isPatch, width, depth, relief, hollows, tracks, exaggeration, scale } = settings;
  const outline = createOutline(settings, rng.fork("outline"));
  const size = Math.min(width, depth);
  const [one, two] = [GROUNDS[kind], GROUNDS[second]];
  const swell = Math.min(Math.max(size * 0.42, 0.5), 7);
  const level = Math.min(settings.level, 0.9);
  /** A small piece has low swells, or it would be all slopes. */
  const fit = Math.min(size / 1.6, 1);
  const hasSecond = !layout && blend > 0 && second !== kind;

  const rim = (x: number, z: number) => (isPatch ? outline.part(x, z) : Math.max(Math.abs(x) / width, Math.abs(z) / depth) * 2);
  const secondNear = (x: number, z: number) => {
    if (!hasSecond) return -10;
    if (blend >= 1) return 10;
    const cloud = clouds(x, z, Math.max(swell * 0.9, 0.5), 3, 3);
    // Under one object the second kind comes in from the rim.
    if (isPatch) return (rim(x, z) - 1.12 + blend * 1.15 + cloud * 0.34) * size * 0.5;
    return (cloud + (blend * 2 - 1) * 0.55) * swell * 0.55;
  };
  const bays = (x: number, z: number) => clouds(x, z, 0.3, 2, 4) * 0.13 + clouds(x, z, 0.085, 2, 5) * 0.055;
  const secondAt = (x: number, z: number) => {
    const near = secondNear(x, z);
    return Math.abs(near) > 1 ? near : near + bays(x, z);
  };
  /** How much of the relief is there: nothing in the middle of a patch and nothing at its rim. */
  const windowAt = (r: number) => (isPatch ? smooth(level, mix(level, 1, 0.55), r) * smooth(1, mix(level, 1, 0.5), r) : 1);
  const { hollowAt, rutAt } = createHollows(settings, clouds, swell);

  // Ruts and puddles need something to be deep in: nothing lies under y = 0.
  const raised = fit * 0.021 * Math.max(Math.min(hollows * 2, 1), tracks);
  /** The only kind has the ridges of its picture, and two kinds have the mean of both. */
  const mixedAt = (x: number, z: number) => {
    if (layout) return layout.mixedAt(x, z);
    const share = hasSecond ? smooth(-0.06, 0.06, secondNear(x, z)) : 0;
    const wave = isPatch || hasSecond ? 0 : waveOf(kind, (along(x, width, scale) + swayAt(x, z)[0]) / scale) * scale;
    return { swell: mix(one.swell, two.swell, share), rough: mix(one.rough, two.rough, share), lift: mix(one.lift, two.lift, share) + wave };
  };
  const swayAt = (x: number, z: number): [number, number] => [clouds(x, z, 1.5, 1, 10) * 0.1, clouds(x, z, 1.5, 1, 11) * 0.1];
  const isOwn = (x: number, z: number) => layout?.isOwn(x, z) ?? 1;
  const ownHeight = (x: number, z: number, r: number) => {
    const { swell: tall, rough, lift } = mixedAt(x, z);
    const high = 0.125 * fit * relief * (1 + exaggeration * 0.4) * tall;
    const broad = clouds(x, z, swell, 2, 0);
    const fine = clouds(x, z, Math.max(swell * 0.2, 0.22), 3, 1) * rough;
    const open = windowAt(r);
    let y = high * Math.min(Math.max(0.46 + broad * 0.72 + fine * 0.3, 0), 1) * open;
    // A narrow patch has no room for the high ridges of a field.
    const flat = Math.min(lift, 0.02);
    y += isPatch ? (flat + (lift - flat) * fit * fit) * (0.25 + 0.75 * open) : lift;
    y += raised * open;
    const hollow = hollowAt(x, z) * (isPatch ? open : 1);
    y = mix(y, 0.006, hollow * Math.min(hollows * 2, 1));
    if (tracks > 0) y -= rutAt(x, z) * 0.045 * fit * tracks * (isPatch ? open : 1);
    return { y, open };
  };
  const height = (x: number, z: number) => {
    const r = rim(x, z);
    if (isPatch && r >= 1) return 0;
    const own = isPatch ? 1 : isOwn(x, z);
    const { y, open } = own > 0 ? ownHeight(x, z, r) : { y: 0, open: 1 };
    if (own < 1) {
      const { swell: tall, lift } = mixedAt(x, z);
      return Math.max(mix(EDGE.high * (0.46 + clouds(x, z, EDGE.wide, 2, 0) * 0.72) * tall + lift, y, own), 0) + 0.002;
    }
    if (!isPatch) return Math.max(y, 0) + 0.002;
    // Inside it lies a little above y = 0, so a floor at 0 does not cut through it.
    const inside = clouds(x, z, 0.5, 2, 2) * 0.008 * Math.min(relief, 1) * (1 - open);
    return Math.max(y + 0.004 + inside, 0.0015) * smooth(1, 0.86, r);
  };
  return {
    settings,
    middle: outline.middle,
    height,
    second: secondAt,
    secondNear,
    rim,
    rimAt: outline.at,
    verge: (x, z) => (layout ? layout.verge(x, z) : hasSecond ? secondNear(x, z) : null),
    isOwn,
    hollow: (x, z) => (hollowAt(x, z) + Math.min(Math.max(rutAt(x, z), 0), 1) * tracks * 0.6) * isOwn(x, z),
    tones: createTones(settings, clouds, isOwn),
    sway: swayAt,
  };
}
