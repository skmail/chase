/** The colour of every place of a fox: one warm colour, white below, black stockings and ears, and a brush with a pale tip. A dark cape and frosted hair make the silver fox. */
import { type Animal, clamp, type CoatSpot, mix, type Paint, smooth, type V3 } from "../../../kit/animal.ts";
import { against, blend, type HeadFrame } from "../../../kit/creature.ts";
import type { Tint } from "../../../kit/shape.ts";
import { foxMask, foxNose } from "./mask.ts";

export interface CoatLook {
  coat: string;
  shade: string;
  pale: string;
  dark: string;
  tip: string;
  nose: string;
  /** How white mask and throat are, how high the stockings go, how far the dark back comes down, and how much hair has a silver tip: 0 to 1. */
  mask: number;
  stockings: number;
  cape: number;
  frost: number;
  tipLength: number;
  snout: number;
}
/** The skins that the coat fills. */
export const [FUR, NOSE] = [0, 1];
const RIM: Tint = [0.03, 0.024, 0.021];

export function coatOf(look: CoatLook, { scale, drop, build, keys: { chest, poll } }: Animal, frame: HeadFrame, { rims, lips, tail }: { rims: (at: V3) => number; lips: (at: V3) => number; tail: (at: V3) => number }, phase: number): (spot: CoatSpot) => Paint {
  const [own, shade, pale, dark, tip, nose] = [look.coat, look.shade, look.pale, look.dark, look.tip, look.nose].map((hex) => against(hex)) as [Tint, Tint, Tint, Tint, Tint, Tint];
  const wave = (x: number, y: number, z: number) => 0.6 * Math.sin(x * 11 + phase + 1.2 * Math.sin(y * 9 + z * 7 + phase)) + 0.4 * Math.sin(y * 19 + phase * 2 + z * 11 + 1.3 * Math.sin(x * 17 + phase * 3));
  const socks = smooth(0, 0.35, look.stockings);

  return ({ at, part, limb, key, level, normal }) => {
    const [x, y, z] = [at.x / scale / build.bodyLength, at.y / scale - drop, at.z / scale];
    // Locks of hair, so no border is a line.
    const locks = 0.5 * Math.sin(x * 95 + y * 40 + phase) + 0.5 * Math.sin(y * 120 - x * 45 + z * 90);
    const uneven = 0.1 * wave(x, y, z) + 0.05 * locks;
    if (part > 4) {
      const t = tail(at);
      const above = smooth(-0.5, 0.8, normal.y - normal.x * 0.4 + uneven);
      // The brush gets darker towards its end, and then the tip begins at once.
      let tint = blend(own, shade, clamp(mix(0.12, 0.62, above) * smooth(0, 0.35, t) + 0.3 * smooth(0.45, 0.8, t) + look.cape * 0.5));
      tint = blend(tint, pale, look.frost * 0.22 * (1 + uneven * 2));
      const end = 1 - 0.55 * look.tipLength;
      return { tint: blend(tint, tip, look.tipLength > 0.01 ? smooth(end - 0.02, end + 0.02, t + uneven * 0.35) : 0), skin: FUR };
    }
    const onHead = part === 0 ? smooth(poll - 0.8, poll + 0.8, key) : 0;
    const spine = limb < 0 ? key : limb < 2 ? chest - 1.5 : 1.5;
    const up = limb < 0 ? level : clamp((y - 0.76) / 0.22, -1, 1);
    const trunk = limb < 0 ? 1 : smooth(0.46, 0.66, y + uneven * 0.4);
    // The back is a little darker than the sides, with a soft border that hangs lower over the shoulders.
    const low = mix(1.15, -0.9, look.cape);
    const back = Math.max(0.42 * smooth(0.1, 0.95, up + uneven), smooth(low - 0.35, low + 0.45, up + uneven * 1.4) * smooth(0, 0.2, look.cape)) * trunk * (1 - 0.7 * onHead * (1 - look.cape));
    // The sides, the neck and the cheeks are paler than the shoulders and the thighs.
    const flank = mix(clamp((y - 0.76) / 0.22, -1, 1), level, limb < 0 ? smooth(chest, chest + 2, key) : 0);
    const side = 0.2 * smooth(0.55, -0.5, flank + uneven * 1.5) * (limb < 0 ? 1 : smooth(-0.1, 0.6, normal.z * Math.sign(z))) * trunk * (1 - look.cape) * mix(0.35, 1, smooth(0.8, 0, onHead));
    let tint = blend(blend(own, pale, side), shade, back);
    // Silver tips lie on the back and the thighs, and leave the shoulders and the head dark.
    tint = blend(tint, pale, look.frost * 0.36 * trunk * (1 - onHead) * smooth(-0.6, 0.5, up) * smooth(chest + 2, chest - 4, spine) * (1 + 2.5 * uneven));
    // White on the throat and the breast, and a paler belly.
    const front = smooth(chest - 0.6, chest + 0.8, spine) * smooth(-0.32, -0.62, up + uneven * 0.7);
    const belly = 0.8 * smooth(-0.62, -0.95, up + uneven) * smooth(chest + 0.8, chest - 0.6, spine);
    const inner = limb < 0 ? 0 : 0.1 * smooth(0.3, 0.9, -normal.z * Math.sign(z)) * smooth(0.3, 0.45, y);
    const light = Math.max(front * (1 - onHead), belly) * (limb < 0 ? 1 : 0) + inner;
    const [hx, hy, hz] = frame.of(at);
    if (onHead === 0) {
      tint = blend(tint, pale, clamp(light) * look.mask);
      if (limb >= 0) {
        // Stockings: in front up to the elbow, behind up to the hock, and higher on the front of the leg.
        const high = (limb < 2 ? 0.44 : 0.3) * mix(0.35, 1.15, look.stockings) + 0.07 * normal.x * (limb < 2 ? 1 : 1.6);
        tint = blend(tint, dark, socks * smooth(high + 0.07, high - 0.06, y + uneven * 0.5));
      }
    } else {
      const sx = hx > 0 ? hx / look.snout : hx;
      const face = foxMask(sx, hy, hz, uneven * 0.4);
      tint = blend(tint, shade, 0.3 * face.warm * onHead);
      tint = blend(tint, pale, mix(light, face.white, onHead) * look.mask);
      tint = blend(tint, dark, 0.8 * face.tear * onHead * mix(0.35, 1, look.mask));
    }
    const lit = 1 + 0.02 * locks;
    tint = [tint[0] * lit, tint[1] * lit, tint[2] * lit];
    if (onHead === 0) return { tint, skin: FUR };
    const { pad, hole } = foxNose(hx > 0 ? hx / look.snout : hx, hy, hz, look.snout);
    // The colour goes over softly, so the border between the two surfaces does not show.
    if (pad > 0) return { tint: blend(blend(tint, nose, smooth(0.1, 0.7, pad)), RIM, hole), skin: pad > 0.4 ? NOSE : FUR };
    return { tint: blend(blend(tint, RIM, rims(at)), RIM, 0.85 * lips(at)), skin: FUR };
  };
}
