/** Soft hair that breaks the outline of a rabbit: on back and haunches, longer at cheeks, chest and rump, and long all over on a lop. */
import { type Animal, growFur, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { HeadFrame } from "../../../kit/creature.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";

/** How fine the drawing of the hair is for this height, in steps. */
export const fineness = (height: number): number => Math.max(Math.round(height * 24), 2) / 34;

export interface FurLook { length: number; height: number; bodyLength: number; detail: number; tail: (at: V3) => V3; valley: (at: V3, wide: number) => number; isOutside: (at: V3) => boolean }

export function addRabbitFur([hair, coat]: readonly [Skin, Skin], { spine, scale, drop, keys: { chest, poll } }: Animal, frame: HeadFrame, { length, height, bodyLength, detail, tail, valley, isOutside }: FurLook, rng: Rng): void {
  const { cm } = frame;
  const dock = spine.sections[0]!.bottom.x - 0.01 * scale;
  const breast = spine.sections[chest]!.bottom.x;
  // Long hair is longest at the cheeks and on the chest.
  const long = smooth(0.3, 0.5, length);
  const base = mix(0.75, 2.1, length) * cm;
  growFur(hair, coat, {
    scale, strands: true, tint: ([r, g, b]) => [r * 1.12, g * 1.12, b * 1.12],
    length: (at, normal) => {
      const h = at.y / scale - drop;
      if (h < 0.13 || !isOutside(at)) return 0;
      if (at.x < dock) return base * 1.1;
      const [x, y, z] = frame.of(at);
      const key = at.x > breast ? spine.keyOf(at) : 0;
      if (key > poll + 0.3) {
        // The face is only drawn. Hair stands at the back of the cheeks and under the jaw.
        const cheek = smooth(-0.2, -2.2, x) * smooth(1.4, 2.4, Math.hypot(Math.max(-y - 0.5, 0), z));
        return cheek < 0.3 ? 0 : cheek * base * mix(0.9, 1.5, long);
      }
      const ruff = smooth(chest - 1.5, chest + 0.5, key) * smooth(0.6, -0.2, normal.y);
      const leg = smooth(0.4, 0.28, h) * smooth(0.6, 0.75, at.x / scale);
      // In the valley before the haunch the coat is only drawn: the cards get shorter towards it, and none hangs across it.
      const near = valley(at, 0.16);
      if (near > 0.72) return 0;
      return base * (1 + mix(0.45, 0.95, long) * ruff) * (1 - 0.8 * leg) * (1 - near);
    },
    way: (at, normal) => (at.x < dock ? tail(at) : vec(-1, -0.55 + 0.35 * Math.max(normal.y, 0), 0)),
    gap: (mix(1.02, 1.5, length) * Math.sqrt(bodyLength) * cm) / Math.sqrt(Math.min(detail, 1)), width: mix(1.7, 2.1, length) * cm,
    lift: mix(0.09, 0.14, length), wave: mix(0.03, 0.14, length), floor: (drop + 0.02) * scale, bends: 2, size: fineness(height),
  }, rng.fork("fur"));
}
