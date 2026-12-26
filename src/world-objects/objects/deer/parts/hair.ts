/** The mane of a stag, and the short tail. */
import { type Animal, clamp, growFur, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

interface HairStyle {
  detail: number;
  exaggeration: number;
  strands: boolean;
  rng: Rng;
  /** The size of the drawing: a small animal has finer hair. */
  size: number;
}
/** Long hair hangs from the neck, longest at the throat. In winter it is longer. */
export function addMane(hair: Skin, coat: Skin, animal: Animal, { mane: wanted, winter, tint }: { mane: number; winter: number; tint: (skin: Tint) => Tint }, { detail, exaggeration, strands, rng, size }: HairStyle): void {
  // An animal as small as a fawn has none.
  const mane = wanted * smooth(0.42, 0.62, animal.scale);
  if (mane < 0.05 || detail < 0.3) return;
  const { spine, scale, drop, headKey, keys: { chest, poll, withers } } = animal;
  const brow = headKey(0.2);
  growFur(hair, coat, {
    scale, tint, strands, size,
    length: (at, normal) => {
      if (at.y / scale - drop < 0.5) return 0;
      const key = spine.keyOf(at);
      const low = smooth(0.35, -0.7, normal.y);
      const onNeck = smooth(withers + 0.2, chest + 1.6, key + low * 1.5) * smooth(brow - 0.4, poll - 0.6, key);
      const long = mane * onNeck * mix(0.145, 0.185, low) * (1 + 0.2 * winter);
      return long * scale < 0.024 ? 0 : long * scale;
    },
    way: (at, normal) => {
      const onNeck = smooth(withers, chest + 1, spine.keyOf(at));
      return vec(mix(-1, -0.75, onNeck), mix(-0.45, -1, onNeck), clamp(normal.z * 3, -1, 1) * 0.2 * Math.max(normal.y, 0)).normalize();
    },
    gap: Math.max(0.025 * scale, 0.018 * size) * (1 + 0.22 * winter) * (strands ? 1 / Math.sqrt(Math.min(detail, 1)) : 2.2), width: Math.max(0.056 * scale, 0.042 * size) * (strands ? 1 : 1.7) * (1 + exaggeration * 0.3), lift: strands ? 0.012 : 0.16, wave: 0.5, floor: (drop + 0.05) * scale, bends: strands ? 4 : 2,
  }, rng);
}

/** Dense hair that stands off a little where one sees the edge of the coat: between the ears. */
export function addFuzz(hair: Skin, coat: Skin, animal: Animal, { detail, strands, rng, size }: HairStyle): void {
  if (!strands || detail < 0.8) return;
  const { spine, scale, drop, headKey, keys: { withers } } = animal;
  const [front, end] = [headKey(0.02), headKey(0.27)];
  const start = spine.at(withers + 0.5, 0).x;
  growFur(hair, coat, {
    scale, tint: (skin) => skin, strands, size,
    length: (at, normal) => {
      if (at.x < start || at.y / scale - drop < 0.5) return 0;
      const key = spine.keyOf(at);
      const crown = smooth(front - 0.8, front, key) * smooth(end + 0.7, end - 0.5, key) * smooth(0.3, 0.7, normal.y);
      return crown < 0.3 ? 0 : (0.6 + 0.4 * crown) * Math.max(0.034 * scale, 0.038 * size);
    },
    way: (_, normal) => vec(-0.8, 0.25, normal.z * 0.5).normalize(),
    gap: Math.max(0.019 * scale, 0.016 * size), width: Math.max(0.026 * scale, 0.028 * size), lift: 0.16, wave: 0.35, floor: (drop + 0.05) * scale, bends: 3,
  }, rng);
}

/** The line of a short tail: it lies on the rump. */
export function tailOf({ species, spine, scale }: Animal, length: number): (t: number) => V3 {
  const dock = spine.at(species.tail.dock, Math.PI, -0.014 * scale);
  return (t) => vec(dock.x - 0.05 * (1 - Math.exp(-5 * t)) * scale, dock.y - (length * t ** 1.15 - 0.012 * Math.sin(Math.min(t * 6, Math.PI))) * scale, 0);
}

/** A short tail: broad at its root, and pale underneath. */
export function addTail(coat: Skin, { scale }: Animal, middle: (t: number) => V3, tint: Tint, under: Tint, detail: number): void {
  const steps = Math.max(Math.round(12 * detail), 4);
  coat.tube(Array.from({ length: steps + 1 }, (_, i) => middle(i / steps)), (t) => scale * (0.021 + 0.012 * Math.sin(Math.PI * clamp(t * 0.9 + 0.1))) * Math.sqrt(Math.max(1 - smooth(0.6, 1.02, t), 0.01)), { sides: Math.max(Math.round(14 * detail), 6), up: vec(1, 0, 0), tint: (_, t) => [mix(tint[0], under[0], t * 0.4), mix(tint[1], under[1], t * 0.4), mix(tint[2], under[2], t * 0.4)] });
}
