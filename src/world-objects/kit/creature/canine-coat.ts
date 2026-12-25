/** The coat of the dog family: the mask of a wolf, the bare nose, and the fur. Places on the head are in centimetres of the head of a wolf. */
import type { Rng } from "../rng.ts";
import type { Skin } from "../shape.ts";
import { growFur } from "../animal/fur.ts";
import { mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Animal } from "../animal/species.ts";
import type { HeadFrame } from "./frame.ts";
import { bump } from "./paint.ts";

/** The mask in centimetres of the head: white cheeks and lips, spots over the eyes, a dark forehead and a dark line from the eye. */
export function canineMask(x: number, y: number, z: number): { light: number; dark: number; warm: number } {
  const wide = Math.abs(z);
  const lips = smooth(-2.4, -4.6, y + 0.16 * x) * smooth(-9, -3, x);
  const cheek = smooth(-1.2, -3.2, y) * smooth(-9.5, -5, x) * smooth(1.6, 3, wide);
  // Pale spots over the eyes, and a dark line on each side of the furrow of the forehead.
  const brow = bump(Math.hypot((wide - 2.3) / 1.2, (y - 1.9) / 0.85), 0.9) * smooth(-4, -1, x);
  const forehead = smooth(1.2, 3.2, y) * smooth(2.4, 0, x);
  const line = bump(y + 0.25 + (x + 1) * -0.18, 0.75) * smooth(-0.5, -2.2, x) * smooth(-8.5, -5, x) * smooth(2.5, 3.8, wide);
  const bridge = smooth(2.2, 1.2, wide) * smooth(1, 3, x) * smooth(-4.8, -3.4, y + 0.1 * x);
  return { light: Math.max(lips, cheek * 0.95, brow * 0.75), dark: Math.max(forehead * 0.7, line * 0.9, bridge * 0.2, 0.6 * bump(wide - 0.9 - 0.3 * Math.max(y - 1, 0), 0.5) * smooth(0.6, 1.6, y) * smooth(5, 3, y)), warm: Math.max(bridge * 0.8, 0.5 * smooth(-3, -6, x) * smooth(2, 0, Math.abs(y - 1))) };
}

/** How far a point lies on the bare pad of the nose, and in a nostril, both 0 to 1. */
export function canineNose(ahead: number, y: number, z: number, snout: number): { pad: number; hole: number } {
  const x = ahead - 10.35 * snout;
  if (x < -1.3 || y < -6.9 || y > -3.4) return { pad: 0, hole: 0 };
  const wide = Math.abs(z);
  // The upper edge runs back over the bridge, and below the pad ends in a point.
  const inside = Math.min(mix(0.35, 2, smooth(-6.6, -5.5, y)) - wide, x + 0.95 - 0.25 * smooth(0.5, 1.6, wide) + 0.35 * smooth(-5.4, -6.4, y));
  const far = Math.hypot((wide - 0.85) / 1.6, y + 5.08 + 0.12 * wide);
  return { pad: smooth(-0.1, 0.25, inside), hole: smooth(0.3, 0.14, far) * smooth(0.2, 0.6, x) };
}

/** How fine the hair of a wolf is against that of a goat. In steps, so not every wolf needs an own drawing. */
export const canineHair = (height: number, length: number): number => Math.max(Math.round(height * mix(8, 15, length)) / 20, 0.05);

export interface CanineFur {
  length: number;
  detail: number;
  strands: boolean;
  tail: (at: V3) => V3;
  tailLength: number;
  /** The collar of long hair round the neck: 1 is the wolf. */
  ruff?: number;
  /** Long hair behind the legs, under the belly and on the tail: 1 is the wolf. */
  feathers?: number;
  /** Beard and brows of a terrier. */
  beard?: number;
  /** How rough the locks lie: 1 is the wolf, less is a well kept dog. */
  rough?: number;
}

/** Fur over the clay: a ruff, long hair on back and belly, trousers and the brush of the tail. */
export function addCanineFur(hair: Skin, coat: Skin, { spine, scale, drop, build, keys: { chest, poll } }: Animal, frame: HeadFrame, { length, detail, strands, tail, tailLength, ruff: collar = 1, feathers = 1, beard = 0, rough = 1 }: CanineFur, rng: Rng): void {
  if (!strands || detail < 0.5 || length + collar + feathers + beard === 0) return;
  const { cm } = frame;
  const dock = spine.sections[0]!.bottom.x - 0.02 * scale;
  const breast = spine.sections[chest]!.bottom.x;
  // The fur goes by the size of the body, and not by that of the head.
  const unit = cm / build.headSize;
  const base = mix(1.7, 3.6, length) * unit;
  growFur(hair, coat, {
    scale, strands, tint: (tint) => tint,
    length: (at, normal) => {
      const [x, y, z] = frame.of(at);
      const h = at.y / scale - drop;
      if (beard > 0 && x > -1.5) {
        const chin = smooth(-5.6, -7.4, y) * smooth(1, 4, x) + 0.6 * smooth(-3.5, -5.5, y) * smooth(3, 6, x) * smooth(8.6, 7.6, x);
        const brow = Math.exp(-(((x - 0.2) / 1.1) ** 2) - ((y - 1.9) / 0.8) ** 2 - ((Math.abs(z) - 2.4) / 1.2) ** 2);
        return Math.max(Math.min(chin, 1) * 4.5, brow > 0.4 ? brow * 3 : 0) * beard * cm;
      }
      if (x > 0 || h < 0.07) return 0;
      const key = at.x > breast - 0.2 * scale ? spine.keyOf(at) : 0;
      if (key > poll + 0.3) {
        // Short on the skull, and a wide ruff from the cheeks to the throat.
        const cheek = smooth(-2.2, -7, x) * smooth(3.5, -2.5, y) * smooth(2, 5, Math.abs(z) + Math.max(-y - 6, 0));
        return (cheek * collar * mix(3.5, 10, length) + smooth(-0.5, -4.5, x) * mix(0.7, 1.3, length)) * cm;
      }
      if (at.x < dock) return base * mix(0.7, 1.6, feathers);
      const ruff = collar * smooth(chest - 2.5, chest + 0.5, key) * mix(1.7, 1, smooth(-0.3, 0.7, normal.y));
      const mane = smooth(0.55, 0.9, normal.y) * smooth(chest - 6, chest - 1, key) * 0.5;
      const under = smooth(-0.3, -0.85, normal.y) * smooth(0.4, 0.5, h);
      const trousers = at.x < spine.sections[2]!.bottom.x + 0.12 * scale ? smooth(0.2, 0.8, -normal.x) * smooth(0.28, 0.45, h) : 0;
      return base * (1 + ruff + mane + feathers * (0.35 * under + 0.7 * trousers)) * mix(1, 0.32, smooth(0.52, 0.38, h));
    },
    way: (at, normal) => {
      if (at.x < dock) return tail(at);
      if (at.x > breast) {
        const [x, y, z] = frame.of(at);
        // Brows and beard hang to the front.
        if (beard > 0 && x > -1.5) return frame.way(0.55, -1, 0.35 * Math.sign(z));
        // From the middle of the face to the back and to the cheeks.
        if (x > -9) return frame.way(-1, y < 1 ? -0.55 : 0.05, mix(0.55, 1, smooth(-4, -8, x)) * Math.sign(z) * smooth(0, 3, Math.abs(z)));
      }
      const isLeg = at.y / scale - drop < 0.45;
      return vec(isLeg ? -0.25 : -1, isLeg ? -1 : -0.6 + 0.4 * Math.max(normal.y, 0), 0);
    },
    // A long body with a thick neck has more skin, so its locks are further apart.
    gap: mix(3.5, 3.1, length) * Math.max(build.bodyLength / 1.15, 1) * Math.max(build.neckThickness / 1.15, 1) * Math.sqrt(build.bodyLength * Math.max(build.legLength, 0.8) * mix(0.75, 1, tailLength)) * unit / Math.sqrt(Math.min(detail, 1)),
    width: mix(2.7, 3.4, length) * unit,
    lift: mix(0.12, 0.2, length) * mix(0.4, 1, rough),
    mottle: rough,
    wave: mix(0.08, 0.16, length),
    floor: (drop + 0.02) * scale,
    bends: 3,
    size: canineHair(build.height, length),
  }, rng.fork("coat"));
}
