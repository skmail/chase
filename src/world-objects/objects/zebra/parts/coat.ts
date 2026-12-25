/** The colour of every place: white, black stripes, a dark muzzle, and the faint brown stripes that some zebras have between the black ones. */
import { Color } from "../../../maths/index.ts";
import { type Dye, lit, mix, type Place, smooth, type V3 } from "../../../kit/animal.ts";
import type { Tint } from "../../../kit/shape.ts";
import type { Stripe } from "./stripes.ts";

export const LIGHT = "#e4e4e4";
export interface CoatLook {
  coat: string;
  dark: string;
  nose: string;
  shadow: number;
  mud: number;
}
export const against = (hex: string): Tint => {
  const [{ r, g, b }, { r: light }] = [new Color(hex), new Color(LIGHT)];
  return [r / light, g / light, b / light];
};
export const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Around an eye the coat is white, and the stripes end there. */
export interface EyeSpot {
  middle: V3;
  along: V3;
  up: V3;
  long: number;
  high: number;
}

export function coatDye(look: CoatLook, stripe: (place: Place) => Stripe, scale: number, eyes: readonly EyeSpot[]): (place: Place) => Dye {
  const [white, black, nose] = [against(look.coat), against(look.dark), against(look.nose)];
  const mud: Tint = [0.4, 0.29, 0.19];
  const brown = blend(blend(white, black, 0.45), [0.42, 0.27, 0.16], 0.5);
  return (place) => {
    const { mask, gap, face, x, y } = stripe(place);
    const { level, limb } = place;
    // Warmer on the haunch and under the belly.
    let own = blend(white, [white[0] * 0.93, white[1] * 0.86, white[2] * 0.76], limb < 0 && face < 0 ? 0.5 * smooth(0.1, -0.35, x) + 0.4 * smooth(-0.5, -0.95, level) : 0.15);
    const between = smooth(0.62, 0.95, gap) * (face >= 0 ? 0 : limb < 0 ? smooth(0.42, -0.1, x) * smooth(-0.8, -0.4, level) : smooth(0.4, 0.55, y) * smooth(0.1, -0.1, x));
    own = blend(own, brown, look.shadow * between * 0.85);
    let mark = black;
    let on = mask;
    if (face > 0) {
      for (const { middle, along, up, long, high } of eyes) {
        const rel = place.at.clone().sub(middle);
        if (rel.lengthSq() > long * long * 9) continue;
        const [u, v] = [rel.dot(along) / (long * 1.38), rel.dot(up) / (high * 1.7)];
        on = Math.min(on, (Math.hypot(u, v) - 1) * high * 1.2);
      }
      // The dark muzzle reaches further up on the bridge than on the cheek, and round the corner of the mouth to the chin. The stripes turn brown before it.
      const wave = 0.012 * Math.sin(level * 9) + 0.006 * Math.sin(level * 23);
      const edge = 0.845 - 0.2 * smooth(0.45, 0.95, level) - 0.12 * smooth(0.2, -0.45, level) + wave;
      const inside = face - edge;
      const skin = smooth(-0.03, 0.03, inside);
      const brown = blend(nose, [0.3, 0.2, 0.15], 0.5);
      const lips = smooth(0.9, 0.975, face) * smooth(0.7, -0.1, level);
      const bare = blend(blend(brown, lit(nose, 0.8), smooth(0.01, 0.1, inside)), lit(blend(nose, white, 0.2), 1.15), 0.55 * lips);
      own = blend(own, bare, skin);
      mark = blend(blend(black, brown, smooth(-0.17, -0.02, inside)), bare, skin);
      // Each stripe runs to a point before the muzzle.
      on -= 0.006 * scale * smooth(-0.05, 0.02, inside);
    }
    const dirt = look.mud * (limb >= 0 ? 1 - smooth(0.03, 0.3, y) : smooth(-0.6, -1, level) * 0.5) * 0.7;
    return { own: blend(own, mud, dirt), mark: blend(mark, mud, dirt * 0.55), mask: on };
  };
}
export const tintAt = ({ own, mark, mask }: Dye): Tint => (mask > 0 ? mark : own);
