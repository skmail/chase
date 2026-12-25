/**
 * The head of a giraffe in clay, traced from one photo exactly from the side and one of the front. x runs ahead of the eyes along the face, y up, z to the
 * side, and the head is 186 units long. It is a long narrow wedge with two blunt horns of bone under the skin, a low bump before them and long soft lips.
 */
import { clamp, smooth, type V3 } from "../animal/skin.ts";
import type { Clay, Slice } from "../clay.ts";
import type { BigFace, Muzzle } from "./big-cat.ts";
import type { Eye } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";
import { GIRAFFE_HEAD, gridOf, type P3, softened } from "./grid.ts";
import { addGroove } from "./mouth.ts";

/** Upright sections from the poll to the upper lip: place, upper line, lower line, half the width. */
const SKULL = [[-66, 3, -42, 16], [-56, 13, -58, 23], [-44, 18, -67, 27], [-30, 21, -70, 30], [-16, 23, -68, 32], [0, 24, -61, 32], [14, 21, -54, 27], [29, 16, -48, 22], [46, 12.5, -42, 18.5], [62, 9.5, -34, 17], [76, 6.5, -25, 16.5], [88, 4.5, -22, 17], [99, 0, -21, 16.5], [108, -5, -20.5, 14]] as const;
/** The lower jaw and its lip: place, middle, half its height and width. */
const JAW = [[34, -41, 7, 13], [50, -36, 7, 11], [66, -30, 6.6, 10], [80, -27, 6.6, 11], [92, -26, 6.4, 11.5], [101, -24.5, 4.8, 9]] as const;
/** One horn from its broad root to its blunt end: place, height, side and radius. */
const HORN = [[-38, 8, 13, 13], [-47, 18, 14, 10.6], [-55, 26, 15, 8.6], [-62, 34, 16, 7.8], [-68, 41, 16.6, 8.4]] as const;
/** The line of the lips: height, side, and how far round the muzzle it is looked at from. */
const LIPS = [[106, -19.5, 0], [104, -19.5, 0.6], [98, -19.8, 1.2], [90, -20.4, 1.5], [80, -22.2, 1.55], [70, -24.4, 1.57], [62, -25.6, 1.57]] as const;

export function addGiraffeSkull(clay: Clay, frame: HeadFrame, { lines }: BigFace): void {
  const { axes, at, size, unit, wide } = gridOf(frame, lines, GIRAFFE_HEAD);
  const { over, side, cm } = frame;
  const ball = (x: number, y: number, z: number, half: P3, melt: number) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit });
  const upright = ([x, top, bottom, half]: readonly [number, number, number, number], narrow: Slice["narrow"]): Slice =>
    ({ at: at(x, (top + bottom) / 2), up: over, side, over: ((top - bottom) / 2) * unit, under: ((top - bottom) / 2) * unit, half: half * wide * cm, narrow });
  clay.run(softened(SKULL).map((row) => upright(row, [0.24, 0.34])), { melt: 7 * unit });
  clay.run(softened(JAW).map(([x, y, high, half]) => upright([x, y + high, y - high, half], [0.1, 0.24])), { melt: 4 * unit });
  // The bump on the forehead, and the upper lip that hangs over the lower one.
  ball(-5, 23, 0, [15, 8, 10], 9);
  ball(104, -11.5, 0, [12, 9.5, 11], 5);
  for (const left of [1, -1]) {
    ball(98, -12, left * 8, [13, 9, 9], 5);
    // The bone over the eye, the cheekbone under it, and the flat muscle of the jaw.
    ball(-3, 10.5, left * 25, [16, 5.5, 9], 6);
    ball(10, -19, left * 21, [24, 7, 7], 9);
    ball(-24, -38, left * 21, [21, 24, 10], 9);
    const horn = HORN.map(([x, y, z, r]): Slice => ({ at: at(x, y, left * z), up: frame.way(0.78, 0.62), side, over: r * unit, under: r * unit, half: r * unit }));
    clay.run(horn, { melt: 6 * unit });
    ball(-70, 43.5, left * 16.8, [8, 8, 8], 3);
  }
}

/** Large dark eyes that look to the side and a little down along the face. */
export function giraffeEyes(clay: Clay, frame: HeadFrame, { lines, eyeSize, eyeOpen, eyeAside }: BigFace): readonly [Eye, Eye] {
  const { at, unit } = gridOf(frame, lines, GIRAFFE_HEAD);
  const angle = 0.7 + 0.62 * eyeAside;
  const eye = (left: number): Eye => {
    const out = frame.way(Math.cos(angle), 0.06, left * Math.sin(angle));
    const flat = frame.way(-Math.sin(angle), 0, left * Math.cos(angle));
    const up = out.clone().cross(flat).multiplyScalar(-left).normalize();
    const radius = 14.2 * eyeSize * unit;
    const skin = clay.hit(at(-2, 0, left * 20).addScaledVector(out, 50 * unit), out.clone().negate(), 80 * unit);
    const turn = 0.2;
    const along = flat.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, -Math.sin(turn)).normalize();
    const above = up.clone().multiplyScalar(Math.cos(turn)).addScaledVector(flat, Math.sin(turn)).normalize();
    return { middle: skin.addScaledVector(out, -radius * 0.8), out, along, up: above, radius, half: 11.4 * eyeSize * unit, over: 7.4 * eyeSize * eyeOpen * unit, under: 6.2 * eyeSize * eyeOpen * unit };
  };
  return [eye(1), eye(-1)];
}

/** Two slits high on the muzzle, each with a soft rim, and the long line of the lips. */
export function addGiraffeMuzzle(clay: Clay, frame: HeadFrame, { lines }: BigFace): Muzzle {
  const { axes, at, of, size, unit } = gridOf(frame, lines, GIRAFFE_HEAD);
  const cm = unit / frame.cm;
  for (const left of [1, -1]) {
    clay.ball(at(89, -3, left * 10.5), size([11, 6, 5.4]), { axes, melt: 3.4 * unit });
    const [long, out] = [frame.way(0.9, -0.36, left * 0.12), frame.way(0.2, 0.55, left * 0.8)];
    clay.ball(at(92, -2, left * 13), [8.5 * unit, 3.6 * unit, 5.6 * unit], { axes: [long, out.clone().cross(long).normalize(), out], cut: true, melt: 1 * unit });
  }
  const inward = (x: number, y: number, turn: number): V3 => {
    const way = frame.way(-Math.cos(turn), 0, -Math.sin(turn));
    return clay.hit(at(Math.min(x, 96), y).addScaledVector(way, -60 * unit), way, 100 * unit);
  };
  const line = (left: number) => LIPS.map(([x, y, turn]) => inward(x, y, left * turn));
  const lips = [line(1), line(-1)];
  for (const own of lips) addGroove(clay, frame, own, 0.9 * cm, 1.8 * cm);
  return {
    lips, isDrawn: true, bare: () => 0, fine: [70 * cm, -32 * cm, -16 * cm, 16 * cm],
    hole: (x, y, z) => {
      const [a, b, c] = of(x, y, z);
      const [u, v] = [a - 92, b + 2];
      return smooth(1.25, 0.6, Math.hypot((u * 0.93 - v * 0.37) / 8.5, (u * 0.37 + v * 0.93) / 4)) * smooth(5.5, 8.5, Math.abs(c));
    },
  };
}

/** Dark tufts on the horns, dark lashes over the eyes, and a grey shade between the nostrils: below 0 it gets darker. */
export function giraffeMask(frame: HeadFrame, { lines }: BigFace): (x: number, y: number, z: number) => number {
  const { of } = gridOf(frame, lines, GIRAFFE_HEAD);
  return (px, py, pz) => {
    const [x, y, side] = of(px, py, pz);
    const z = Math.abs(side);
    const rough = Math.sin(x * 1.7 + z * 2.3) + Math.sin(z * 3.1 - y * 1.9);
    const tuft = smooth(28, 37, y + 0.35 * (-x - 58) + 1.6 * rough);
    const lash = 0.85 * smooth(1.25, 0.8, Math.hypot((x + 4) / 17, (y - 9.2 + 0.012 * (x + 4) ** 2) / 2.4)) * smooth(17, 22, z);
    const nose = 0.3 * smooth(70, 88, x) * smooth(-10, -1, y);
    return clamp(-Math.max(tuft, lash, nose), -1, 0);
  };
}

/** 1 on the crown, the bridge and the horns, which are brown all over, and down to -1 on the pale cheeks, the lips and around the eyes. */
export function giraffeCrown(frame: HeadFrame, { lines }: BigFace): (at: V3) => number {
  const { of } = gridOf(frame, lines, GIRAFFE_HEAD);
  return (point) => {
    const [x, y, side] = of(...frame.of(point));
    if (x < -90) return 0;
    const brown = smooth(5, 19, y + 0.12 * Math.max(x, 0) + Math.sin(x * 0.4 + side * 0.3)) * smooth(-72, -60, x + 0.8 * Math.max(y - 15, 0)) * smooth(84, 50, x);
    const pale = Math.max(0.75 * smooth(-34, 24, x), smooth(26, 15, Math.hypot(x + 3, y)));
    return brown > 0.3 ? brown : brown - pale * (1 - brown / 0.3);
  };
}
