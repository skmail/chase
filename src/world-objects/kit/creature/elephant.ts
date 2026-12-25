/**
 * The head of an African elephant in clay, traced from one photo of the side and two of the front. Its grid stands upright, as the photo did: x ahead of the
 * eyes, y up and z to the side, and 565 units are the height of the withers. The face hangs straight down, so the axes of `HeadFrame` would lie across it.
 */
import type { HeadLines } from "../animal/head-lines.ts";
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Clay, Slice } from "../clay.ts";
import type { Skin, Tint } from "../shape.ts";
import type { BigFace, Muzzle } from "./big-cat.ts";
import type { Eye } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";
import { type P3, softened } from "./grid.ts";
import { addGroove } from "./mouth.ts";

/** How far the head looks down in the photo. */
const LOOK = 0.95;
/** Centimetres of the frame in one unit, and the lines that the traced head has in them. */
const UNIT = 75 / 565;
const [LONG, TALL, WIDE] = [17.28, 23.04, 11.25];

export interface TrunkGrid {
  at: (x: number, y: number, z?: number) => V3;
  way: (x: number, y: number, z?: number) => V3;
  of: (x: number, y: number, z: number) => P3;
  axes: readonly [V3, V3, V3];
  size: (half: P3) => P3;
  /** One unit in metres. */
  unit: number;
}
export function elephantGrid(frame: HeadFrame, { nose, top, bottom, half }: HeadLines): TrunkGrid {
  const [deep, tall, wide] = [(top[4]! - bottom[4]!) / TALL, nose / LONG, half[4]! / WIDE].map((by) => by * UNIT) as [number, number, number];
  const [c, s] = [Math.cos(LOOK), Math.sin(LOOK)];
  const way = (x: number, y: number, z = 0) => frame.way(x * c - y * s, x * s + y * c, z);
  return {
    at: (x, y, z = 0) => frame.at(x * deep * c - y * tall * s, x * deep * s + y * tall * c, z * wide),
    way,
    of: (x, y, z) => [(x * c + y * s) / deep, (y * c - x * s) / tall, z / wide],
    axes: [way(1, 0), way(0, 1), way(0, 0, 1)],
    size: ([x, y, z]) => [x * deep * frame.cm, y * tall * frame.cm, z * wide * frame.cm],
    unit: tall * frame.cm,
  };
}

/** Level sections of the skull from the crown to the lip: height, front, back and half the width. */
const SKULL = [[116, -30, -92, 34], [107, -6, -112, 58], [94, 14, -122, 76], [74, 25, -127, 87], [50, 33, -124, 90], [24, 37, -114, 88], [0, 39, -106, 85], [-26, 40, -98, 76], [-52, 42, -86, 67], [-76, 44, -66, 59], [-96, 43, -44, 51]] as const;
/** The lower jaw, that ends in a point behind the trunk: place, height, half its height and width. */
const JAW = [[-92, -62, 30, 54], [-78, -84, 23, 45], [-66, -98, 20, 37], [-56, -110, 15, 26], [-47, -120, 10, 16], [-41, -129, 5, 7]] as const;
/** The skin that a tusk comes out of. */
const SLEEVE = [[8, -44, 47, 17], [11, -70, 53, 17], [15, -94, 57, 15.5], [19, -112, 60, 13]] as const;
const TUSK = [[14, -90, 57], [19, -112, 60], [25, -134, 63], [38, -157, 66.5], [61, -177, 70], [90, -190, 73], [116, -195, 75]] as const;

export function addElephantSkull(clay: Clay, frame: HeadFrame, { lines }: BigFace): void {
  const { axes, at, size, unit } = elephantGrid(frame, lines);
  const ball = (x: number, y: number, z: number, half: P3, melt: number, cut = false) => clay.ball(at(x, y, z), size(half), { axes, melt: melt * unit, cut });
  const [fore, , side] = axes;
  clay.run(softened(SKULL).map(([y, front, back, half]): Slice => {
    const [deep, , wide] = size([(front - back) / 2, 1, half]);
    return { at: at((front + back) / 2, y), up: fore, side, over: deep, under: deep, half: wide };
  }), { melt: 9 * unit });
  clay.run(JAW.map(([x, y, high, half]): Slice => {
    const [, tall, wide] = size([1, high, half]);
    return { at: at(x, y), up: axes[1], side, over: tall, under: tall, half: wide, narrow: [0, 0.3] };
  }), { melt: 5 * unit });
  for (const left of [1, -1]) {
    // Two domes with a furrow between them.
    ball(-46, 98, left * 37, [46, 42, 35], 14);
    ball(-8, 82, left * 36, [26, 40, 32], 16);
    // The bone over the eye, and the arch from under it back to the ear.
    ball(-6, 18, left * 61, [28, 12, 13], 20);
    ball(-36, -26, left * 72, [40, 18, 14], 16);
    // The muscle of the jaw fills the cheek down to the lower lip.
    ball(-62, -56, left * 54, [32, 40, 18], 16);
    // Where the ear is hung.
    ball(-78, 24, left * 73, [16, 70, 15], 12);
    // The hollow of the temple.
    ball(-32, 40, left * 108, [25, 24, 21], 16, true);
    clay.run(SLEEVE.map(([x, y, z, r]): Slice => ({ at: at(x, y, left * z), up: fore, side, over: r * unit, under: r * unit, half: r * unit })), { melt: 11 * unit });
  }
}

/** Small eyes on the sides, low under the brow. */
export function elephantEyes(clay: Clay, frame: HeadFrame, { lines, eyeSize, eyeOpen, eyeAside }: BigFace): readonly [Eye, Eye] {
  const { at, axes: [, over], unit, way } = elephantGrid(frame, lines);
  const angle = mix(0.75, 1.2, eyeAside);
  const eye = (left: number): Eye => {
    const out = way(Math.cos(angle), 0, left * Math.sin(angle));
    const flat = way(-Math.sin(angle), 0, left * Math.cos(angle));
    const radius = 11 * eyeSize * unit;
    const skin = clay.hit(at(4, 0, left * 70).addScaledVector(out, 120 * unit), out.clone().negate(), 200 * unit);
    const [c, s] = [Math.cos(-0.22), Math.sin(-0.22)];
    return { middle: skin.addScaledVector(out, -radius * 0.95), out, along: flat.clone().multiplyScalar(c).addScaledVector(over, s).normalize(), up: over.clone().multiplyScalar(c).addScaledVector(flat, -s).normalize(), radius, half: 9 * eyeSize * unit, over: 4.6 * eyeSize * eyeOpen * unit, under: 4.4 * eyeSize * eyeOpen * unit };
  };
  return [eye(1), eye(-1)];
}

/** The folds around the eyes, and the corner of the mouth behind the trunk. */
export function addElephantMuzzle(clay: Clay, frame: HeadFrame, { lines }: BigFace, eyes: readonly Eye[]): Muzzle {
  const { at, unit, way } = elephantGrid(frame, lines);
  const cm = unit / frame.cm;
  for (const { middle, out, along, up, half } of eyes) {
    for (const [far, from, to, deep] of [[1.75, 0.5, 2.6, 0.9], [1.8, -2.7, -0.45, 1], [2.6, -2.5, -0.8, 0.8]] as const) {
      const fold = Array.from({ length: 7 }, (_, i) => {
        const turn = mix(from, to, i / 6);
        const place = middle.clone().addScaledVector(along, Math.cos(turn) * half * far * 1.15).addScaledVector(up, Math.sin(turn) * half * far * 0.86);
        return clay.hit(place.addScaledVector(out, 60 * unit), out.clone().negate(), 120 * unit);
      });
      addGroove(clay, frame, fold, deep * cm, 2.6 * cm);
    }
  }
  const line = (left: number) => ([[-30, -104], [-37, -90], [-44, -76], [-52, -64]] as const).map(([x, y]) => clay.hit(at(x, y, left * 160), way(0, 0, -left), 200 * unit));
  const lips = [line(1), line(-1)];
  for (const own of lips) addGroove(clay, frame, own, 2 * cm, 4 * cm);
  // Nothing of this face needs shorter edges than its eyes.
  return { lips, bare: () => 0, hole: () => 0, isDrawn: true, fine: [999, 0, 0, 0] };
}

/** Ivory that comes out of the sleeves, runs down and then forward. `long` is the setting of the tusks. */
export function addElephantTusks(skin: Skin, frame: HeadFrame, { lines }: BigFace, long: number, detail: number): void {
  const { at, unit } = elephantGrid(frame, lines);
  const root = TUSK[1];
  const by = long / 0.55;
  for (const left of [1, -1]) {
    const path = TUSK.map(([x, y, z], i) => (i < 2 ? at(x, y, left * z) : at(root[0] + (x - root[0]) * by, root[1] + (y - root[1]) * by, left * (root[2] + (z - root[2]) * by))));
    skin.tube(path, (t) => (10.4 * mix(0.7, 1, clamp(by)) * Math.sqrt(Math.max(1 - smooth(0.2, 1.02, t) * 0.9, 0.02)) * (t > 0.97 ? 0.45 : 1)) * unit, {
      sides: Math.max(Math.round(18 * detail), 6),
      // Stained at the skin, and worn pale at the end.
      tint: (_, t): Tint => { const [light, warm] = [mix(0.62, 0.92, smooth(0.12, 0.5, t)), mix(0.68, 0.8, smooth(0.1, 0.8, t))]; return [light, light * mix(0.88, 0.94, warm), light * warm]; },
    });
  }
}

/** Shade in the folds and hollows of the face, and dust on the brow: 1 is the lightest, below 0 it gets darker. */
export function elephantMask(frame: HeadFrame, { lines }: BigFace): (x: number, y: number, z: number) => number {
  const { of } = elephantGrid(frame, lines);
  return (px, py, pz) => {
    const [x, y, side] = of(px, py, pz);
    if (y > 170 || y < -150 || x < -110) return 0;
    const z = Math.abs(side);
    const eye = 0.42 * smooth(34, 10, Math.hypot(x - 2, (y + 1) * 1.25)) * smooth(60, 72, z);
    const temple = 0.16 * smooth(34, 8, Math.hypot(x + 32, y - 40)) * smooth(56, 72, z);
    const mouth = 0.5 * smooth(20, 4, Math.hypot((x + 44) * 0.9, (y + 86) * 0.45)) * smooth(-14, -26, x);
    const ear = 0.3 * smooth(-74, -92, x) * smooth(50, 70, z);
    return 0.05 * smooth(60, 120, y) - Math.max(eye, temple, mouth, ear);
  };
}
