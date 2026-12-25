import { mix, smooth } from "../../../kit/animal.ts";
import type { BirdSpecies } from "../../../kit/bird.ts";
import type { Tint } from "../../../kit/shape.ts";
import { CROW } from "./species.ts";

type Row = BirdSpecies["head"]["upper"][number];

export interface Form {
  eyeSize: number;
  billDepth: number;
  wingLength: number;
  wingWidth: number;
  wedge: number;
  toes: number;
}
/** The crow on the photo with another eye, bill, wing, tail and foot. */
export function formOf({ eyeSize, billDepth, wingLength, wingWidth, wedge, toes: foot }: Form): BirdSpecies {
  const { head, wing, tail, toes } = CROW;
  // The line of the mouth stays, and the bill grows away from it on both sides.
  // At its root it is as deep as the forehead allows.
  const deep = (i: number) => mix(1, billDepth, Math.min(0.1 + i * 0.45, 1));
  const upper = head.upper.map(([[x, y], edge, half], i): Row => [[x, edge[1] + (y - edge[1]) * deep(i)], edge, half * mix(1, deep(i), 0.7)]);
  const lower = head.lower.map(([edge, [x, y], half], i): Row => [edge, [x, edge[1] + (y - edge[1]) * deep(i)], half * mix(1, deep(i), 0.7)]);
  const [x, y] = wing.hand;
  return {
    ...CROW,
    toes: { length: toes.length * foot, thick: toes.thick * foot, claw: toes.claw * foot },
    wing: { ...wing, tip: [x + (wing.tip[0] - x) * wingLength, y + (wing.tip[1] - y) * wingLength], flight: [wing.flight[0] * wingWidth, wing.flight[1] * wingLength] },
    tail: { ...tail, graded: mix(0.12, 0.55, wedge) },
    head: { ...head, upper, lower, eye: { ...head.eye, size: head.eye.size * eyeSize } },
  };
}

const over = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** The same feather always gets the same number from 0 to 1. */
const chance = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface Fields {
  body: Tint;
  head: Tint;
  nape: Tint;
  bib: Tint;
  belly: Tint;
  face: Tint;
  sheen: Tint;
  shimmer: number;
  /** How far the bare skin goes from the bill to the eye. */
  bare: number;
}
/** Fields of colour. The sheen is a colour of single feathers: strongest on the upper side, and each has a little more or less of it. */
export const paintOf = ({ body, head, nape, bib, belly, face, sheen, shimmer, bare }: Fields) => (key: number, angle: number): Tint => {
  const under = 0.5 + 0.5 * Math.cos(angle);
  const own = chance(Math.round(key * 9), Math.round(angle * 14));
  const at = key + (own - 0.5) * 0.3;
  let tint = over(body, belly, smooth(0.3, 0.5, under) * smooth(7.6, 6.6, at) * smooth(0.8, 1.6, at));
  tint = over(tint, bib, smooth(8.4, 9.2, at) * smooth(0.45, 0.62, under));
  tint = over(tint, nape, smooth(9.2, 10.2, at) * smooth(0.62, 0.5, under));
  tint = over(tint, head, smooth(12.2, 12.9, at + 0.9 * smooth(0.35, 0.05, under)));
  tint = over(tint, sheen, shimmer * mix(0.35, 0.9, own) * smooth(0.75, 0.3, under));
  return bare > 0.03 ? over(tint, face, smooth(16.3 - 1.7 * bare, 16.7 - 1.6 * bare, key + 0.8 * under)) : tint;
};

/** White feathers over the root of the wing, as a magpie has them. */
export const shoulderPatch = (tint: Tint, amount: number) => (a: number, row: number, index: number): Tint | undefined => (amount > 0.03 && a < mix(-1, 0.02, amount) + 0.1 * chance(index, 3) - 0.12 * row ? tint : undefined);
