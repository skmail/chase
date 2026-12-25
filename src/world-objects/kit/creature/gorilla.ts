/**
 * The head of a silverback gorilla in clay, traced from one photo of the front and one of the side. Its grid stands upright, as the photos did: x ahead of the
 * eyes, y up, z to the side, and the pupils are 32 units apart. The high crest carries the muscles of the jaw, and the face under the bar of the brow is flat.
 */
import type { HeadLines } from "../animal/head-lines.ts";
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Clay, Slice } from "../clay.ts";
import type { BigFace, Muzzle } from "./big-cat.ts";
import type { Eye } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";
import { type P3, softened } from "./grid.ts";
import { addGroove } from "./mouth.ts";

/** How far the axes of the head look down when the face stands upright. */
const LOOK = 0.6;
/** What the lines of the traced head measure in units: half its width and its height at the eyes. */
const [HALF, TALL] = [46, 118];

function gridOf(frame: HeadFrame, { top, bottom, half }: HeadLines) {
  const [wide, tall] = [half[4]! / HALF, (top[4]! - bottom[4]!) / TALL];
  const [c, s] = [Math.cos(LOOK), Math.sin(LOOK)];
  const way = (x: number, y: number, z = 0) => frame.way(x * c - y * s, x * s + y * c, z);
  return {
    at: (x: number, y: number, z = 0) => frame.at((x * c - y * s) * tall, (x * s + y * c) * tall, z * wide),
    of: (x: number, y: number, z: number): P3 => [(x * c + y * s) / tall, (y * c - x * s) / tall, z / wide],
    size: ([x, y, z]: P3): P3 => [x * tall * frame.cm, y * tall * frame.cm, z * wide * frame.cm],
    axes: [way(1, 0), way(0, 1), way(0, 0, 1)] as const,
    way,
    unit: tall * frame.cm,
  };
}

/** Level sections from the crest to the throat: height, front, back and half the width. */
const SKULL = [[90, -46, -74, 10], [82, -35, -90, 25], [69, -23, -100, 36], [52, -13, -106, 43], [32, -5, -108, 46], [12, 0, -108, 46], [-8, -2, -106, 48], [-28, -5, -100, 50], [-46, -9, -90, 45], [-60, -16, -76, 34], [-70, -26, -60, 20]] as const;
/** The flat plate of the face and the muzzle that comes out of it. */
const FACE = [[16, 3, -34, 32], [4, 1, -34, 31], [-8, 4, -34, 29], [-18, 9, -34, 25], [-27, 14, -34, 23], [-36, 18, -34, 23.5], [-45, 19.5, -34, 23.5], [-53, 17, -34, 20.5], [-60, 11, -32, 15], [-65, 2, -28, 9]] as const;
/** The bar of the brow from the middle to the temple: ahead, height, side and half its thickness. */
const BROW = [[4.5, 12, 0, 5.6], [5, 13.2, 9, 6.4], [4, 13.4, 18, 6.4], [0.5, 11, 26, 5.6], [-6, 6, 32, 4.4]] as const;
/** The line of the lips: height, side, and how far round the muzzle it is looked at from. */
const LIPS = [[-44.6, 0, 0], [-44, 5, 0.12], [-44, 10, 0.3], [-45, 15, 0.55], [-47, 19, 0.85], [-49.6, 21.5, 1.15]] as const;
/** One nostril from the middle out: height, side and half its size. */
const HOLE = [[-26, 5, 2.5], [-25, 7.6, 3.3], [-25.8, 10.4, 2.6]] as const;

export function addGorillaSkull(clay: Clay, frame: HeadFrame, { lines }: BigFace): void {
  const { at, axes, size, unit } = gridOf(frame, lines);
  const [fore, over, side] = axes;
  const ball = (x: number, y: number, z: number, half: P3, melt: number, cut = false) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit, cut });
  const level = (narrow: Slice["narrow"]) => ([y, front, back, half]: readonly [number, number, number, number]): Slice => {
    const [deep, , wide] = size([(front - back) / 2, 1, half]);
    return { at: at((front + back) / 2, y), up: fore, side, over: deep, under: deep, half: wide, narrow };
  };
  clay.run(softened(SKULL).map(level([0.12, 0])), { melt: 8 * unit });
  for (const left of [1, -1]) {
    // The muscle of the jaw makes the cheeks as wide as the skull.
    ball(-42, -26, left * 32, [30, 32, 19], 18);
    ball(-14, -10, left * 25, [14, 9, 9], 8);
  }
  clay.run(softened(FACE).map(level([0.16, 0])), { melt: 6 * unit });
  // The sockets lie deep, so the bar of the brow throws its shadow on the eyes.
  for (const left of [1, -1]) ball(9, 0.5, left * 16, [10, 6.6, 10.5], 4, true);
  const bar = [...BROW.slice(1).toReversed().map(([x, y, z, r]) => [x, y, -z, r] as const), ...BROW];
  clay.run(bar.map(([x, y, z, r]): Slice => ({ at: at(x, y, z), up: over, side: fore, over: r * unit, under: r * 0.9 * unit, half: r * 1.15 * unit })), { melt: 4.5 * unit });
}

/** Small dark eyes that look ahead from under the brow. */
export function gorillaEyes(clay: Clay, frame: HeadFrame, { lines, eyeSize, eyeOpen, eyeAside }: BigFace): readonly [Eye, Eye] {
  const { at, unit, way } = gridOf(frame, lines);
  const angle = 0.2 + 0.8 * eyeAside;
  const eye = (left: number): Eye => {
    const out = way(Math.cos(angle), 0, left * Math.sin(angle));
    const flat = way(-Math.sin(angle), 0, left * Math.cos(angle));
    const radius = 7.2 * eyeSize * unit;
    const skin = clay.hit(at(0, 0, left * 16).addScaledVector(out, 50 * unit), out.clone().negate(), 90 * unit);
    return { middle: skin.addScaledVector(out, -radius * 0.82), out, along: flat, up: way(0, 1), radius, half: 6 * eyeSize * unit, over: 3.5 * eyeSize * eyeOpen * unit, under: 3.3 * eyeSize * eyeOpen * unit };
  };
  return [eye(1), eye(-1)];
}

/** The broad flat nose with its two padded wings, the long upper lip, and the folds beside them. */
export function addGorillaMuzzle(clay: Clay, frame: HeadFrame, { lines }: BigFace): Muzzle {
  const { at, axes, of, size, unit, way } = gridOf(frame, lines);
  const cm = unit / frame.cm;
  const [fore, over, side] = axes;
  const ball = (x: number, y: number, z: number, half: P3, melt: number) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit });
  clay.run(([[1, 4, 4.4], [5, -5, 5], [10, -13, 6.4], [14, -20, 7]] as const).map(([x, y, r]): Slice => ({ at: at(x - r * 0.5, y), up: way(0.85, 0.5), side, over: r * 0.8 * unit, under: r * unit, half: r * unit })), { melt: 4 * unit });
  // Each wing runs round its nostril like a thick ring.
  for (const left of [1, -1]) {
    ball(13, -24, left * 9.6, [7.5, 8.4, 8.8], 2.2);
    ball(11, -21, left * 14, [6, 7, 5], 2.6);
  }
  ball(16, -27, 0, [6, 6, 3.4], 2);
  for (const left of [1, -1]) clay.run(HOLE.map(([y, z, r]): Slice => ({ at: at(19.6 - 0.12 * z, y, left * z), up: over, side: fore, over: r * unit, under: r * 0.86 * unit, half: r * 1.5 * unit })), { cut: true, melt: 1.1 * unit });
  // Upper and lower lip are two soft rolls.
  for (const left of [1, -1]) {
    ball(13.5, -38.5, left * 8, [6.4, 5.4, 13], 5);
    ball(11.5, -50.6, left * 6, [7, 5, 12], 5);
  }
  const inward = (y: number, z: number, turn: number): V3 => {
    const to = way(-Math.cos(turn), 0, -Math.sin(turn));
    return clay.hit(at(0, y, z * 0.6).addScaledVector(to, -70 * unit), to, 120 * unit);
  };
  const line = (left: number) => LIPS.map(([y, z, turn]) => inward(y, left * z, left * turn));
  const lips = [line(1), line(-1)];
  for (const own of lips) addGroove(clay, frame, own, 0.9 * cm, 1.7 * cm);
  for (const left of [1, -1]) {
    // From the wing of the nose down beside the mouth, and two folds under the eye.
    const fold = (places: readonly P3[], deep: number, wide: number) => addGroove(clay, frame, places.map(([y, z, turn]) => inward(y, left * z, left * turn)), deep * cm, wide * cm);
    fold([[-15, 15, 0.3], [-22, 20, 0.5], [-30, 23, 0.7], [-39, 25, 0.9]], 1.2, 2.6);
    fold([[-7, 9, 0.1], [-9.5, 14, 0.2], [-9, 20, 0.4], [-5, 26, 0.6]], 0.9, 2);
    fold([[-12, 13, 0.2], [-14.5, 18, 0.35], [-13.5, 24, 0.6]], 0.7, 1.8);
  }
  return {
    lips, isDrawn: true, bare: () => 0, fine: [16 * cm, -36 * cm, -6 * cm, 24 * cm],
    hole: (x, y, z) => {
      const [a, b, c] = of(x, y, z);
      return smooth(1.25, 0.6, Math.hypot((b + 25.4) / 3.2, (Math.abs(c) - 7.6) / 5)) * smooth(6, 10, a);
    },
  };
}

/** Leather without hair: brow, eyes, nose, lips and chin, and the inside of the ears. The crest and the cheeks have hair. */
export function gorillaLeather(frame: HeadFrame, { lines }: BigFace): (x: number, y: number, z: number) => number {
  const { of } = gridOf(frame, lines);
  return (px, py, pz) => {
    const [x, y, side] = of(px, py, pz);
    const half = y > 0 ? 34 - 0.012 * y * y : mix(34, 25, smooth(0, -26, y));
    return smooth(half + 3.5, half - 2, Math.abs(side)) * smooth(26, 19, y) * smooth(-66, -59, y) * smooth(-26, -14, x);
  };
}

/** Light on the worn skin of brow, nose and lips, and shade in the sockets and the folds. */
export function gorillaMask(frame: HeadFrame, { lines }: BigFace): (x: number, y: number, z: number) => number {
  const { of } = gridOf(frame, lines);
  return (px, py, pz) => {
    const [x, y, side] = of(px, py, pz);
    const z = Math.abs(side);
    if (x < -26) return 0;
    const socket = 0.55 * smooth(12, 5, Math.hypot((z - 16) * 0.8, y - 1));
    const nostril = 0.5 * smooth(8, 3, Math.hypot(z - 8, (y + 25.5) * 1.5));
    return clamp(-Math.max(socket, nostril), -1, 0);
  };
}
