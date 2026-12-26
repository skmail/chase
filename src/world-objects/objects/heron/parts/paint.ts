import { mix, smooth } from "../../../kit/animal.ts";
import type { Tint } from "../../../kit/shape.ts";

/** Fields of colour, each against the ground that all feathers are dyed from. */
export interface Fields {
  body: Tint;
  breast: Tint;
  belly: Tint;
  /** The back of the neck, and its front from the throat down. */
  neck: Tint;
  foreneck: Tint;
  crown: Tint;
  cheek: Tint;
  /** Dashes down the front of the neck, and the stripe over the eye. */
  streak: Tint;
  /** The bare skin: 0 between the bill and the eye, 1 on the head and down the neck. */
  face: Tint;
  bare: number;
  streaks: number;
  eyeStripe: number;
  /** How far down the colour of the neck goes: 0 ends under the head, 1 on the breast. */
  collar: number;
  /** How sharp it ends there. */
  edge: number;
}
const over = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const chance = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const WHITE: Tint = [1, 1, 1];

/** The colour of the coat at a section and an angle, which is 0 at the belly line. */
export const paintOf = ({ body, breast, belly, neck, foreneck, crown, cheek, face, bare, streak, streaks, eyeStripe, collar, edge }: Fields) => (key: number, angle: number): Tint => {
  const under = 0.5 + 0.5 * Math.cos(angle);
  const side = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  // Feathers of two fields stand between each other.
  const ragged = 0.05 * Math.sin(angle * 7 + key * 2) + 0.035 * Math.sin(angle * 15 + key * 5);
  let own = over(WHITE, body, 1);
  own = over(own, belly, smooth(0.42, 0.62, under + ragged) * smooth(6.4, 5, key + ragged * 3));
  own = over(own, breast, smooth(0.34, 0.6, under + ragged + 0.3 * smooth(7, 8.4, key)) * smooth(4.8, 6.2, key + ragged * 3));
  const end = mix(12.7, 7.7, collar) + (0.5 - under) * mix(0.6, 1.6, collar);
  const soft = mix(1.3, 0.16, edge);
  const onNeck = smooth(end - soft, end + soft, key + ragged * 4);
  own = over(own, over(neck, foreneck, smooth(0.5, 0.68, under + ragged * 0.6)), onNeck);
  // Dashes in two rows, longer to the breast.
  if (streaks > 0.02) {
    const row = Math.floor(key * 2.6);
    const at = key * 2.6 - row;
    const across = side - 0.3 - 0.1 * chance(row, 5);
    const dash = smooth(0.2, 0.08, Math.abs(across)) * smooth(0.02, 0.2, at) * smooth(0.86, 0.62, at) * smooth(7.4, 8, key) * smooth(13.4, 12.8, key);
    own = over(own, streak, dash * streaks);
  }
  // The head: a pale cheek, a dark cap, and a stripe from the eye to the nape.
  const onHead = smooth(12.7, 13.6, key + ragged * 2 + 0.5 * (under - 0.5));
  own = over(own, cheek, onHead * smooth(0.98, 0.8, under));
  own = over(own, crown, onHead * smooth(0.2, 0.12, under + ragged * 0.35));
  const stripe = Math.exp(-(((under - 0.24 - 0.02 * (key - 15)) / 0.085) ** 2)) * smooth(13, 13.8, key) * smooth(16.3, 15.9, key);
  own = over(own, streak, Math.min(stripe * 1.25, 1) * eyeStripe);
  // Bare skin has a ragged edge where the down begins.
  const from = mix(15.95, 9.3, bare);
  const skin = smooth(from, from + mix(0.4, 0.9, bare), key - 1.2 * Math.abs(under - 0.5) * (1 - bare) + ragged * 8 * bare);
  return over(own, face, skin * smooth(mix(0.3, -0.35, bare), mix(0.38, -0.1, bare), under));
};

/** The coverts over the wing: the long ones may have the colour of the flight feathers, and at the bend there is a patch. `a` is below 0 on the upper arm, and `row` 1 at the front edge. Beside the back they have its colour, with a ragged edge. */
export const coverts = ({ wrist, long, small, back, patch, shoulders }: { wrist: Tint; long: Tint; small: Tint; back: Tint; patch: number; shoulders: number }) => (a: number, row: number, index: number): Tint => {
  const isPatch = patch > 0.03 && row > 1.02 - 0.5 * patch && a > 0.52 - 0.5 * patch + 0.16 * chance(index, 3) && a < 0.66 + 0.1 * chance(index, 8);
  if (a < mix(-0.78, 0.2, shoulders) + 0.2 * chance(index, 11) - 0.12) return back;
  // The hand is covered in the colour of its long feathers.
  return isPatch ? wrist : row < 0.1 || a > 0.74 || (a > 0.61 && row < 0.62) ? long : small;
};
