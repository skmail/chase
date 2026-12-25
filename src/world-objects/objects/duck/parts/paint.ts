import { mix, smooth } from "../../../kit/animal.ts";
import type { Tint } from "../../../kit/shape.ts";
import { DUCK } from "./species.ts";

export interface Fields {
  head: Tint;
  breast: Tint;
  back: Tint;
  rump: Tint;
  /** A duckling: a dark cap, a line through the eye and pale spots on the back. */
  down: boolean;
}
const over = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Where the colour of the head ends, in sections. */
const NECK = 10.98;
/** The white ring of a drake: thin, and open at the back of the neck. */
export const ringAt = (key: number, angle: number): number => Math.min(0.2 - Math.abs(key - NECK), (Math.PI - Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)))) * 0.8 - 0.25);
const BODY: Tint = [1, 1, 1];

/** The fields of colour on the photo: where a place was there says its colour, however the bird stands now. */
export function paintOf({ head, breast, back, rump, down }: Fields): (key: number, angle: number) => Tint {
  const { rows } = DUCK;
  return (key, angle) => {
    const i = Math.min(Math.max(Math.floor(key), 0), rows.length - 2);
    const t = Math.min(Math.max(key - i, 0), 1);
    // 0 is the back, 1 the belly.
    const under = 0.5 + 0.5 * Math.cos(angle);
    const at = (n: 0 | 1) => mix(mix(rows[i]![0][n], rows[i + 1]![0][n], t), mix(rows[i]![1][n], rows[i + 1]![1][n], t), under);
    const [x, side] = [at(0), Math.sin(angle)];
    // Feathers of two fields stand between each other.
    const ragged = 0.007 * Math.sin(angle * 7 + key) + 0.004 * Math.sin(angle * 15 + key * 3);
    const top = smooth(0.38, 0.12, under + ragged * 1.5);
    if (down) {
      const body = over(BODY, back, smooth(0.42, 0.24, under + ragged) * smooth(12, 10.5, key) * (1 - 0.85 * smooth(0.55, 0.9, Math.sin(key * 2.1 + 0.6) * Math.abs(side) * 1.5)));
      const line = smooth(0.07, 0.03, Math.abs(under - 0.4)) * smooth(13.4, 14.4, key);
      return over(over(body, back, smooth(0.2, 0.1, under + ragged) * smooth(11, 12, key)), back, line * 0.9);
    }
    let own = over(BODY, back, top * smooth(10.4, 9.4, key));
    own = over(own, rump, smooth(-0.41, -0.5, x + ragged));
    own = over(own, breast, smooth(0.36, 0.41, x + ragged * 1.6) * smooth(0.1, 0.2, under + ragged + smooth(8.8, 10.2, key)));
    return over(own, head, smooth(NECK - 0.12, NECK + 0.12, key + ragged));
  };
}
