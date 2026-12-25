/**
 * One picture of a piece of ground with several kinds. Two kinds never fade into each other: the one that lies over the other fills its
 * low places first, so sand comes into the joints between stones long before it covers them.
 */
import type { SurfaceSpec } from "../../../kit/describe.ts";
import { UNITS, type Pixel, type TextureVars } from "../../../kit/draw.ts";
import { createNoise, type Noise } from "../../../kit/noise.ts";
import { hash } from "../../../kit/rng.ts";
import { GROUNDS, TILE, type Kind } from "../parts/kinds.ts";
import { chance, clamp, cornerRule, createLayout, laneOf, mix, nearest, onNet, PATH, smooth, type Layer, type Layout, type Plan } from "../parts/layout.ts";
import { nothing } from "./soil.ts";

/** The picture is wider than the ground, so shadows at the edge of a tile come from what lies there in the world, and not from the other side. */
const WIDER = 8 / 7;
/** Outside the ground the picture goes over into its other side, because every picture repeats. In units. */
const TURNS = 12;

/** What is at one place: colour, height in metres, the height without its own relief, how high that relief is, and how soft it is. */
interface Place {
  r: number;
  g: number;
  b: number;
  height: number;
  base: number;
  relief: number;
  soft: number;
}
const newPlace = (): Place => ({ r: 0, g: 0, b: 0, height: 0, base: 0, relief: 0.01, soft: 0 });

/** Fields along one side of a kind, and the points that are looked at in each. */
const [FIELDS, POINTS] = [8, 8];
const CHANNELS = 4;
/** A kind as it lies on the ground alone: its mean tones, and how much softer its grain is than its drawing. The numbers are those of `softenGrain` in the kit. */
interface Look {
  means: Float64Array;
  whole: readonly [number, number, number, number];
  soft: number;
  relief: number;
}
const looks = new Map<string, Look>();
const baseOf = (kind: Kind): [number, number, number] => {
  const rgb = parseInt(GROUNDS[kind].color.slice(1), 16);
  return [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
};
const BASES = new Map(Object.keys(GROUNDS).map((kind) => [kind, baseOf(kind as Kind)]));

function lookOf(kind: Kind): Look {
  const known = looks.get(kind);
  if (known) return known;
  const [size, noise] = [FIELDS * POINTS, createNoise(hash(`ground ${kind}`), 512)];
  const points = Array.from({ length: size * size }, (_, i) => {
    const point = GROUNDS[kind].pixel((((i % size) + 0.5) / size) * UNITS, ((Math.floor(i / size) + 0.5) / size) * UNITS, noise, BASES.get(kind)!, {});
    return [point[0], point[1], point[2], clamp(point[3], 0, 1)];
  });
  const means = new Float64Array(FIELDS * FIELDS * CHANNELS);
  const fieldOf = (i: number) => (Math.floor(i / size / POINTS) * FIELDS + Math.floor((i % size) / POINTS)) * CHANNELS;
  points.forEach((point, i) => point.forEach((value, c) => (means[fieldOf(i) + c]! += value / POINTS ** 2)));
  const whole = [0, 1, 2, 3].map((c) => points.reduce((sum, point) => sum + point[c]!, 0) / points.length) as [number, number, number, number];
  const [tone, high] = [[0, 1, 2], [3]].map((channels) => points.reduce((sum, point, i) => sum + Math.abs(channels.reduce((all, c) => all + point[c]! - means[fieldOf(i) + c]!, 0)) / channels.length, 0) / points.length) as [number, number];
  const look = { means, whole, soft: clamp(4 / (tone || 1), 0.4, 1), relief: Math.max(high * 2.4, 0.03) };
  looks.set(kind, look);
  return look;
}

const near: [number, number, number, number] = [0, 0, 0, 0];
/** The mean tones around a point, without a step between two fields. */
function readMeans({ means }: Look, u: number, v: number): void {
  const [x, y] = [(u / UNITS) * FIELDS - 0.5 + FIELDS, (v / UNITS) * FIELDS - 0.5 + FIELDS];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [s, t] = [x - i, y - j];
  const [left, right, top, low] = [(i % FIELDS) * CHANNELS, ((i + 1) % FIELDS) * CHANNELS, (j % FIELDS) * FIELDS * CHANNELS, ((j + 1) % FIELDS) * FIELDS * CHANNELS];
  for (let c = 0; c < CHANNELS; c++) near[c] = (means[top + left + c]! * (1 - s) + means[top + right + c]! * s) * (1 - t) + (means[low + left + c]! * (1 - s) + means[low + right + c]! * s) * t;
}
const isForm = (value: number, from: number, sure: number) => clamp((Math.abs(value) - from) / (sure - from), 0, 1);
const inTile = (metres: number) => {
  const part = metres / TILE;
  return Math.min((part - Math.floor(part)) * UNITS, UNITS - 1e-6);
};

type Reach = (x: number, z: number) => number;
type Fill = (x: number, z: number, out: Float64Array) => void;
/** All that stays the same for a whole picture. */
interface Scene {
  layout: Layout;
  readers: Map<Layer, Reader>;
  /** How far a place lies inside each layer, for the own kinds and for those at the corners. */
  own: Fill;
  corner: Fill;
  ownReach: Reach;
  /** What a kind reads for itself. */
  vars: TextureVars;
  metres: number;
  pixels: number;
  /** The height of black and white, in metres. */
  low: number;
  high: number;
  wet: Reach;
  marks: ((x: number, z: number, at: Place) => void)[];
}

/** All that stays the same for a layer. */
interface Reader {
  ground: (typeof GROUNDS)[Kind];
  look: Look;
  base: readonly [number, number, number];
  noise: Noise;
}
function readerOf(scene: Scene, layer: Layer): Reader {
  const known = scene.readers.get(layer);
  if (known) return known;
  const { kind, scale } = layer;
  // A drawing leaves out what is finer than the points of the picture, so it must know how many of them it has.
  const noise = createNoise(hash(`ground ${kind}`), Math.max(Math.round((scene.pixels * TILE * scale) / scene.metres), 16));
  const made = { ground: GROUNDS[kind], look: lookOf(kind), base: BASES.get(kind)!, noise };
  scene.readers.set(layer, made);
  return made;
}

/** One kind alone, at a place of the world. */
function readKind(scene: Scene, layer: Layer, x: number, z: number, out: Place): void {
  const { scale, tone } = layer;
  const { ground, look, base, noise } = readerOf(scene, layer);
  const { deep, even, soft } = ground;
  const [u, v] = [inTile(x / scale), inTile(z / scale)];
  const point = ground.pixel(u, v, noise, base, scene.vars);
  readMeans(look, u, v);
  const high = clamp(point[3], 0, 1) - near[3];
  const light = (point[0] + point[1] + point[2] - near[0] - near[1] - near[2]) / 3;
  const kept = look.soft + (1 - look.soft) * Math.max(isForm(high, 0.086, 0.235), isForm(light, 45, 95));
  const [all, warm] = [1 + tone * 0.24, tone * 0.05];
  const colour = (c: 0 | 1 | 2) => mix(near[c], look.whole[c], even) + (point[c] - near[c]) * kept;
  out.r = colour(0) * all * (1 + warm);
  out.g = colour(1) * all;
  out.b = colour(2) * all * (1 - warm * 1.3);
  out.height = (near[3] - look.whole[3] + high * kept) * deep * scale;
  out.base = 0;
  out.relief = Math.max(look.relief * deep * scale, 0.003);
  out.soft = soft;
}

/** How much the relief below and the relief of its own move a border, and how sharp it is. */
const [DIP, RISE, SHARP] = [0.8, 0.3, 0.11];
/** From this level on nothing of the kind below is left. */
const FULL = DIP + RISE + SHARP;
/** -1 in the deepest gaps of a place, 1 on its highest points. */
const gapOf = ({ height, base, relief }: Place) => clamp((height - base) / relief, -1, 1);
/** Lays `over` on `under`. `level` rises over the border: at -1 only the deepest gaps are filled, at 1 everything is covered. */
function cover(under: Place, over: Place, level: number, settle: number): void {
  const own = clamp((over.height - over.base) / over.relief, -1, 1);
  const share = smooth(-SHARP, SHARP, level - settle * gapOf(under) * DIP + own * RISE);
  if (share <= 0) return;
  const relief = over.height - over.base;
  const filled = under.base + clamp(level * 1.25, -1.5, 1.5) * under.relief + relief;
  // A thin coat follows what lies under it.
  const coat = mix(under.height, under.base, smooth(0.5, 2.2, level) * 0.6) + 0.004 + relief * 0.7;
  // Where it covers everything it lies as if it were alone, or there would be a step at the end of the border.
  const rest = mix(mix(coat, filled, Math.max(settle, 0)), over.height, smooth(0.35, FULL, level));
  under.r = mix(under.r, over.r, share);
  under.g = mix(under.g, over.g, share);
  under.b = mix(under.b, over.b, share);
  under.height = mix(under.height, rest, share);
  const deep = smooth(-0.4, FULL, level);
  under.base = mix(under.base, rest - relief, share * deep);
  under.relief = mix(under.relief, over.relief, share * deep);
  under.soft = mix(under.soft, over.soft, share);
}

/** The most that a small bay moves a border, in metres. */
const BAY = 0.3;
const widthOf = (border: number) => 0.016 + border * border * 0.95;
const copy = (from: Place, to: Place) => Object.assign(to, from);

const rooms = { reach: new Float64Array(8), one: newPlace(), two: newPlace(), all: newPlace() };
/** All layers of the tile's own kinds, or of the kinds at its corners. */
function readStack(scene: Scene, isCorner: boolean, x: number, z: number, out: Place): void {
  const { layout } = scene;
  const { plan } = layout;
  const { reach, one } = rooms;
  const layers = isCorner ? layout.corner : layout.own;
  const { border, ragged, settle } = isCorner ? cornerRule : plan;
  const wide = widthOf(border);
  (isCorner ? scene.corner : scene.own)(x, z, reach);
  // Further away than this the small bays cannot change anything.
  const near = Math.min(FULL * wide + BAY * ragged * 2, 1.2);
  let bays = NaN;
  let first = 0;
  for (let i = 1; i < layers.length; i++) {
    const far = reach[i]!;
    if (Math.abs(far) < near) {
      if (Number.isNaN(bays)) bays = layout.bays(x, z) * ragged * 2;
      reach[i] = far + bays * (1 - smooth(0.7, 1.2, Math.abs(far)));
    }
    reach[i]! /= wide;
    if (reach[i]! >= FULL) first = i;
  }
  const [wx, wz] = [x + plan.x, z + plan.z];
  readKind(scene, layers[first]!, wx, wz, out);
  for (let i = first + 1; i < layers.length; i++) {
    if (reach[i]! <= -FULL) continue;
    // A hard kind never lies over a soft one: there the soft one ends, and the hard one comes out from under it.
    const isOver = GROUNDS[layers[i]!.kind].over >= GROUNDS[layers[0]!.kind].over;
    // Not even its highest blades come up here.
    if (isOver && reach[i]! - settle * gapOf(out) * DIP + RISE <= -SHARP) continue;
    readKind(scene, layers[i]!, wx, wz, one);
    if (isOver) cover(out, one, reach[i]!, settle);
    else {
      cover(one, out, -reach[i]!, settle);
      copy(one, out);
    }
  }
}

/** Own kinds in the middle of a tile, and the kinds of its corners around them. */
function readGround(scene: Scene, x: number, z: number, out: Place): void {
  const { layout } = scene;
  if (layout.corner.length === 0) return readStack(scene, false, x, z, out);
  const wide = widthOf(cornerRule.border);
  const far = scene.ownReach(x, z);
  const level = (Math.abs(far) < FULL * wide + BAY ? far + layout.bays(x, z) * (1 - Math.abs(far) / 1.2) : far) / wide;
  if (level >= FULL) return readStack(scene, false, x, z, out);
  readStack(scene, true, x, z, out);
  if (level <= -FULL) return;
  const { two } = rooms;
  readStack(scene, false, x, z, two);
  if (GROUNDS[layout.own[0]!.kind].over >= GROUNDS[layout.corner.at(-1)!.kind].over) cover(out, two, level, 1);
  else {
    cover(two, out, -level, 1);
    copy(two, out);
  }
}

/** Presses something into soft ground: `deep` from 0 to 1, and below 0 for the rim that comes up around it. */
function press(at: Place, deep: number, metres: number): void {
  const by = deep * at.soft;
  if (deep > 0) at.height = mix(at.height, at.base, by * 0.75);
  at.height -= by * metres;
  const light = 1 - Math.max(by, 0) * 0.13 + Math.max(-by, 0) * 0.05;
  at.r *= light;
  at.g *= light;
  at.b *= light;
}

/** One soft function on a net. */
function softly(plan: Plan, reach: Reach): Reach {
  const read = onNet(plan, 1, (x, z, out) => void (out[0] = reach(x, z)));
  const room = new Float64Array(1);
  return (x, z) => {
    read(x, z, room);
    return room[0]!;
  };
}

type Mark = Scene["marks"][number];
/** Ruts with the pattern of a tyre. They lie where the mesh has its ruts. */
function trackMark({ plan, clouds }: Layout): Mark {
  const ruts = plan.width > 2 ? [-0.66, 0.66] : [0];
  const sway = softly(plan, (x, z) => clouds(x, z, 1.6, 1, 7) * 0.09);
  return (x, z, at) => {
    const from = x + sway(x, z);
    for (const rut of ruts) {
      const off = Math.abs(from - rut);
      if (off > 0.26) continue;
      const deep = smooth(0.14, 0.1, off) - smooth(0.13, 0.17, off) * smooth(0.26, 0.18, off) * 0.5;
      const lug = smooth(-0.2, 0.3, Math.sin(((z + plan.z) / 0.07 + off * 9) * Math.PI)) * smooth(0.125, 0.09, off);
      press(at, deep * plan.tracks, 0.012 + lug * 0.007);
    }
  };
}

/** Feet or hooves, one after the other along a line that runs through the tile. */
interface Walk {
  amount: number;
  step: number;
  apart: number;
  salt: number;
  /** How deep a print is at a place, seen from its middle in metres. z points where it goes. */
  shape(x: number, z: number): number;
}
const rimmed = (away: number) => smooth(1, 0.72, away) - smooth(1, 1.12, away) * smooth(1.5, 1.15, away) * 0.45;
const SHOE: Omit<Walk, "amount"> = {
  step: 0.66, apart: 0.085, salt: 61,
  shape(x, z) {
    const front = Math.hypot(x / 0.052, (z - 0.05) / 0.092);
    const heel = Math.hypot(x / 0.038, (z + 0.095) / 0.05);
    const deep = rimmed(Math.min(front, heel));
    // The profile of the sole.
    return deep > 0.5 ? deep - 0.3 * smooth(0.2, 0.7, Math.sin(z * 380)) : deep;
  },
};
const HOOF: Omit<Walk, "amount"> = {
  step: 0.52, apart: 0.13, salt: 67,
  shape(x, z) {
    const deep = rimmed(Math.hypot(x / 0.056, (z + (z < 0 ? 0.01 : 0)) / 0.062));
    // The soft part of the hoof leaves a wedge.
    return deep - 0.55 * smooth(0.012, 0, Math.abs(x) - 0.018 + z * 0.4) * smooth(0.04, 0.02, Math.abs(z + 0.018));
  },
};
function walkMark(layout: Layout, { amount, step, apart, salt, shape }: Walk): Mark {
  const { plan, clouds } = layout;
  const long = plan.depth / (2 * Math.max(Math.round(plan.depth / step / 2), 1));
  const lines = 1 + Math.round(amount * 2);
  const hasPath = plan.layers.some(({ where, share }, i) => i > 0 && share > 0 && where === "path, winding");
  const way = hasPath ? laneOf(plan, clouds, 3.1, Math.min(plan.width * 0.42, 1.6), PATH) : laneOf(plan, clouds, 3.4, Math.min(plan.width * 0.3, 1.1), salt);
  const ways = new Map<number, number>();
  const wayAt = (n: number): number => {
    const known = ways.get(n) ?? way(n * long - plan.z);
    ways.set(n, known);
    return known;
  };
  return (x, z, at) => {
    const row = Math.round((z + plan.z) / long);
    for (let line = 0; line < lines; line++) {
      const [turn, beside] = [line % 2 === 0 ? 1 : -1, line === 0 ? 0 : (line % 2 === 0 ? 1 : -1) * Math.min(0.5, plan.width * 0.2)];
      for (let n = row - 1; n <= row + 1; n++) {
        if (chance(n, line, salt) > amount * 1.6 + 0.1) continue;
        const middle = n * long - plan.z;
        const side = (n + line) % 2 === 0 ? 1 : -1;
        const dx = nearest(x - wayAt(n) - beside - side * apart + (chance(n, line, salt + 1) - 0.5) * 0.05, plan.width);
        if (Math.abs(dx) > 0.12) continue;
        const dz = (z - middle + (chance(n, line, salt + 2) - 0.5) * 0.1) * turn;
        const toe = side * 0.16;
        press(at, shape(dx - dz * toe, dz + dx * toe), 0.017);
      }
    }
  };
}

/** Water fills the lowest places. It is flat and dark, and the ground around it is damp. */
function flood(at: Place, level: number): void {
  const rise = level - gapOf(at) * 0.5;
  const damp = 1 - smooth(-0.9, 0, rise) * 0.24;
  const share = smooth(-0.04, 0.05, rise);
  const deep = smooth(0, 1.6, rise) * 0.4 + 0.42;
  const to = (value: number, sky: number) => mix(value * damp, mix(value * 0.55, sky, deep), share);
  at.r = to(at.r, 104);
  at.g = to(at.g, 116);
  at.b = to(at.b, 124);
  at.height = mix(at.height, at.base + at.relief * 0.25, share);
}

const last: { plan: unknown; pixels: number; scene: Scene | null } = { plan: null, pixels: 0, scene: null };
function sceneOf(text: string, metres: number, pixels: number): Scene {
  if (last.scene && last.plan === text && last.pixels === pixels) return last.scene;
  const plan = JSON.parse(text) as Plan;
  const layout = createLayout(plan);
  const { water, tracks, footprints, hooves } = plan;
  const swell = clamp(Math.min(plan.width, plan.depth) * 0.42, 0.5, 7);
  const marks = [...(tracks > 0 ? [trackMark(layout)] : []), ...(hooves > 0 ? [walkMark(layout, { ...HOOF, amount: hooves })] : []), ...(footprints > 0 ? [walkMark(layout, { ...SHOE, amount: footprints })] : [])];
  const wet = softly(plan, (x, z) => layout.clouds(x, z, swell * 0.7, 2, 6) * 2.6 + water * 3 - 2.2);
  const [own, corner] = [false, true].map((isCorner) => onNet(plan, (isCorner ? layout.corner : layout.own).length, (x, z, out) => layout.reach(isCorner, x, z, out))) as [Fill, Fill];
  last.scene = { layout, readers: new Map(), own, corner, ownReach: softly(plan, layout.ownReach), vars: { glow: plan.glow }, metres, pixels, low: 0, high: 0, wet, marks };
  Object.assign(last.scene, rangeOf(plan));
  last.plan = text;
  last.pixels = pixels;
  return last.scene;
}

/** Black and white in metres. High enough for all kinds, one over the other. */
function rangeOf({ layers, corners }: Plan): { low: number; high: number } {
  const deepest = Math.max(...layers.map(({ kind, scale }) => GROUNDS[kind].deep * scale), ...(corners ?? []).map((kind) => GROUNDS[kind].deep));
  return { low: -deepest * 0.75 - 0.022, high: deepest * 0.85 + 0.022 };
}

function readPlace(scene: Scene, x: number, z: number, out: Place): Place {
  const { layout, marks } = scene;
  readGround(scene, x, z, out);
  const own = layout.isOwn(x, z);
  if (own > 0 && layout.plan.water > 0) flood(out, scene.wet(x, z) - (1 - own) * 4);
  if (own > 0.5) for (const mark of marks) mark(x, z, out);
  return out;
}

/** 0 inside the picture, and up to a half at its border, where both sides are the same. */
const turnOver = (units: number) => 0.5 * smooth(UNITS / 2 - TURNS, UNITS / 2, Math.abs(units));
/** Several kinds with their borders, prints and water. `plan` is the text of a `Plan`, and `metres` is the side of the picture. */
export const mixed: Pixel = (x, y, noise, _, vars) => {
  const metres = Number(vars.metres);
  const scene = sceneOf(String(vars.plan), metres, noise.pixels);
  const [u, v] = [x - UNITS / 2, y - UNITS / 2];
  const [across, down] = [turnOver(u), turnOver(v)];
  const at = (a: number, b: number) => readPlace(scene, (a / UNITS) * metres, (b / UNITS) * metres, rooms.all);
  const { low, high } = scene;
  const grey = (height: number) => (height - low) / (high - low);
  if (across === 0 && down === 0) {
    const { r, g, b, height } = at(u, v);
    return [r, g, b, grey(height)];
  }
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (const [a, one] of [[u, 1 - across], [u - Math.sign(u) * UNITS, across]] as const) {
    for (const [b, two] of [[v, 1 - down], [v - Math.sign(v) * UNITS, down]] as const) {
      if (one * two === 0) continue;
      const place = at(a, b);
      [place.r, place.g, place.b, grey(place.height)].forEach((value, i) => (out[i]! += value * one * two));
    }
  }
  return out;
};

/** Shadow in the gaps for each metre of depth, about what the kinds have when they lie alone. */
const GAPS = 12;
/** One picture for the whole piece. Two tiles have the same colour at the edge that they share, so nothing in it comes from its mean. */
export function mixedSurface(plan: Plan): SurfaceSpec {
  const metres = Math.max(plan.width, plan.depth) * WIDER;
  const { low, high } = rangeOf(plan);
  const texture = { metres, reliefDepth: high - low, pixel: mixed, draw: nothing, relief: nothing, asDrawn: true as const, vars: { plan: JSON.stringify(plan), metres }, tuning: { wear: 0, gaps: GAPS * (high - low), reach: TILE / metres } };
  return { name: "mixed ground", color: plan.corners ? "#8a8272" : GROUNDS[plan.layers[0]!.kind].color, texture };
}
