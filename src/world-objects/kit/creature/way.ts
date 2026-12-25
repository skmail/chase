/** Which way the hair lies on the skin. */
import type { Spot } from "../animal/clay.ts";
import type { Animal } from "../animal/species.ts";
import { mix, smooth, type V3 } from "../animal/skin.ts";
import type { HeadFrame } from "./frame.ts";

/** The hair lies from the nose to the tail, down the legs and to the end of the tail. In the drawing it points down. `unit` is how many times longer a head is than that of a cat, in centimetres. A `flat` head has a broad upper side that is laid down from above. */
export function hairWay({ scale, keys: { poll } }: Animal, frame: HeadFrame, tailAt: (at: V3) => number, tailLength: number, unit = 1, flat = false) {
  const [BODY, FACE, SIDE, LEG, TAIL, TOP] = [0, 1, 2, 3, 4, 5];
  return {
    chart: ({ part, key, normal }: Spot) => (part > 4 ? TAIL : part > 0 ? LEG : key < poll + 0.7 ? BODY : normal.dot(frame.ahead) > 0.62 ? FACE : flat && Math.abs(normal.dot(frame.over)) > 0.6 ? TOP : SIDE),
    hair: ({ at, around, along }: Spot, chart: number): readonly [number, number] => {
      const s = scale;
      if (chart === BODY) return [around * 0.16 * s, at.x * 0.9 + at.y * 0.65];
      if (chart === LEG) return [around * mix(0.13, 0.05, smooth(0, 0.9, along)) * s, at.y + 0.3 * at.x];
      if (chart === TAIL) return [around * 0.05 * s, -tailAt(at) * tailLength * s];
      const [x, y, z] = frame.of(at).map((value) => value / unit) as [number, number, number];
      const by = 1.7 * frame.cm * unit;
      if (chart === TOP) return [z * by, x * by];
      if (flat && chart === SIDE) return [y * by, x * by];
      return chart === FACE ? [z * by, (-y * 0.9 + 0.2 * x) * by] : [(y * 0.9 - Math.sign(y) * Math.max(Math.abs(y) - 1.5, 0) * 0.3 + Math.abs(z) * 0.4) * by, (x * 0.95 + y * 0.25) * by];
    },
  };
}
