/**
 * The head of a big cat in clay, traced from photos exactly from the side and exactly from the front, in one grid: x ahead, y up, z to the side, the same unit on all three.
 * Its measure from the front is the distance between the pupils, 32 units: the head is twice as wide as that, the ears stand at its sides, and a broad flat bridge runs
 * straight down to a nose of two thirds of it. The eyes lie high beside the bridge, two pads meet in a line under the leather, and the chin stands free.
 */
import type { HeadLines } from "../animal/head-lines.ts";
import { clamp, mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Paint, Spot } from "../animal/clay.ts";
import type { FaceTraits } from "../animal/tables/heads.ts";
import type { Clay, Focus, Slice } from "../clay.ts";
import type { Tint } from "../shape.ts";
import type { Ear } from "./ears.ts";
import type { Eye } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";
import { BEAR_HEAD, gridOf, isBear, isBigCat, type P3 } from "./grid.ts";
import { addGroove } from "./mouth.ts";
import { blend } from "./paint.ts";

export interface BigFace {
  lines: HeadLines;
  eyeSize: number;
  eyeOpen: number;
  /** 0 looks ahead and 1 to the side. */
  eyeAside: number;
  traits?: FaceTraits;
  /** The beard of a tiger that stands off behind its cheeks, 0 to 1. */
  ruff?: number;
  /** The mouth of a tiger is 1 in all three: how large the chin is, how deep the line of the lips, and how large the dark spots of the whiskers. */
  mouth?: { chin: number; line: number; spots: number };
}
const MOUTH = { chin: 1, line: 1, spots: 1 };
export interface Muzzle {
  lips: readonly V3[][];
  /** The furrow from the nose to the lips, of a cat and a hare. */
  furrow?: readonly V3[];
  /** The dark spots where whiskers grow, 0 to 1. */
  spots?: (x: number, y: number, z: number) => number;
  /** Where nose and lips need small faces, in centimetres of the head: they begin so far ahead, lie between two heights, and are half so wide. */
  fine?: readonly [front: number, low: number, high: number, wide: number];
  /** The edge of the lower lip right under the pads, as one sees it. The fold itself is hidden from the front. */
  edge?: readonly V3[];
  /** Where the nose is bare: 1 in its middle. */
  bare: (x: number, y: number, z: number) => number;
  hole: (x: number, y: number, z: number) => number;
  /** How long an edge may be at a place in the world, in metres: a nostril needs shorter ones than the lips. */
  finest?: (at: Readonly<V3>) => number;
  /** Where the nostrils are, for the first grid of the skin. */
  holes?: Focus;
  /** The leather has its colour in the picture of the coat. A surface of its own ends in steps when the mesh gets lighter. */
  isDrawn?: boolean;
}

/** The front of an eye. */
const EYE = [5.5, 6.5, 16] as const;
/** The skin in the shade of an ear. */
const HOLLOW: Tint = [0.13, 0.085, 0.06];
const turned = (a: V3, b: V3, by: number) => a.clone().multiplyScalar(Math.cos(by)).addScaledVector(b, Math.sin(by)).normalize();
const bell = (d: number) => Math.exp(-d * d);
/** The pads of the upper lip: the middle and half the size of each. */
const PAD = [20.5, -29.5, 9.2] as const;
const PAD_HALF = [11.6, 10, 9.8] as const;
/** Upright sections of the skull: place, crown, jaw and half the width. */
const SKULL = [[-52, 38, -44, 29], [-40, 41.5, -44, 31.5], [-26, 41.5, -43, 32], [-14, 38, -42.5, 30.5], [-5, 31, -42, 27.5], [2, 24, -41.5, 23], [8, 15, -40, 18.5], [12, 6, -38, 13]] as const;
/** The bridge from the forehead to the nose: place, height, half its width. */
const BRIDGE = [[-5, 31, 11.5], [3, 24.8, 11.2], [9.5, 18.6, 10.6], [15, 10.8, 10.2], [20, 1.4, 10.1], [26, -7.6, 10.3], [31.5, -14, 10.7], [35, -18.6, 10.2]] as const;
/** The sides of the snout under the bridge. */
const SNOUT = [[-16, -12, -41, 22], [-6, -10, -41, 22.5], [4, -9, -41, 21.5], [11, -10, -40, 20], [18, -13, -39, 18.2], [24, -17, -37.5, 15], [28, -21, -36, 10]] as const;

export function addBigSkull(clay: Clay, frame: HeadFrame, { lines, ruff = 0, mouth: { chin } = MOUTH }: BigFace): void {
  const { axes, at, size, unit, wide } = gridOf(frame, lines);
  const { over, side, cm } = frame;
  const upright = ([x, top, bottom, half]: readonly [number, number, number, number], narrow: Slice["narrow"]): Slice => ({ at: at(x, (top + bottom) / 2), up: over, side, over: ((top - bottom) / 2) * unit, under: ((top - bottom) / 2) * unit, half: half * wide * cm, narrow });
  const ball = (x: number, y: number, z: number, half: P3, melt: number) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit });
  clay.run(SKULL.map((row) => upright(row, [0.02, 0.3])), { melt: 6 * unit });
  // The cheek is widest under and behind the eye, and the jaw muscle fills the corner behind the mouth.
  for (const left of [1, -1]) {
    ball(-13, -9, left * 18.5, [14, 10, 11], 6);
    ball(-24, -25, left * 14, [15, 14, 14], 7);
    if (ruff > 0) for (const [x, y, z, r] of [[-27, 4, 28, 10], [-26, -10, 33, 13], [-27, -25, 27, 15], [-31, -36, 15, 14]] as const) ball(x, y, left * (z - 8 * (1 - ruff)), [r * 0.95, r * 1.1, r], 7);
  }
  clay.run(SNOUT.map((row) => upright(row, [0.25, 0.1])), { melt: 7 * unit });
  clay.run(BRIDGE.map(([x, y, half]): Slice => ({ at: at(x - 4.6, y - 5), up: frame.way(0.68, 0.73), side, over: 6.8 * unit, under: 9 * unit, half: half * wide * cm, narrow: [0, 0] })), { melt: 4.5 * unit });
  // The chin first, so the pads lie over it with a sharp fold. It is flat below, in one line with the jaw, and as wide as the lips over it.
  clay.run(([[-8, -37.4, 6.6, 15], [2, -39.8, 7.3, 14.8], [11, -41.4, 8.2, 14.6], [18.5, -41, 9, 13.6], [22.5, -41, 7, 10.4]] as const).map(([x, y, high, half]): Slice => ({ at: at(x - (1 - chin) * 13 * smooth(-8, 22, x), y), up: over, side, over: high * mix(1, chin, 0.9 * smooth(2, 18, x)) * unit, under: high * mix(1, chin, 0.5 * smooth(2, 18, x)) * unit, half: half * mix(1, chin, smooth(-2, 18, x)) * wide * cm, narrow: [0.1, 0.1] })), { melt: 4 * unit });
  for (const left of [1, -1]) {
    ball(PAD[0], PAD[1], left * PAD[2], PAD_HALF, left === 1 ? 1.6 : 1.1);
    // The bone over the eye, that falls to the bridge.
    ball(1.5, EYE[1] + 7.2, left * 14.4, [6.5, 3.4, 6.6], 5);
  }
}

/** Small eyes that look ahead, deep between bridge and cheek. The inner corner lies lower. */
export function bigEyes(clay: Clay, frame: HeadFrame, { lines, eyeSize, eyeOpen, eyeAside }: BigFace): readonly [Eye, Eye] {
  const { at, unit } = gridOf(frame, lines);
  const angle = mix(0.3, 1.1, eyeAside);
  const eye = (left: number): Eye => {
    const out = frame.way(Math.cos(angle), 0.02, left * Math.sin(angle));
    const flat = frame.way(-Math.sin(angle), 0, left * Math.cos(angle));
    const up = out.clone().cross(flat).multiplyScalar(-left).normalize();
    const radius = 5.2 * eyeSize * unit;
    const skin = clay.hit(at(EYE[0], EYE[1], left * EYE[2]).addScaledVector(out, 30 * unit), out.clone().negate(), 60 * unit);
    const slant = 0.24;
    return { middle: skin.addScaledVector(out, -radius * 1.02), out, along: turned(flat, up, slant), up: turned(up, flat, -slant), radius, half: 4.2 * eyeSize * unit, over: 2.5 * eyeSize * eyeOpen * unit, under: 2.6 * eyeSize * mix(0.5, 1, eyeOpen) * unit };
  };
  return [eye(1), eye(-1)];
}

/** A nostril is a comma: a round opening beside the middle of the leather, drawn out to its upper corner in a slit. Height, side, and half its width. */
const COMMA = [[-26.6, 4.3, 1.75], [-25.9, 6, 1.7], [-24.9, 7.9, 1.25], [-24, 9.6, 0.7]] as const;
/** How far a place on the leather is from the middle of the comma, in parts of its width: below 1 it is in the nostril. */
function inComma(b: number, c: number): number {
  let near = Infinity;
  for (let i = 0; i + 1 < COMMA.length; i++) {
    const [[y, z, from], [toY, toZ, to]] = [COMMA[i]!, COMMA[i + 1]!];
    const [high, wide] = [toY - y, toZ - z];
    const t = clamp(((b - y) * high + (c - z) * wide) / (high * high + wide * wide));
    near = Math.min(near, Math.hypot(b - y - high * t, c - z - wide * t) / mix(from, to, t));
  }
  return near;
}
/** Goes around the mouth, and finds at each place where the skin jumps back from the pad to the lip under it. */
function edgeOf(inward: (y: number, z: number, turn: number) => V3, deep: (at: V3, turn: number) => number): V3[] {
  const places = Array.from({ length: 41 }, (_, i) => {
    const t = i / 20 - 1;
    const [z, turn] = [15.4 * Math.sin((t * Math.PI) / 2), Math.sign(t) * 1.75 * Math.abs(t) ** 1.7];
    let [y, most] = [-38, 0];
    for (let at = -33; at > -43; at -= 0.3) {
      const jump = deep(inward(at - 0.3, z, turn), turn) - deep(inward(at, z, turn), turn);
      if (jump > most) [y, most] = [at - 0.3, jump];
    }
    return { y, z, turn };
  });
  const mean = (i: number) => { const near = places.slice(Math.max(i - 2, 0), i + 3).map(({ y }) => y).sort((a, b) => a - b); return near[Math.floor(near.length / 2)]!; };
  return places.map(({ z, turn }, i) => inward((mean(i) + mean(Math.max(i - 1, 0)) + mean(Math.min(i + 1, 40))) / 3, z, turn));
}
/** Leather, pads and the line of the lips. */
export function addBigMuzzle(clay: Clay, frame: HeadFrame, { lines, mouth: { line: deep, spots } = MOUTH }: BigFace): Muzzle {
  const { axes, at, of, size, unit } = gridOf(frame, lines);
  const { ahead } = frame;
  const ball = (x: number, y: number, z: number, half: P3, melt: number) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit });
  ball(31.5, -22.8, 0, [6.3, 3.8, 7], 2);
  for (const left of [1, -1]) ball(28.6, -23.2, left * 7.2, [5, 3.4, 4.8], 1.6);
  ball(29.6, -27.4, 0, [4.6, 5, 3.8], 1.4);
  const inward = (y: number, z: number, turn: number): V3 => {
    const way = frame.way(-Math.cos(turn), 0, -Math.sin(turn));
    return clay.hit(at(6, y, z * 0.5).addScaledVector(way, -60 * unit), way, 100 * unit);
  };
  // Balls in a row, found from straight ahead before the first is cut. Sections would leave walls on a line that runs back so steeply.
  const back = ahead.clone().negate();
  const holes = Array.from({ length: 10 }, (_, k) => {
    const [i, t] = [Math.min(Math.floor(k / 3), 2), k < 9 ? (k % 3) / 3 : 1];
    const [y, z, r] = COMMA[i]!.map((from, n) => mix(from, COMMA[i + 1]![n]!, t)) as [number, number, number];
    return [1, -1].map((left) => ({ r, middle: clay.hit(at(60, y, left * z), back, 80 * unit) }));
  }).flat();
  for (const { r, middle } of holes) clay.ball(middle, size([r * 1.9, r, r]), { axes, cut: true, melt: 0.35 * unit });
  const furrow = [-30.6, -32.2, -33.8, -35.4].map((y) => inward(y, 0, 0));
  addGroove(clay, frame, furrow, 0.5 * unit / frame.cm, 1.1 * unit / frame.cm);
  // From the middle down under each pad, and up a little to the corner.
  const line = (left: number) => ([[-35.4, 0, 0], [-37, 3, 0.08], [-38.6, 7, 0.24], [-39.4, 11, 0.55], [-39.6, 14, 0.95], [-39.4, 15.4, 1.3], [-39, 14.4, 1.62], [-38.6, 11, 1.86]] as const).map(([y, z, turn]) => inward(y, left * z, left * turn));
  const lips = [line(1), line(-1)];
  for (const own of lips) addGroove(clay, frame, own, 0.5 * mix(1, deep, 0.4) * unit / frame.cm, 1.5 * deep * unit / frame.cm);
  const edge = edgeOf(inward, (at, turn) => at.dot(frame.way(-Math.cos(turn), 0, -Math.sin(turn))) / unit);
  // Four rows of whiskers on each pad.
  const roots = Array.from({ length: 20 }, (_, i) => [24 - Math.floor(i / 4) * 4.2 - (i % 4) * 0.9, -26.2 - (i % 4) * 3.2 - Math.floor(i / 4) * 0.35] as const);
  const cm = unit / frame.cm;
  return {
    // To the side the lines for the eyes are close enough.
    holes: { at: at(33.5, -25.4, 0), reach: { x: 5 * unit, y: 3 * unit, z: -Infinity }, size: 0.9 * unit },
    finest: (point) => {
      const [a, b, c] = of(...frame.of(point));
      return a < 22 ? Infinity : (0.32 + 0.3 * Math.max(inComma(b, Math.abs(c)) - 1.4, 0)) * unit;
    },
    lips, furrow, edge, isDrawn: true, fine: [17 * cm, -41 * cm, -20 * cm, 14 * cm],
    bare: (x, y, z) => {
      const [a, b, c] = of(x, y, z);
      // Two wings along the end of the bridge, and between the pads down to a narrow foot.
      const [t, u] = [(-19.9 - b) / 11.2, Math.abs(c) / 11.6];
      return smooth(-1, 1, Math.min((t - 0.13 * (1 - Math.min(u, 1) ** 1.6)) / 0.06, (1 - t) / 0.07, (mix(1, 0.1, smooth(0.36, 0.86, t)) - u) / 0.08)) * smooth(20, 24, a);
    },
    hole: (x, y, z) => { const p = of(x, y, z); return smooth(1.08, 0.78, inComma(p[1], Math.abs(p[2]))) * smooth(22, 26, p[0]); },
    spots: (x, y, z) => { const [a, b, c] = of(x, y, z); return Math.abs(c) < 7 ? 0 : Math.min(0.9 * spots, 1.5) * smooth(1.25 * spots ** 0.5, 0.5 * spots ** 0.5, Math.min(...roots.map(([p, q]) => Math.hypot(p - a, q - b)))); },
  };
}

export interface BigEarLook {
  length: number;
  width: number;
  /** 0 stands up and 1 lies low at the side. */
  aside: number;
}
/** The two ears as thick round bowls that look ahead and a little to the side: their middle, the way they look, and half their size. */
function bowls(frame: HeadFrame, { lines, traits }: Pick<BigFace, "lines" | "traits">, { length, width, aside }: BigEarLook) {
  if (traits && isBear({ traits })) {
    // Short and round, far apart on the corners of the skull, and leaning out.
    const { at, unit } = gridOf(frame, lines, BEAR_HEAD);
    return ([1, -1] as const).map((left) => {
      const out = frame.way(Math.cos(0.45), 0.02, left * Math.sin(0.45));
      const up = frame.way(-0.1, Math.cos(0.2 + aside), left * Math.sin(0.2 + aside));
      up.addScaledVector(out, -up.dot(out)).normalize();
      return { left, middle: at(-40, 17 + 13 * length, left * (33 + 7 * length)), out, up, across: up.clone().cross(out).multiplyScalar(left).normalize(), half: [14 * width * unit, 15 * length * unit, 7.5 * unit] as const };
    });
  }
  const { at, unit } = gridOf(frame, lines);
  const angle = mix(0.66, 1.41, aside);
  const [tall, wide] = [18.5 * length, 17 * width * mix(1, length, 0.35)];
  // A long ear grows out of the same root.
  const far = 42 + (tall - 18.5) * 0.9;
  return ([1, -1] as const).map((left) => {
    const out = frame.way(Math.cos(0.62), 0.05, left * Math.sin(0.62));
    const up = frame.way(-0.1, Math.cos(angle * 0.55), left * Math.sin(angle * 0.55));
    up.addScaledVector(out, -up.dot(out)).normalize();
    return { left, middle: at(-20, 7 + far * Math.cos(angle), left * (2 + far) * Math.sin(angle)), out, up, across: up.clone().cross(out).multiplyScalar(left).normalize(), half: [wide * unit, tall * unit, 7 * unit] as const };
  });
}
/** The bowls of a big cat. Long, hanging and waving ears are the leaves of any other animal. */
export function bigEarLook(face: { traits: FaceTraits }, p: { earLength: number; earWidth: number; earAside: number; earHang: number; earWave: number }, larger: number): BigEarLook | undefined {
  const isBowl = (isBigCat(face) || isBear(face)) && p.earLength > 0.2 && p.earLength < 1.5 && p.earHang < 0.04 && p.earWave === 0;
  return isBowl ? { length: p.earLength * larger, width: p.earWidth, aside: p.earAside } : undefined;
}
/** Thick at the rim and hollow in the middle. The leaves of the hairs lie in the hollow. */
export function addBigEars(clay: Clay, frame: HeadFrame, face: BigFace, look: BigEarLook): readonly [Ear, Ear] {
  const { unit } = gridOf(frame, face.lines);
  const ears = bowls(frame, face, look).map(({ left, middle, out, up, across, half: [wide, tall, thick] }): Ear => {
    const axes = [across, up, out] as const;
    clay.ball(middle, [wide, tall, thick], { axes, melt: 3 * unit });
    clay.ball(middle.clone().addScaledVector(up, -tall * 0.62).addScaledVector(out, -thick * 0.5), [wide * 0.78, tall * 0.5, thick * 1.5], { axes, melt: 4 * unit });
    const deep = middle.clone().addScaledVector(out, thick * 1.32).addScaledVector(up, -tall * 0.06);
    clay.ball(deep, [wide * 0.7, tall * 0.72, thick * 1.5], { axes, cut: true, melt: 1.6 * unit });
    return { left, at: (t, a, over) => {
      const [y, x] = [mix(-0.66, 0.68, t), a * 0.66 * Math.sqrt(Math.max(1 - mix(-0.8, 0.9, t) ** 2, 0.02))];
      return deep.clone().addScaledVector(across, x * wide).addScaledVector(up, y * tall).addScaledVector(out, -thick * 1.5 * Math.sqrt(Math.max(1 - (x / 0.7) ** 2 - (y / 0.72) ** 2, 0)) + over * frame.cm);
    } };
  });
  return [ears[0]!, ears[1]!];
}
/** Where a place lies in the nearer ear: `on` is 1 in it, `inside` 1 in its hollow, `behind` 1 on its back. */
export function bigEarAt(frame: HeadFrame, face: BigFace, look: BigEarLook): (at: Readonly<V3>) => { on: number; inside: number; behind: number } {
  const both = bowls(frame, face, look);
  return (point) => {
    const { middle, out, up, across, half: [wide, tall, thick] } = both[frame.of(point)[2] > 0 ? 0 : 1]!;
    const rel = point.clone().sub(middle);
    const [a, b, c] = [rel.dot(across) / wide, rel.dot(up) / tall, rel.dot(out) / thick];
    const on = smooth(1.3, 1.02, Math.hypot(a, b)) * smooth(2.4, 1.6, Math.abs(c)) * smooth(-0.8, -0.35, b);
    return { on, inside: smooth(0.86, 0.5, Math.hypot(a, b + 0.06)) * smooth(-0.9, -0.5, c), behind: on * smooth(-0.1, -0.6, c) * smooth(-0.1, 0.25, b) };
  };
}

/** The colours of the ears: dark in the hollow and black on the back, on the coat without its mane. */
export function bigEarPaint(paint: (spot: Spot) => Paint, coat: (spot: Spot) => Paint, frame: HeadFrame, face: BigFace, look: BigEarLook): (spot: Spot) => Paint {
  const ear = bigEarAt(frame, face, look);
  const [shade, back] = face.traits && isBear({ traits: face.traits }) ? [0.55, 0.2] : [0.72, 0.8];
  return (spot) => {
    const own = paint(spot);
    if (spot.part !== 0 || spot.limb >= 0) return own;
    const { on, inside, behind } = ear(spot.at);
    return on === 0 ? own : { ...own, tint: blend(blend(own.tint, coat(spot).tint, on), HOLLOW, Math.max(shade * inside, back * behind)) };
  };
}

/** Short edges at the rims of the ears, and in the nostrils of a muzzle that is given. `cm` is a centimetre of the head. */
export const bigFine = (fine: (x: number, y: number, z: number) => number, ear: ReturnType<typeof bigEarAt>, cm: number, { finest }: Partial<Muzzle> = {}) => (x: number, y: number, z: number): number => {
  const at = vec(x, y, z);
  return Math.min(fine(x, y, z), ear(at).on > 0 ? 0.6 * cm : 1, finest?.(at) ?? 1);
};

/** White around the mouth and under the eyes, a dark rim that runs down from the inner corner, a grey bridge: 1 is the lightest, below 0 it gets darker. */
export function bigMask(frame: HeadFrame, { lines }: BigFace): (x: number, y: number, z: number) => number {
  const { of } = gridOf(frame, lines);
  return (x, y, z) => {
    const [a, b, side] = of(x, y, z);
    if (a < -16) return 0;
    const [c, front] = [Math.abs(side), smooth(-10, -2, a)];
    const chin = 0.8 * smooth(-36, -41, b) * smooth(-14, 6, a);
    const lip = 0.85 * smooth(-27, -34, b) * smooth(8, 17, a);
    // Seen from the eye: out along its slant, and up.
    const [u, v] = [c - EYE[2], b - EYE[1] - 0.24 * (c - EYE[2])];
    const under = 0.9 * bell(Math.hypot((v + 6) / 2.6, (u + 0.5) / 5.6)) * front;
    const over = 0.28 * bell(Math.hypot((b - EYE[1] - 7.4) / 3, (c - 11.8) / 3.4)) * front;
    const rim = 1.15 * smooth(1.75, 1.3, Math.hypot(u / 4.7, v / 3)) * front;
    // The tear runs down beside the bridge and fades.
    const tear = 1.1 * bell((c - 10.6 - 0.06 * (b - 4)) / 1.7) * smooth(7, 4, b) * smooth(-17, 1, b) ** 1.6 * front;
    const bridge = 0.22 * smooth(12, 8, c) * smooth(4, -8, b) * smooth(-24, -18, b) * smooth(8, 16, a);
    return clamp(Math.max(chin, lip, under, over) * (1 - Math.max(rim, tear)) - Math.max(rim, 0.9 * tear, bridge), -1, 1);
  };
}
