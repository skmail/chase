/**
 * The dog family in clay: wolf, dog, fox. The head is that of a wolf, in centimetres of a wolf of 75 cm: x ahead from the front of the eyes, y up, z to the side. Measured on photos
 * exactly from the side and from the front. A long deep snout, a flat stop, broad cheekbones, and eyes that stand slanting.
 */
import type { Clay, Slice } from "../clay.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { mix, smooth, type V3, vec } from "../animal/skin.ts";
import { type Animal, type Leg, legSlices } from "../animal.ts";
import { addLids, type Eye, eyePair } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";
import { addWhisker } from "./hairs.ts";
import { addPad } from "./limbs.ts";
import { addGroove } from "./mouth.ts";

export interface CanineHead {
  /** 1 is the wolf of the photos. */
  width: number;
  snout: number;
  /** How deep the snout is. */
  jaw: number;
  /** How steep the step is between snout and forehead: 1 is the wolf, 2 a retriever. */
  stop: number;
  eyes: number;
  open: number;
  slant: number;
  /** How far the upper lips hang over the lower jaw: 0 is the wolf, 1 a hound. */
  flews?: number;
}

export function canineEyes(frame: HeadFrame, { width, stop, eyes, open, slant }: CanineHead): readonly [Eye, Eye] {
  return eyePair(frame, { apart: 3 * mix(1, width, 0.8), ball: 1.45 * eyes, ahead: 0.6 + 0.45 * Math.max(stop - 1, 0), aside: 0.42, lift: 0.05, half: 1.08 * eyes, over: 0.8 * eyes, under: 0.68 * eyes, open, slant });
}

/** Places on the snout move with its length, the ones at the eyes do not. */
const ahead = (x: number, { snout }: CanineHead) => (x > 0 ? x * snout : x);

/** The bare nose: a broad pad with two wings and a comma for each nostril. `at` is the middle of the pad, and `size` 1 is the nose of a wolf. */
export function addCanineNose(clay: Clay, frame: HeadFrame, [x, y]: readonly [x: number, y: number], size = 1): void {
  const { over } = frame;
  const cm = frame.cm * size;
  const axes = [frame.ahead, over, frame.side] as const;
  const place = (a: number, b: number, z = 0) => frame.at(x + a * size, y + b * size, z * size);
  clay.ball(place(0, 0), [1.3 * cm, 1.4 * cm, 1.5 * cm], { axes, melt: 0.6 * cm });
  for (const left of [1, -1]) clay.ball(place(-0.2, 0.25, left * 1.05), [1.05 * cm, 0.95 * cm, 0.8 * cm], { axes, melt: 0.35 * cm });
  for (const left of [1, -1]) {
    const hole = ([[1.3, -0.2, 0.5, 0.12], [1.2, 0.05, 0.78, 0.22], [0.95, 0.15, 1.15, 0.22], [0.5, 0.05, 1.6, 0.15], [0.1, -0.15, 1.85, 0.11]] as const).map(([a, b, z, r]): Slice => (
      { at: place(a, b, left * z), up: over, side: frame.ahead, over: r * cm, under: r * cm, half: Math.max(r * 2, 0.3) * cm }));
    clay.run(hole, { cut: true, melt: 0.25 * cm });
  }
}

/** The line between the lips, on the skin: from the nose down, and back to both corners. */
export function canineLips(clay: Clay, frame: HeadFrame, shape: CanineHead): { middle: V3[]; sides: readonly [V3[], V3[]] } {
  const from = (x: number, y: number, z: number, way: V3) => clay.hit(frame.at(ahead(x, shape), y, z).addScaledVector(way, -8 * frame.cm), way, 12 * frame.cm);
  const middle = [-6.3, -6.7, -7.1, -7.45].map((y) => from(9, y, 0, frame.way(-1, 0)));
  const side = (left: number) => ([[9.1, -7.6, 0.5, 0.25], [8.7, -7.8, 1, 0.6], [8, -8, 1.3, 1.1], [6.8, -8.25, 0, 1.4], [5.2, -8.45, 0, 1.5], [3.6, -8.5, 0, 1.52], [2.2, -8.3, 0, 1.55], [1.4, -7.95, 0, 1.57]] as const)
    .map(([x, y, z, turn]) => from(x, y, left * z, frame.way(-Math.cos(turn), 0, -left * Math.sin(turn))));
  return { middle, sides: [side(1), side(-1)] };
}

/** The neck of a head with a steep step ends lower, below its flat skull: the last sections lose height at the nape. */
export const canineNape = (slices: readonly Slice[], stop: number): Slice[] => slices.map((slice, i) => ({ ...slice, over: slice.over * (1 - 0.42 * Math.max(stop - 1, 0) * smooth(6, 0, slices.length - 1 - i)) }));

/** Puts the masses of the head on the clay of the neck. */
export function addCanineHead(clay: Clay, frame: HeadFrame, shape: CanineHead, eyes: readonly Eye[], hasLids: boolean): void {
  const { cm } = frame;
  const axes = [frame.ahead, frame.over, frame.side] as const;
  const ball = (x: number, y: number, z: number, half: readonly [number, number, number], melt: number) =>
    clay.ball(frame.at(ahead(x, shape), y, z), [half[0] * cm, half[1] * cm, half[2] * cm], { axes, melt: melt * cm });
  const { width: wide, jaw, stop, flews = 0 } = shape;
  // Skull and forehead, with a shallow furrow between the brows. A steep step has a flat, broad skull behind it.
  const step = Math.max(stop - 1, 0);
  ball(-5.6, 1.7 - 1.3 * step, 0, [6, 5 - 0.9 * step, (5.3 + 0.2 * step) * wide], 3 - 0.8 * step);
  ball(-3.1 + 0.45 * step, 1.5 - 0.5 * step, 0, [3.5, 3.1 * mix(0.85, 1, Math.min(stop, 1)) - 0.4 * step, 3.6 * wide], 1.6);
  for (const left of [1, -1]) {
    // Cheekbone, brow, and the flat side below the eye.
    ball(-5.2, -2.6, left * 3.2 * wide, [4.4, 4.2, 3.8], 2.2);
    ball(-2.2 + 0.4 * step, 1.9 - 0.3 * step, left * 2.4 * wide, [2, 1.2, 2], 1);
    ball(0.2, -4.6, left * 1.6 * wide, [3.4, 2.7, 2.3], 2);
  }
  // The throat behind the jaw.
  ball(-5, -7.6, 0, [4.6, 3, 3.8 * wide], 2.5);
  const deep = (y: number) => -4 + (y + 4) * jaw;
  // The bridge of the nose, and the sides of the snout down to the lips.
  const bridge = ([[-0.6, 2.5, 1.7, 2.6], [1.8, 0.75, 1.85, 2.8], [4.4, -0.8, 1.95, 2.7], [7.2, -2.2, 1.95, 2.4], [9.4, -3.3, 1.8, 1.9]] as const).map(([x, top, half, tall]): Slice => ({
    at: frame.at(ahead(x, shape), top - tall * 0.87 - 1.3 * step * smooth(8.5, 2.5, x) * smooth(-1.6, 1, x)), up: frame.way(0.5, 0.87), side: frame.side, over: tall * cm, under: tall * cm, half: half * cm, narrow: [0.4, 0],
  }));
  clay.run(bridge, { melt: 1.6 * cm });
  for (const left of [1, -1]) {
    ball(8, deep(-5.9), left * 1.15, [2.5, 2 * jaw, 1.6], left === 1 ? 1.4 : 0.8);
    ball(5, deep(-6.1), left * 1.35, [3.7, 2.4 * jaw, 2], 1.6);
    ball(1.8, deep(-6), left * 2.1, [3.8, 2.5 * jaw, 2.3], 1.8);
    // Lips that hang are a soft fold over the lower jaw, deepest before the corner of the mouth.
    if (flews > 0) ball(5, deep(-7) - 1.3 * flews, left * 1.75, [3.6, 1.2 + 1.4 * flews, 0.8 + 0.5 * flews], 1.2);
  }
  // The front of the upper lip, below the nose.
  ball(9.1, deep(-6.4), 0, [1.35, 1.2, 1.35], 0.8);
  // The lower jaw, narrower than the lips that hang over it, and the chin.
  ball(-1, deep(-7.2), 0, [5.2, 2.3 * jaw, 3.6 * wide], 2.2);
  const under = ([[-1.5, 1.3, 2.9], [2.5, 1.15, 2.3], [5.5, 1.05, 1.9], [7.4, 0.85, 1.4]] as const).map(([x, tall, half]): Slice => ({ at: frame.at(ahead(x, shape), deep(-8.35)), up: frame.over, side: frame.side, over: tall * cm, under: tall * cm, half: half * cm }));
  clay.run(under, { melt: 0.45 * cm });
  ball(7.9, deep(-8.3), 0, [1.1, 0.75, 1.25], 0.4);
  addCanineNose(clay, frame, [ahead(10.35, shape), -5.15]);
  const { middle, sides } = canineLips(clay, frame, shape);
  addGroove(clay, frame, middle, 0.1, 0.35);
  for (const line of sides) addGroove(clay, frame, line, 0.13, 0.4);
  if (hasLids) addLids(clay, eyes, cm, 0.2 * cm);
}

const Z = vec(0, 0, 1);

const tilt = (angle: number) => [vec(Math.cos(angle), Math.sin(angle)), vec(-Math.sin(angle), Math.cos(angle)), Z] as const;

/** Shoulder or thigh, the leg, and its paw. */
export function addCanineLeg(clay: Clay, leg: Leg, { scale, build: { footSize, muscle, legThickness } }: Animal): void {
  clay.part((leg.isFront ? 0.068 : 0.11) * scale);
  const s = scale;
  const [root, joint] = leg.joints;
  const along = root.clone().sub(joint).normalize();
  const place = (x: number, y: number, z: number): V3 => vec(root.x + x * s, root.y + y * s, root.z * z);
  const full = 0.85 + muscle * 0.3;
  if (leg.isFront) {
    // Shoulder blade, and the upper arm that comes to the front of the chest.
    clay.ball(place(-0.02, 0.27, 1.08), [0.095 * s, 0.17 * s, 0.045 * full * s], { axes: tilt(-0.25), melt: 0.05 * s });
    clay.ball(place(0.02, 0.1, 1.05), [0.08 * s, 0.12 * s, 0.048 * full * s], { axes: tilt(0.5), melt: 0.05 * s });
  } else {
    // The thigh with the knee in front of it.
    clay.ball(place(-0.035, 0.17, 1), [0.125 * s, 0.2 * s, 0.066 * full * s], { axes: tilt(-0.2), melt: 0.05 * s });
    clay.ball(place(0.03, 0.02, 1.08), [0.078 * s, 0.12 * s, 0.052 * full * s], { axes: tilt(0.35), melt: 0.05 * s });
    clay.ball(root.clone().lerp(joint, 0.45).addScaledVector(vec(along.y, -along.x), 0.02 * s), [0.05 * s, 0.13 * s, 0.045 * full * s], { axes: [vec(along.y, -along.x), along, Z], melt: 0.05 * s });
  }
  clay.run(legSlices(leg), { melt: 0.05 * s });
  addPad(clay, leg, footSize * legThickness * s, s);
}

/** Where whiskers grow on one side of the snout (x, y in centimetres) and how long they get. */
const PADS = [[8.2, -5.4, 5], [7.2, -5.6, 7], [8.6, -6.2, 4.5], [7.4, -6.4, 7], [6.2, -6.4, 8], [7.8, -7.1, 5], [6.6, -7.2, 6.5]] as const;

export function addCanineWhiskers(skin: Skin, clay: Clay, frame: HeadFrame, { snout, detail, strands, tint }: { snout: number; detail: number; strands: boolean; tint?: Tint }, rng: Rng): void {
  if (detail < 0.5 || !strands) return;
  const { cm, over, side } = frame;
  for (const left of [1, -1]) {
    for (const [i, [x, y, long]] of PADS.entries()) {
      const own = rng.fork(`whisker ${left} ${i}`);
      const root = clay.hit(frame.at(x * snout, y, left * 8), frame.way(-0.1, 0, -left), 9 * cm).addScaledVector(side, -left * 0.08 * cm);
      const way = frame.way(-0.75 + 0.08 * (x - 6) + own.range(-0.04, 0.04), -0.12 - 0.12 * (y + 6) * -1 + own.range(-0.03, 0.03), left);
      addWhisker(skin, own, { root, way, over, ...(tint && { tint }) }, [long * own.range(0.85, 1.1) * cm, 0.045 * cm, own.range(0.1, 0.16)]);
    }
  }
}
