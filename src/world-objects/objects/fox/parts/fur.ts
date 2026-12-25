/** The hair of a fox in three lengths: a short dense coat on the body, a soft ruff with breast, belly and trousers, and the long hair of the brush. */
import { type Animal, growFur, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import { canineHair, type HeadFrame } from "../../../kit/creature.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";

export interface FurLook {
  length: number;
  ruff: number;
  brush: number;
  tailLength: number;
  detail: number;
  strands: boolean;
  /** The way of the tail at a place. */
  tail: (at: V3) => V3;
  /** How far along the tail a place is, or -1 beside it. A hock lies behind the root of the tail too. */
  along: (at: V3) => number;
}

export function addFoxFur(hair: Skin, coat: Skin, { spine, scale, drop, build, keys: { chest, poll } }: Animal, frame: HeadFrame, { length, ruff, brush, tailLength, detail, strands, tail, along }: FurLook, rng: Rng): void {
  if (!strands || detail < 0.5) return;
  const unit = frame.cm / build.headSize;
  // A larger surface has its hair a little further apart, and not more of it.
  const apart = Math.sqrt(build.bodyLength * Math.max(build.legLength, 0.8)) * unit / Math.sqrt(Math.min(detail, 1));
  const breast = spine.sections[chest]!.bottom.x;
  const keyOf = (at: V3) => (at.x > breast - 0.2 * scale ? spine.keyOf(at) : 0);
  const height = (at: V3) => at.y / scale - drop;
  const way = (at: V3, normal: V3): V3 => {
    if (along(at) >= 0) return tail(at);
    if (at.x > breast) {
      const [x, y, z] = frame.of(at);
      // From the middle of the face to the back, over the cheeks down and out.
      if (x > -6 && y < 5.5) return frame.way(-1, y < 1 ? -0.5 : 0.05, mix(0.3, 0.75, smooth(-2, -5, x)) * Math.sign(z) * smooth(0, 2, Math.abs(z)));
    }
    return vec(-1, -0.6 + 0.4 * Math.max(normal.y, 0), 0);
  };
  const shared = { scale, strands, tint: (tint: readonly [number, number, number]) => tint, way, floor: (drop + 0.015) * scale, bends: 3, size: canineHair(build.height, length) };

  const short = mix(1.3, 3, length) * unit;
  growFur(hair, coat, {
    ...shared,
    length: (at) => {
      const h = height(at);
      if (along(at) >= 0 || h < 0.4) return 0;
      const key = keyOf(at);
      if (key > poll - 0.2) {
        // Very short on the crown and the temples. The face itself is only drawn.
        const [x, y] = frame.of(at);
        return x > -2 ? 0 : mix(0.7, 1.2, length) * smooth(-2, -3.6, x) * smooth(-2.5, 0, y) * frame.cm;
      }
      return short * smooth(0.4, 0.55, h) * mix(1, 0.6, smooth(poll - 2.5, poll - 0.2, key));
    },
    gap: mix(1, 1.5, length) * apart, width: mix(1.9, 2.3, length) * unit,
    lift: mix(0.03, 0.12, length), mottle: 0.25, wave: 0.05,
  }, rng.fork("body"));

  const long = mix(2.4, 5.2, ruff) * unit;
  growFur(hair, coat, {
    ...shared,
    length: (at, normal) => {
      const h = height(at);
      if (along(at) >= 0 || h < 0.3) return 0;
      const key = keyOf(at);
      const [x, y, z] = frame.of(at);
      if (key > poll - 0.5) return x > -1.5 ? 0 : long * smooth(-2.4, -5.5, x) * smooth(1.5, -1.5, y) * smooth(1.5, 3, Math.abs(z) + Math.max(-y - 4, 0));
      const collar = smooth(chest + 0.5, chest + 2.5, key) * mix(1, 0.55, smooth(-0.2, 0.7, normal.y));
      const under = smooth(-0.1, -0.7, normal.y) * smooth(0.45, 0.52, h) * 0.6;
      const front = smooth(chest - 0.5, chest + 1, key) * smooth(0.1, 0.7, normal.x);
      const trousers = at.x < spine.sections[3]!.bottom.x ? 0.75 * smooth(0.1, 0.7, -normal.x) * smooth(0.42, 0.52, h) : 0;
      const hangs = Math.max(collar, under, front, trousers);
      return hangs < 0.2 ? 0 : long * hangs;
    },
    gap: mix(1.05, 1.5, ruff) * apart, width: 1.7 * unit,
    lift: mix(0.1, 0.18, ruff), mottle: 0.25, wave: 0.08,
  }, rng.fork("ruff"));

  growFur(hair, coat, {
    ...shared,
    length: (at) => {
      const t = along(at);
      // Shorter at the tip, or it would hang down from there.
      return t < 0 ? 0 : mix(2.6, 4.3, brush) * mix(1, 0.3, smooth(0.6, 1, t)) * unit;
    },
    gap: mix(0.95, 1.25, brush) * Math.sqrt(Math.max(tailLength, 0.6)) * unit / Math.sqrt(Math.min(detail, 1)), width: 2.3 * unit,
    lift: mix(0.05, 0.09, brush), mottle: 0, wave: 0.05,
  }, rng.fork("brush"));
}
