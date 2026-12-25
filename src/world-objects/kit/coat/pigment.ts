/**
 * The colour of hair from its two pigments. Black and brown come from one, yellow and red from the other, and hair without any
 * is white. Every coat that is mixed like this could be a real one: there is no blue, no green and no pink.
 */
import { Color } from "../../maths/index.ts";
import type { Tint } from "../shape.ts";
import { LIGHT } from "../creature/paint.ts";
import { mix } from "../animal/numbers.ts";

/** How much of each pigment is in the hair, both 0 to 1. */
export interface Pigment {
  black: number;
  red: number;
}
/** What a hair without pigment gives back, and how much each pigment takes of red, green and blue light. */
const WHITE = [0.8, 0.745, 0.65] as const;
const BLACK = [3.7, 4, 4.3] as const;
const RED = [0.4, 1.2, 2.2] as const;
const surface = new Color(LIGHT);
const own = [surface.r, surface.g, surface.b] as const;

export const mixed = (a: Pigment, b: Pigment, t: number): Pigment => ({ black: mix(a.black, b.black, t), red: mix(a.red, b.red, t) });
export const tintOf = ({ black, red }: Pigment): Tint => [0, 1, 2].map((i) => (WHITE[i]! * Math.exp(-black * BLACK[i]! - red * RED[i]!)) / own[i]!) as unknown as Tint;
