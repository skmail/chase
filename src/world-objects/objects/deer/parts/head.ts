/** The face of a deer: dark eyes between lids, the low and wide nose pad with its two comma nostrils, and the line between pale lips. */
import { addLidEye, addLips, addRim, type Animal, clamp, lit, mix, type Outline, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export const EYE = "#170e09";
/** The bare skin of the lids and between the lips. */
const LID: Tint = [0.13, 0.105, 0.095];

/** The pad in the space of the animal: its middle, its three directions, and half its size along them. */
export interface Pad {
  middle: V3;
  ahead: V3;
  side: V3;
  up: V3;
  long: number;
  wide: number;
  high: number;
}
export function padOf({ spine, headKey, scale, build }: Animal): Pad {
  const size = scale * build.headSize;
  const end = spine.section(headKey(0.9));
  const ahead = spine.section(headKey(0.9)).top.clone().sub(spine.section(headKey(0.4)).top).addScaledVector(spine.section(headKey(0.9)).bottom.clone().sub(spine.section(headKey(0.4)).bottom), 1).normalize();
  const side = end.side.clone();
  const up = side.clone().cross(ahead).normalize();
  if (up.y < 0) up.negate();
  const middle = end.top.clone().addScaledVector(up, -0.037 * size).addScaledVector(ahead, 0.004 * size);
  return { middle, ahead, side, up, long: 0.0235 * size, wide: 0.0365 * size, high: 0.0245 * size };
}

/** Bare wet skin takes some of the blue of the sky. */
const cool = (tint: Tint, by: number): Tint => [tint[0] * by * 0.82, tint[1] * by * 1.02, tint[2] * by * 1.32];

/** A nostril lies aslant: round and low towards the middle, and narrow where it curls up to the outside. */
const HOLE: Outline = (c, s) => {
  const [x, y] = [c * 0.3, s * 0.2 * (1 - 0.5 * c) + 0.07 * c * c];
  return [x * 0.84 - y * 0.54, x * 0.54 + y * 0.84];
};

function addPad(bare: Skin, animal: Animal, lip: V3, tint: Tint, detail: number, exaggeration: number): void {
  const pad = padOf(animal);
  const { size } = animal.skull!;
  const end = animal.spine.section(animal.keys.nose);
  const { middle, ahead, side, up, long, high } = pad;
  const wide = pad.wide * (1 + exaggeration * 0.15);
  // A place on the pad: turned to the side and up from straight ahead.
  const on = (turn: number, rise: number, lift = 0): V3 => {
    const [c, s] = [Math.cos(rise), Math.sin(rise)];
    // The upper edge is low in the middle and rises to a soft wing over each nostril. Below, the pad narrows to the lip.
    const top = 1 - 0.2 * Math.exp(-((turn / 0.42) ** 2)) * smooth(0, 0.9, rise);
    const narrow = 1 - 0.62 * smooth(0, -1.05, rise);
    const wing = 1 + 0.12 * Math.exp(-(((Math.abs(turn) - 0.75) / 0.3) ** 2) - ((rise - 0.42) / 0.3) ** 2);
    const furrow = 1 - 0.07 * Math.exp(-((turn / 0.1) ** 2)) * smooth(0.6, -0.2, rise);
    const r = furrow * wing + lift / long;
    const [across, facing] = [c * Math.sin(turn), c * Math.cos(turn)];
    return middle.clone().addScaledVector(ahead, long * r * (facing > 0 ? facing ** 0.7 : facing * 1.5)).addScaledVector(side, wide * r * narrow * across).addScaledVector(up, high * r * top * s);
  };
  const [columns, rows] = [Math.max(Math.round(48 * detail), 10), Math.max(Math.round(22 * detail), 6)];
  const tintOf = new Map<V3, Tint>();
  const rings = Array.from({ length: rows }, (_, i) => {
    const open = mix(2.15, 0.05, i / (rows - 1));
    return Array.from({ length: columns }, (_, j) => {
      const angle = (j / columns) * Math.PI * 2;
      const [x, y] = [-Math.sin(open) * Math.cos(angle), Math.sin(open) * Math.sin(angle)];
      const p = on(Math.atan2(x, Math.cos(open)), Math.asin(clamp(y, -1, 1)));
      tintOf.set(p, cool(tint, 1.3 + 3.4 * smooth(-0.1, 0.75, y)));
      return p;
    });
  });
  bare.loft(rings, { crease: 80, ends: [false, true], tint: (p) => tintOf.get(p as V3) ?? tint });
  if (detail < 0.35) return;
  const sides = Math.max(Math.round(30 * detail), 8);
  const n = size * 0.001;
  for (const left of [1, -1]) {
    addRim(bare, (x, y, lift) => on(left * (0.78 + x), 0.06 + y, lift), HOLE, [
      { size: 1.5, high: -0.4 * n, low: -0.4 * n, tint: cool(tint, 1.9) },
      { size: 1.28, high: 1.5 * n, low: 0.9 * n, tint: cool(tint, 3.6) },
      { size: 1.08, high: 2 * n, low: 1.1 * n, tint: cool(tint, 1.6) },
      { size: 0.92, high: 1.2 * n, low: 0.8 * n, tint: lit(tint, 0.4) },
      { size: 0.78, high: 0.5 * n, low: 0.5 * n, tint: lit(tint, 0.12) },
      { size: 0.4, high: 0.4 * n, low: 0.4 * n, tint: lit(tint, 0.06) },
      { size: 0.1, high: 0.4 * n, low: 0.4 * n, tint: lit(tint, 0.06) },
    ], sides, -left);
  }
  // The furrow goes on from the pad over the front of the upper lip.
  const front = (level: number) => end.bottom.clone().lerp(end.top, (level + 1) / 2).addScaledVector(ahead, 0.0006 * size);
  bare.tube([front(0.5), front(0.2), front(-0.1), lip], 0.0011 * size, { sides: 5, up: vec(1, 0, 0), tint: () => lit(tint, 0.5) });
}

/** The sky in the eye: one clear light in the upper part of the ball, on the same side of both eyes. */
function addLight(eye: Skin, animal: Animal, left: number): void {
  const { half } = animal.species.skull!.eye;
  const { middle, out, along, up } = animal.skull!.socket(left);
  const a = half * animal.skull!.size;
  const ball = a * 1.245;
  const centre = middle.clone().addScaledVector(out, -a * 1.22 * 0.62);
  // Counter-clockwise seen from outside, on both sides of the head.
  const way = along.clone().cross(up).dot(out) > 0 ? 1 : -1;
  const spot = (r: number) => Array.from({ length: 14 }, (_, i) => {
    const turn = (i / 14) * Math.PI * 2 * way;
    const [x, y] = [a * (-0.2 - way * 0.14 + Math.cos(turn) * r), a * (0.27 + Math.sin(turn) * r * 0.7)];
    return centre.clone().addScaledVector(along, x).addScaledVector(up, y).addScaledVector(out, Math.sqrt(ball * ball - x * x - y * y));
  });
  eye.loft([spot(0.17), spot(0.06)], { crease: 80, ends: [false, true], tint: () => [34, 76, 128] });
}

export function addFace({ coat, eye, bare }: { coat: Skin; eye: Skin; bare: Skin }, animal: Animal, skinTint: (key: number, level?: number) => Tint, nose: Tint, detail: number, exaggeration: number): void {
  const skull = animal.skull!;
  const sides = Math.max(Math.round(38 * detail), 8);
  for (const left of [1, -1]) addLidEye(coat, eye, animal, skull, left, { fur: skinTint, rim: LID, sides, big: 1 + exaggeration * 0.6 });
  if (detail >= 0.5) for (const left of [1, -1]) addLight(eye, animal, left);
  const lip = addLips(coat, animal, skull, LID);
  addPad(bare, animal, lip, nose, detail, exaggeration);
}
