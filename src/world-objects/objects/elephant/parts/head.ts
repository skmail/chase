/** What the head of the kit does not have: the high domes of an Asian elephant, old temples, tusks of any form, and lashes. */
import { clamp, mix, smooth, type V3 } from "../../../kit/animal.ts";
import type { Clay, Slice } from "../../../kit/clay.ts";
import { addElephantMuzzle, addElephantSkull, type BigFace, type Eye, type HeadFrame, type Muzzle } from "../../../kit/creature.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { HeadLines } from "../../../kit/species.ts";
import { CaughtClay } from "./caught.ts";

export interface Grid {
  at: (x: number, y: number, z?: number) => V3;
  of: (at: V3) => readonly [x: number, y: number, z: number];
  axes: readonly [fore: V3, over: V3, side: V3];
  size: (half: readonly [number, number, number]) => [number, number, number];
  /** One unit of the photo in metres. */
  unit: number;
}
/** The grid in which the kit traced its head: x ahead of the eyes, y up, z to the side, and 565 units are the height of the withers. The kit keeps its own for itself. */
export function gridOf(frame: HeadFrame, { nose, top, bottom, half }: HeadLines): Grid {
  const [c, s, cm] = [Math.cos(0.95), Math.sin(0.95), 75 / 565];
  const [deep, tall, wide] = [((top[4]! - bottom[4]!) / 23.04) * cm, (nose / 17.28) * cm, (half[4]! / 11.25) * cm];
  return {
    at: (x, y, z = 0) => frame.at(x * deep * c - y * tall * s, x * deep * s + y * tall * c, z * wide),
    of: (at) => { const [x, y, z] = frame.of(at); return [(x * c + y * s) / deep, (y * c - x * s) / tall, z / wide]; },
    axes: [frame.way(c, s), frame.way(-s, c), frame.way(0, 0, 1)],
    size: ([x, y, z]) => [x * deep * frame.cm, y * tall * frame.cm, z * wide * frame.cm],
    unit: tall * frame.cm,
  };
}

export interface Brow {
  isAsian: number;
  /** The two bumps on the forehead. */
  domes: number;
  /** Hollow temples of a thin or old animal. */
  bones: number;
}
type Three = readonly [number, number, number];
export function addBrow(clay: Clay, { at, axes, size, unit }: Grid, { isAsian, domes, bones }: Brow): void {
  // The throat hangs full between the jaw and the neck.
  clay.ball(at(-108, -40), size([48, 44, 58]), { axes, melt: 30 * unit });
  // Under the ears the head goes over into the neck without a pit.
  for (const left of [1, -1]) clay.ball(at(-112, 0, left * 46), size([44, 70, 36]), { axes, melt: 34 * unit });
  const ball = (middle: Three, half: Three, melt: number, cut = false) => clay.ball(at(...middle), size(half), { axes, melt: melt * unit, cut });
  // The broad root of the trunk swells ahead of the eyes, and the crown stands high over the neck.
  if (isAsian > 0.02) {
    ball([mix(0, 15, isAsian), 14, 0], [46 * isAsian, 62 * isAsian, 46 * isAsian], 20);
    ball([-26, 88, 0], [52 * isAsian, 40 * isAsian, 46 * isAsian], 22);
  }
  if (domes > 0.02) for (const left of [1, -1]) ball([mix(-20, -4, isAsian), mix(82, 92, isAsian), left * 27], [mix(30, 47, domes), mix(34, 47, domes), 28 * mix(0.8, 1, domes)], 9);
  if (bones > 0.02) for (const left of [1, -1]) {
    ball([-34, 44, left * mix(112, 100, bones)], [30, 34, 24], 14, true);
    ball([-30, 2, left * mix(66, 72, bones)], [34, 9, 12], 12);
  }
}

export interface Tusks {
  /** What one sees of them, in metres. */
  length: number;
  thickness: number;
  curve: number;
  /** 0 points to the ground and 1 ahead. */
  raise: number;
  spread: number;
  /** How much of the right one is broken off. */
  broken: number;
}
/** The head in which the tusks stand. */
export interface Skull {
  frame: HeadFrame;
  face: BigFace;
  grid: Grid;
}
/** So many units of a tusk are in its sleeve of skin, which begins under the eye. */
const SLEEVE = 66;
const STEPS = 48;

/** The middle line of one tusk from its root in the skull, in even steps. It leaves the skin at `SLEEVE`. */
function lineOf({ at, unit }: Grid, { length, curve, raise, spread }: Tusks, left: number): (far: number) => V3 {
  const out = mix(-1.32, -0.32, raise);
  const whole = SLEEVE + length / unit;
  const step = whole / STEPS;
  let [x, y, z] = [8, -46, 46];
  const points = [at(x, y, left * z)];
  for (let i = 0; i < STEPS; i++) {
    const far = (i + 0.5) * step;
    const past = Math.max(far - SLEEVE, 0) / 565;
    // Down along the skull first, and out of the skin in its own way. A longer one goes on in the same bow.
    const angle = mix(-1.42, out, smooth(10, SLEEVE, far)) + curve * 1.15 * past / (1 + past * 0.55);
    const side = 0.2 + spread * 0.3 - (0.5 + spread * 0.3) * past;
    x += Math.cos(angle) * Math.cos(side) * step;
    y += Math.sin(angle) * Math.cos(side) * step;
    z += Math.sin(side) * step;
    points.push(at(x, y, left * z));
  }
  return (far) => {
    const place = clamp(far / whole) * STEPS;
    const i = Math.min(Math.floor(place), STEPS - 1);
    return points[i]!.clone().lerp(points[i + 1]!, place - i);
  };
}

/** Half the thickness of a tusk where it leaves the skin, in units. Long ones are thick. */
const thickOf = ({ length, thickness }: Tusks) => thickness * mix(4.5, 16, smooth(0, 1, length / 2) ** 0.75);
/** The jaw behind the trunk: place, height, half its height and width. */
const JAW = [[-100, -52, 34, 57], [-91, -64, 32, 54], [-83, -74, 28, 48]] as const;
/** It ends in a soft pointed lip that hangs a little. The clay is too coarse for it on a large animal. */
const LIP = [[-88, -62, 14, 26], [-82, -72, 21, 36], [-72, -87, 25, 41], [-62, -101, 24.5, 39], [-54, -111, 22, 34], [-47, -120, 18.5, 28], [-41, -128, 14.5, 21], [-37, -135, 9.5, 13.5], [-35, -138, 5, 7], [-34.5, -139.5, 1.5, 2]] as const;

/** The lower lip, for a trunk that rolls in to the mouth. Its upper part always hangs before it. */
export const lipBalls = ({ at, unit }: Grid) => LIP.filter((_, i) => i > 2 && i < 8).map(([x, y, , half]) => ({ at: at(x, y), radius: (half + 7) * unit, after: 0.42 }));

/** The lowest place of both tusks out of the skin. */
export function tuskEnd(grid: Grid, tusks: Tusks): V3 {
  const whole = SLEEVE + (tusks.length * 1.03) / grid.unit;
  const places = [1, -1].flatMap((side) => {
    const line = lineOf(grid, { ...tusks, length: tusks.length * 1.03 }, side);
    return [0.25, 0.5, 0.75, 0.9, 1].map((t) => line(mix(SLEEVE, whole, t)));
  });
  return places.reduce((low, own) => (own.y < low.y ? own : low));
}

/** No tusk is longer than its animal can carry, and long ones rise and bend until they are clear of the ground. */
export function carriedTusks(grid: Grid, tusks: Tusks, { floor, most }: { floor: number; most: number }): Tusks {
  const own = { ...tusks, length: Math.min(tusks.length, most) };
  const raised = (by: number): Tusks => ({ ...own, raise: mix(own.raise, 1, by), curve: mix(own.curve, Math.max(own.curve, 0.6), by) });
  const isClear = (by: number) => tuskEnd(grid, raised(by)).y - thickOf(own) * grid.unit * 0.6 > floor;
  if (isClear(0)) return own;
  let [low, high] = [0, 1];
  for (let i = 0; i < 12; i++) { const middle = (low + high) / 2; if (isClear(middle)) high = middle; else low = middle; }
  return raised(high);
}

/** The skull of the kit, with a fuller lip, and the skin around each tusk goes the way of this tusk. */
export function addSkull(clay: Clay, { frame, face, grid }: Skull, tusks: Tusks, temples: number): void {
  const caught = new CaughtClay();
  addElephantSkull(caught, frame, face);
  // The kit makes its two sleeves of four slices and the jaw of six.
  for (const { slices, melt } of caught.runs) if (slices.length > 6) clay.run(slices, melt);
  const { axes: [fore, over, side], size, unit } = grid;
  clay.run(JAW.map(([x, y, high, half]): Slice => {
    const [, tall, wide] = size([1, high, half]);
    return { at: grid.at(x, y), up: over, side, over: tall, under: tall, half: wide, narrow: [0, 0.25] };
  }), { melt: 9 * unit });
  for (const { at, half, look } of caught.balls) clay.ball(at, look.cut ? [half[0], half[1], half[2] * temples] : half, look);
  const thick = thickOf(tusks);
  // Without a tusk the cheek only swells a little.
  const filled = smooth(0, 0.5, tusks.length);
  for (const left of [1, -1]) {
    const line = lineOf(grid, tusks, left);
    clay.run([0, 0.3, 0.6, 0.85, 1.02].map((part, i): Slice => {
      const t = part * mix(0.55, 1, filled);
      const way = line(t * SLEEVE + 4).sub(line(t * SLEEVE - 4)).normalize();
      const up = fore.clone().addScaledVector(way, -fore.dot(way)).normalize();
      const r = Math.max([20, 23, 23, 20, 15][i]! * mix(0.55, 1, filled), thick * [1.2, 1.4, 1.45, 1.35, 1.16][i]!) * unit;
      return { at: line(t * SLEEVE), up, side: way.clone().cross(up).multiplyScalar(Math.sign(way.clone().cross(up).dot(side)) || 1), over: r, under: r, half: r };
    }), { melt: 20 * unit });
  }
}

export function addTusks(skin: Skin, grid: Grid, tusks: Tusks, { ivory, detail }: { ivory: Tint; detail: number }, rng: Rng): void {
  const { length, broken } = tusks;
  if (length < 0.02) return;
  for (const left of [1, -1]) {
    const own = { ...tusks, length: length * rng.range(0.96, 1.03) };
    const line = lineOf(grid, own, left);
    const thick = thickOf(own) * grid.unit;
    const whole = SLEEVE + own.length / grid.unit;
    const gone = left > 0 ? broken * 0.6 : 0;
    const end = SLEEVE + (whole - SLEEVE) * (1 - gone);
    const steps = Math.max(Math.round(30 * detail), 9);
    // The last rings are close together, so the point is round and not cut off.
    const place = (t: number) => mix(SLEEVE * 0.72, end, 1 - (1 - t) ** 1.7);
    skin.tube(Array.from({ length: steps + 1 }, (_, n) => line(place(n / steps))), (t) => {
      const far = clamp((place(t) - SLEEVE) / (whole - SLEEVE));
      const left = clamp((end - place(t)) / (whole - SLEEVE));
      // Nearly even for half its length, then narrower to a blunt point. A broken end is worn round.
      const round = clamp(left * (gone > 0.03 ? 16 : 26));
      return thick * (1 - 0.8 * far ** 2.1) * Math.max(Math.sqrt(1 - (1 - round) ** 2), 0.06);
    }, {
      sides: Math.max(Math.round(20 * detail), 6),
      crease: 70,
      shift: [rng.range(0, 1), rng.range(0, 1)],
      // Stained by food and earth where it leaves the skin, and worn pale at the end.
      tint: (_, t): Tint => {
        const [light, warm] = [mix(0.62, 1, smooth(0.14, 0.5, t)), mix(0.8, 1, smooth(0.14, 0.75, t))];
        return [ivory[0] * light, ivory[1] * light * mix(0.86, 1, warm), ivory[2] * light * warm];
      },
    });
  }
}

/** A round fold of skin around each tusk: how far from the place where it comes out, and how wide against the tusk. */
const COLLAR = [[-20, 0.9], [-15, 1.3], [-9, 1.42], [-3, 1.4], [2, 1.3], [5, 1.17], [6, 1.06], [4, 0.94]] as const;
export function addCollars(skin: Skin, grid: Grid, tusks: Tusks, detail: number, tint: (at: V3, normal: V3, shade: number) => Tint): void {
  if (tusks.length < 0.02 || detail < 0.5) return;
  const thick = thickOf(tusks) * grid.unit;
  for (const left of [1, -1]) {
    const line = lineOf(grid, tusks, left);
    const middles = COLLAR.map(([far]) => line(SLEEVE + (far * thick) / (12 * grid.unit)));
    const way = middles[4]!.clone().sub(middles[1]!).normalize();
    const up = grid.axes[1].clone().addScaledVector(way, -grid.axes[1].dot(way)).normalize();
    const across = way.clone().cross(up);
    const count = Math.round(26 * detail);
    const outOf = (k: number) => up.clone().multiplyScalar(Math.cos((k / count) * Math.PI * 2)).addScaledVector(across, Math.sin((k / count) * Math.PI * 2));
    const rings = COLLAR.map(([, wide], i) => Array.from({ length: count }, (_, k) => middles[i]!.clone().addScaledVector(outOf(k), wide * thick)));
    skin.loft(rings, { crease: 180, ends: [false, false], tint: (at, t) => tint(at as V3, at.clone().sub(middles[Math.round(t * (COLLAR.length - 1))]!).normalize(), 0.06 + 0.4 * smooth(0.7, 0.9, t)) });
  }
}

/** `tint` gives the colour of the skin there. */
export function addLip(skin: Skin, { at, axes: [fore, over, side], size }: Grid, detail: number, tint: (at: V3, normal: V3, shade: number) => Tint): void {
  const count = Math.max(Math.round(30 * detail), 8);
  const ways = new Map<V3, V3>();
  const rings = LIP.map(([x, y, high, half], i) => {
    const [x0, y0] = LIP[Math.max(i - 1, 0)]!;
    const [x1, y1] = LIP[Math.min(i + 1, LIP.length - 1)]!;
    const way = fore.clone().multiplyScalar(x1 - x0).addScaledVector(over, y1 - y0).normalize();
    const up = side.clone().cross(way).normalize();
    const [, tall, wide] = size([1, high, half]);
    return Array.from({ length: count }, (_, k) => {
      const angle = (k / count) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      // Hollow on its upper side, where it closes against the trunk, and narrow below.
      const place = at(x, y).addScaledVector(up, c * tall * (c * up.dot(fore) > 0 ? 0.72 : 1)).addScaledVector(side, s * wide * (1 - 0.18 * Math.abs(c)));
      ways.set(place, up.clone().multiplyScalar(c).addScaledVector(side, s).normalize());
      return place;
    });
  });
  skin.loft(rings, { crease: 180, ends: [false, true], tint: (place, t) => tint(place as V3, ways.get(place as V3) ?? fore, 0.12 + 0.2 * smooth(0.35, 0, t)) });
}

/** The folds around the eyes. The kit also cuts the line of the lips, too thin for faces of this size: here it is in the colour. */
export function addFolds(clay: Clay, { frame, face }: Skull, eyes: readonly Eye[]): Muzzle {
  let made = 0;
  const folds = Object.assign(Object.create(clay) as Clay, { run: (...given: Parameters<Clay["run"]>) => (made++ < eyes.length * 3 ? clay.run(...given) : clay) });
  return addElephantMuzzle(folds, frame, face, eyes);
}

/** Long stiff lashes on the upper lids, that hang over the eye. */
export function addLashes(skin: Skin, eyes: readonly Eye[], long: number, detail: number, rng: Rng): void {
  if (long < 0.004 || detail < 0.5) return;
  const count = Math.round(17 * detail);
  for (const { middle, out, along, up, radius, half, over } of eyes) {
    for (let i = 0; i < count; i++) {
      const t = mix(-0.86, 0.94, (i + rng.range(0.25, 0.75)) / count);
      const [x, y] = [t * half, over * (1 - t * t) ** 0.6 + 0.0016];
      const root = middle.clone().addScaledVector(along, x).addScaledVector(up, y).addScaledVector(out, Math.sqrt(Math.max((radius * 1.02) ** 2 - x * x - y * y, 0)));
      const own = long * rng.range(0.75, 1.1) * (1 - 0.35 * t * t);
      const path = [0, 0.35, 0.7, 1].map((s) => root.clone().addScaledVector(out, own * 0.86 * s).addScaledVector(up, -own * (0.2 * s + 0.42 * s * s)).addScaledVector(along, own * 0.3 * t * s));
      skin.tube(path, (s) => radius * 0.021 * (1 - 0.82 * s), { sides: 3, tint: () => [0.045, 0.036, 0.03] });
    }
  }
}
