import { mix, smooth } from "../../../kit/animal.ts";
import type { BirdSpecies } from "../../../kit/bird.ts";
import type { Tint } from "../../../kit/shape.ts";
import { EAGLE } from "./species.ts";

export interface Form {
  eyeSize: number;
  billLength: number;
  billDepth: number;
  brow: number;
  wingLength: number;
  wingWidth: number;
  /** 0 is a pointed wing, 1 has fingers. */
  fingers: number;
  toes: number;
  legThickness: number;
}
/** The eagle on the photo with another bill, wing and foot. */
export function formOf({ eyeSize, billLength, billDepth, brow, wingLength, wingWidth, fingers, toes, legThickness }: Form): BirdSpecies {
  const { head, wing, toes: foot } = EAGLE;
  const [ridge] = head.upper[0]!;
  const deep = (rows: typeof head.upper) => rows.map(([top, bottom, half], i) => {
    const by = 1 + (billDepth - 1) * smooth(0, 2, i);
    const y = (value: number) => ridge[1] - 0.05 + (value - ridge[1] + 0.05) * by;
    return [[top[0], y(top[1])], [bottom[0], y(bottom[1])], half * mix(1, by, 0.6)] as const;
  });
  // A short bill has a short mouth, and its corner lies before the eye.
  const gape = head.gape!.map(([x, y]) => [mix(head.gape![0]![0], x, mix(0.68, 1, smooth(0.55, 0.85, billLength))), y] as const);
  const [ex, ey] = wing.hand;
  const tip = [ex + (wing.tip[0] - ex) * wingLength, Math.max(ey + (wing.tip[1] - ey) * wingLength, 0.11)] as const;
  return {
    ...EAGLE,
    // Large feet stand further apart, so the inner toes do not meet.
    legs: { ...EAGLE.legs, aside: EAGLE.legs.aside + 0.16 * Math.max(toes * mix(1, legThickness, 0.4) - 0.9, 0) },
    toes: { ...foot, length: foot.length * toes, thick: foot.thick * toes, claw: foot.claw * toes },
    wing: { ...wing, tip, flight: [wing.flight[0] * wingWidth, wing.flight[1] * wingLength], flies: { ...wing.flies!, fingers } },
    head: { ...head, brow, eye: { ...head.eye, size: head.eye.size * eyeSize }, gape, upper: deep(head.upper), lower: deep(head.lower) },
  };
}

const over = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export interface Fields {
  head: Tint;
  throat: Tint;
  nape: Tint;
  breast: Tint;
  belly: Tint;
  rump: Tint;
}
/** Fields of colour with ragged borders, where the feathers of two of them stand between each other. */
export const paintOf = ({ head, throat, nape, breast, belly, rump }: Fields) => (key: number, angle: number): Tint => {
  const under = 0.5 + 0.5 * Math.cos(angle);
  const ragged = 0.16 * Math.sin(angle * 9 + key) + 0.1 * Math.sin(angle * 17 + key * 3);
  let own = over([1, 1, 1], breast, smooth(0.52, 0.68, under + ragged * 0.2) * smooth(5, 6.4, key));
  own = over(own, belly, smooth(0.45, 0.65, under + ragged * 0.2) * smooth(6.4, 5, key));
  own = over(own, rump, smooth(1.3, 0.5, key + ragged));
  own = over(own, nape, smooth(10, 11, key + ragged) * smooth(0.75, 0.5, under));
  // Throat and cheeks, and the dark stripe down from the eye that a falcon has between them.
  const stripe = Math.exp(-(((key - 15.1) / 0.5) ** 2)) * smooth(0.9, 0.7, under);
  const cheek = smooth(0.42, 0.52, under + ragged * 0.15) * smooth(10.6, 11.4, key) * (1 - stripe);
  return over(over(own, head, smooth(10.7, 11.3, key + ragged + 0.3 * (1 - under)) * (1 - 0.999 * smooth(0.7, 0.3, under) * smooth(15.6, 13.2, key) * Number(nape !== head))), throat, cheek);
};
