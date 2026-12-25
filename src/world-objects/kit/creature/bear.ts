/**
 * The head of a bear in clay, traced from one photo of the side and one of the front in one grid. The skull is nearly three times as wide as the eyes are apart,
 * the forehead falls into a dish before the long straight muzzle, the eyes are small, and the ears stand on the corners of the skull.
 */
import { clamp, smooth, type V3 } from "../animal/skin.ts";
import type { Clay, Slice } from "../clay.ts";
import type { BigFace, Muzzle } from "./big-cat.ts";
import type { Eye } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";
import { BEAR_HEAD, gridOf, type P3, softened } from "./grid.ts";
import { addGroove } from "./mouth.ts";

/** Upright sections of the skull: place, crown, throat and half the width. */
const SKULL = [[-52, 25, -60, 40], [-39, 28.5, -61, 45], [-26, 28.5, -61, 45], [-14, 25.5, -59, 39], [-4, 20, -56, 29], [5, 13.5, -52, 22], [12, 8, -48, 16]] as const;
/** From the forehead through the dish to the nose: place, height, half its width. */
const BRIDGE = [[-6, 20.5, 15], [4, 14.8, 14.5], [12, 9, 13], [19, 2.6, 11.6], [25, -1.8, 11], [32, -5, 10.6], [40, -8.8, 10.2], [47, -12, 9.4]] as const;
/** The sides of the muzzle down to the upper lip. */
const MUZZLE = [[-6, -2, -46, 24], [6, -3, -45, 20], [16, -4, -42, 17], [26, -6, -39.5, 15.4], [36, -9, -38.5, 14.4], [44, -13, -38, 13], [49, -17, -37, 10.5]] as const;
/** The lower jaw: place, middle, half its height and width. */
const JAW = [[2, -45.5, 7, 15], [16, -44.5, 6.4, 11.8], [28, -43, 6, 10.2], [37, -42, 5.4, 8.8], [43, -41.4, 4, 6.6]] as const;

export function addBearSkull(clay: Clay, frame: HeadFrame, { lines }: BigFace): void {
  const { axes, at, size, unit, wide } = gridOf(frame, lines, BEAR_HEAD);
  const { over, side, cm } = frame;
  const upright = ([x, top, bottom, half]: readonly [number, number, number, number], narrow: Slice["narrow"]): Slice => ({ at: at(x, (top + bottom) / 2), up: over, side, over: ((top - bottom) / 2) * unit, under: ((top - bottom) / 2) * unit, half: half * wide * cm, narrow });
  const ball = (x: number, y: number, z: number, half: P3, melt: number) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit });
  clay.run(softened(SKULL).map((row) => upright(row, [0.1, 0.2])), { melt: 7 * unit });
  // The cheeks are full of muscle and fur, and widest under the ears.
  for (const left of [1, -1]) {
    ball(-22, -14, left * 28, [17, 18, 17], 8);
    ball(-34, -30, left * 29, [18, 22, 20], 9);
    // The corner of the skull that carries the ear.
    ball(-36, 11, left * 28, [15, 14, 17], 9);
  }
  clay.run(softened(MUZZLE).map((row) => upright(row, [0.2, 0.12])), { melt: 6 * unit });
  clay.run(BRIDGE.map(([x, y, half]): Slice => ({ at: at(x - 3, y - 6), up: frame.way(0.45, 0.89), side, over: 6.7 * unit, under: 9 * unit, half: half * wide * cm, narrow: [0.12, 0] })), { melt: 4 * unit });
  clay.run(JAW.map(([x, y, high, half]): Slice => ({ at: at(x, y), up: over, side, over: high * unit, under: high * unit, half: half * wide * cm, narrow: [0.1, 0.2] })), { melt: 3.4 * unit });
  for (const left of [1, -1]) {
    // The upper lip hangs a little over the lower one.
    ball(38, -30, left * 6.6, [13, 8.6, 7.4], 2.4);
    // The bone over the eye.
    ball(-4, 6.4, left * 17, [7, 3.6, 7], 6);
  }
}

/** Small eyes close together, that look ahead from the sides of the bridge. */
export function bearEyes(clay: Clay, frame: HeadFrame, { lines, eyeSize, eyeOpen, eyeAside }: BigFace): readonly [Eye, Eye] {
  const { at, unit } = gridOf(frame, lines, BEAR_HEAD);
  const angle = 0.42 + 0.8 * eyeAside;
  const eye = (left: number): Eye => {
    const out = frame.way(Math.cos(angle), 0.04, left * Math.sin(angle));
    const flat = frame.way(-Math.sin(angle), 0, left * Math.cos(angle));
    const up = out.clone().cross(flat).multiplyScalar(-left).normalize();
    const radius = 4.3 * eyeSize * unit;
    const skin = clay.hit(at(2, 0, left * 16).addScaledVector(out, 30 * unit), out.clone().negate(), 60 * unit);
    const along = flat.clone().multiplyScalar(Math.cos(0.16)).addScaledVector(up, Math.sin(0.16)).normalize();
    return { middle: skin.addScaledVector(out, -radius * 0.98), out, along, up: up.clone().multiplyScalar(Math.cos(0.16)).addScaledVector(flat, -Math.sin(0.16)).normalize(), radius, half: 3.4 * eyeSize * unit, over: 2.3 * eyeSize * eyeOpen * unit, under: 2.2 * eyeSize * eyeOpen * unit };
  };
  return [eye(1), eye(-1)];
}

/** The large nose, its nostrils that run out to the side in a slit, and the line of the lips. */
export function addBearMuzzle(clay: Clay, frame: HeadFrame, { lines }: BigFace): Muzzle {
  const { axes, at, of, size, unit } = gridOf(frame, lines, BEAR_HEAD);
  const { ahead, over } = frame;
  const ball = (x: number, y: number, z: number, half: P3, melt: number) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit });
  ball(49.5, -18.6, 0, [6, 6.2, 8], 1.6);
  for (const left of [1, -1]) ball(48, -20.4, left * 5.4, [6, 5, 4.4], 1.6);
  ball(49, -25.5, 0, [5, 4.6, 5], 1.4);
  for (const left of [1, -1]) clay.run(([[56.5, -20.6, 3.4, 1.4], [54.4, -20.4, 5, 1.9], [51.4, -21.2, 7.8, 1.3], [47.6, -22.6, 10, 0.8]] as const).map(([x, y, z, r]): Slice => ({ at: at(x, y, left * z), up: over, side: ahead, over: r * unit, under: r * unit, half: r * 1.4 * unit })), { cut: true, melt: 1.2 * unit });
  const inward = (y: number, z: number, turn: number): V3 => {
    const way = frame.way(-Math.cos(turn), 0, -Math.sin(turn));
    return clay.hit(at(20, y, z * 0.5).addScaledVector(way, -60 * unit), way, 100 * unit);
  };
  const furrow = [-29, -31.5, -34, -36.4].map((y) => inward(y, 0, 0));
  addGroove(clay, frame, furrow, (0.5 * unit) / frame.cm, (1.1 * unit) / frame.cm);
  const line = (left: number) => ([[-36.6, 0, 0], [-37.2, 3, 0.08], [-37.8, 6, 0.24], [-38, 8.6, 0.55], [-37.8, 10.6, 0.95], [-37.2, 11.4, 1.3], [-36.8, 11, 1.55], [-37.4, 10, 1.75]] as const).map(([y, z, turn]) => inward(y, left * z, left * turn));
  const lips = [line(1), line(-1)];
  for (const own of lips) addGroove(clay, frame, own, (0.5 * unit) / frame.cm, (1.4 * unit) / frame.cm);
  const cm = unit / frame.cm;
  return {
    lips, furrow, isDrawn: true, fine: [38 * cm, -42 * cm, -11 * cm, 13 * cm],
    // One dark shield: round above, a little narrower below.
    bare: (x, y, z) => {
      const [a, b, c] = of(x, y, z);
      const [u, v] = [c / (b > -20 ? 9.8 : 9.8 - 0.32 * (-20 - b)), (b + 20.4) / (b > -20.4 ? 7.4 : 8.4)];
      return smooth(1.08, 0.9, (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6)) * smooth(43, 46, a);
    },
    hole: (x, y, z) => {
      const [a, b, c] = of(x, y, z);
      const t = clamp((Math.abs(c) - 3.4) / 6.6);
      return smooth(1.3, 0.7, Math.hypot(b + 20.4 + 2 * t * t, Math.abs(c) - 3.4 - 6.6 * t) / (2.2 - 1.2 * t)) * smooth(43, 46, a);
    },
  };
}

/** A light muzzle and bridge, and dark skin around the eyes: 1 is the lightest, below 0 it gets darker. */
export function bearMask(frame: HeadFrame, { lines }: BigFace): (x: number, y: number, z: number) => number {
  const { of } = gridOf(frame, lines, BEAR_HEAD);
  return (x, y, z) => {
    const [a, b, side] = of(x, y, z);
    const c = Math.abs(side);
    if (a < -20) return 0;
    const muzzle = 0.13 * smooth(6, 26, a + 0.25 * b + 4) * smooth(-44, -36, b);
    const bridge = 0.1 * smooth(14, 7, c) * smooth(-8, 4, a) * smooth(22, 10, b);
    const eye = 0.5 * smooth(8, 3, Math.hypot((c - 15.4) * 0.85, b + 0.6)) * smooth(-10, -3, a) * smooth(13, 6, a);
    return clamp(Math.max(muzzle, bridge) * (1 - eye) - eye, -1, 1);
  };
}
