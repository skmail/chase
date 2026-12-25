/**
 * The head of a rabbit in clay: x ahead of the eye, y up, z to the side, in centimetres of a rabbit. An egg with large eyes high at its
 * sides, a round nose with two slits, and a lip that is split under it. The outline is from a side photo, the widths from a front one.
 */
import { mix, type V3 } from "../../../kit/animal.ts";
import type { Clay, Slice } from "../../../kit/clay.ts";
import { addGroove, addLids, addWhisker, type Ear, type Eye, earPair, eyePair, type HeadFrame } from "../../../kit/creature.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";

export interface HeadShape { muzzle: number; cheeks: number; eyes: number }

/** The eyes look to the sides and a little ahead. */
export function eyesOf(frame: HeadFrame, { eyes: size }: HeadShape): readonly [Eye, Eye] {
  return eyePair(frame, { apart: 2.12, ahead: 0.25, ball: 0.95 * size, aside: 2.6, lift: 0.25, half: 0.8 * size, over: 0.6 * size, under: 0.56 * size, open: 1, slant: 0.02 });
}

/** Where the muzzle is on a longer or a shorter face. */
const ahead = (x: number, muzzle: number) => (x < 1 ? x : 1 + (x - 1) * muzzle);

/** The furrow from the nose to the lip and the mouth under it. */
export function lipLine(clay: Clay, frame: HeadFrame, { muzzle }: HeadShape): readonly V3[][] {
  const on = (y: number, z: number, turn: number): V3 =>
    clay.hit(frame.at(ahead(3, muzzle) + 4 * Math.cos(turn), y, z + 4 * Math.sin(turn)), frame.way(-Math.cos(turn), 0, -Math.sin(turn)), 7 * frame.cm);
  const side = (left: number) => ([[-2.12, 0, 0], [-2.36, 0.14, 0.08], [-2.62, 0.3, 0.2], [-2.84, 0.46, 0.4], [-2.98, 0.58, 0.62]] as const).map(([y, z, turn]) => on(y, left * z, left * turn));
  return [[-1.42, -1.65, -1.9, -2.12].map((y) => on(y, 0, 0)), side(1), side(-1)];
}

export function addHead(clay: Clay, frame: HeadFrame, shape: HeadShape, eyes: readonly Eye[], hasLids: boolean): void {
  const { cm } = frame;
  const axes = [frame.ahead, frame.over, frame.side] as const;
  const ball = (x: number, y: number, z: number, half: readonly [number, number, number], melt: number) =>
    clay.ball(frame.at(ahead(x, shape.muzzle), y, z), [half[0] * cm, half[1] * cm, half[2] * cm], { axes, melt: melt * cm });
  // Skull, high forehead, and the bridge that falls in one round line to a blunt nose.
  ball(-1.9, -0.75, 0, [2.6, 2.7, 2.1], 1.2);
  const bridge = ([[-1.6, 2.1, 1.5, 1.7], [-0.3, 2.05, 1.5, 1.7], [0.9, 1.4, 1.35, 1.6], [2.2, 0.55, 1.15, 1.5], [3.4, -0.25, 0.95, 1.2]] as const).map(([x, y, half, tall]): Slice => ({
    at: frame.at(ahead(x, shape.muzzle), y - tall, 0), up: frame.way(0.45, 0.9), side: frame.side, over: tall * cm, under: tall * cm, half: half * cm, narrow: [0.15, 0],
  }));
  clay.run(bridge, { melt: 0.9 * cm });
  for (const left of [1, -1]) {
    // Full cheek with the root of the jaw, the bone over the eye, the side of the snout, and the pad of the whiskers.
    ball(-0.9, -2, left * 1.35 * shape.cheeks, [2.2, 1.9, 1.5 * shape.cheeks], 1);
    ball(-0.1, 0.6, left * 1.35, [1.5, 0.75, 0.75], 0.9);
    ball(1.7, -2, left * 0.9, [1.8, 1.6, 1.1], 1);
    ball(3.45, -2, left * 0.62, [1.15, 1, 0.95], left === 1 ? 0.7 : 0.25);
  }
  // The small lower jaw lies behind the lip.
  ball(2.6, -3.2, 0, [1.2, 0.6, 0.8], 0.25);
  ball(4.05, -1.1, 0, [0.6, 0.5, 0.6], 0.4);
  for (const left of [1, -1]) {
    const slit = ([[4.6, -1.28, 0.1], [4.52, -1.12, 0.24], [4.42, -1, 0.36]] as const).map(([x, y, z]): Slice => (
      { at: frame.at(ahead(x, shape.muzzle), y, left * z), up: frame.over, side: frame.ahead, over: 0.055 * cm, under: 0.055 * cm, half: 0.13 * cm }));
    clay.run(slit, { cut: true, melt: 0.08 * cm });
  }
  const [middle, ...sides] = lipLine(clay, frame, shape);
  addGroove(clay, frame, middle!, 0.1);
  for (const line of sides) addGroove(clay, frame, line, 0.07);
  if (hasLids) addLids(clay, eyes, cm, 0.13 * cm);
}

/** Half the width along the ear: a narrow root, widest over the middle, a soft point. */
const OUTLINE = [0.6, 0.76, 0.98, 1.16, 1.28, 1.32, 1.24, 1, 0.02] as const;

/** `hang` 0 stands and 1 falls beside the cheek. */
export function earsOf(frame: HeadFrame, { length, width, hang }: { length: number; width: number; hang: number }): readonly [Ear, Ear] {
  return earPair(frame, {
    length: 9 * length, width, root: [[mix(-2.5, -1.75, hang), 0.35, mix(0.42, 1.3, hang)], [mix(-3.5, -3.9, hang), -0.35, mix(2, 1.5, hang)]], outline: OUTLINE,
    turn: mix(0.6, 1.2, hang), lean: mix(0.16, 0.5, hang), back: mix(0.62, 0.1, hang), fold: 0, ...(hang > 0.02 && { falls: { turn: 3 * hang, from: 0.02, to: 0.36 } }),
  });
}

/** Five long hairs on each pad, each on its own height, in a fan. */
export function addWhiskers(skin: Skin, clay: Clay, frame: HeadFrame, { muzzle, whiskers }: { muzzle: number; whiskers: number }, rng: Rng): void {
  const { cm } = frame;
  for (const left of [1, -1]) for (const [i, [x, y, long]] of ([[3.5, -1.3, 4], [3, -1.5, 5.5], [3.5, -1.75, 4.6], [2.9, -1.95, 5.2], [3.3, -2.1, 3.6]] as const).entries()) {
    const own = rng.fork(`whisker ${left} ${i}`);
    const root = clay.hit(frame.at(1 + (x - 1) * muzzle, y, left * 4), frame.way(0, 0, -left), 5 * cm);
    // On a short snout the front ones would start in the air before it.
    if (frame.of(root)[2] * left < 0.7) continue;
    addWhisker(skin, own, { root, way: frame.way(-0.3 + own.range(-0.1, 0.1), 0.32 - i * 0.19, left), over: frame.over }, [long * whiskers * cm, 0.024 * cm, 0.14]);
  }
}
