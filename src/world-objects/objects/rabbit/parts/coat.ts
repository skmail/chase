/** The colours of a rabbit: banded hair, a pale belly, ring around the eye and tail, white marks, and a bare rim at nose and lids. */
import { type Animal, mix, type Paint, type CoatSpot, smooth, type V3 } from "../../../kit/animal.ts";
import { against, blend, bump, type HeadFrame } from "../../../kit/creature.ts";
import type { Tint } from "../../../kit/shape.ts";

export interface CoatLook { coat: string; back: string; belly: string; pale: number; white: number; nose: string }
const DARK: Tint = [0.16, 0.12, 0.11];

const wave = (x: number, y: number, z: number) => Math.sin(x * 1.7 + y * 2.3) * Math.cos(z * 2.1 - x) * 0.5 + Math.sin(y * 3.9 - z * 3.1 + x * 0.7) * 0.25;

/** White of the marked breeds: a blaze, the muzzle, a collar behind the shoulders, and the feet. */
function whiteAt([x, y, z]: readonly [number, number, number], onHead: number, along: number, share: number): number {
  const wide = Math.abs(z);
  const blaze = mix(0.2, 0.75, share) * mix(1, 2.4, smooth(1.4, 3.4, x)) * smooth(-3.4, -1.5, x) - wide + (y < -1.6 ? 0.9 : 0) + 0.12 * wave(x, y, z);
  const saddle = along + 0.05 * wave(x * 0.5, y * 0.5, z * 0.5) - mix(0.75, 0.42, share);
  return mix(smooth(-0.03, 0.03, saddle), smooth(-0.1, 0.1, blaze), onHead);
}

export function coatOf(look: CoatLook, { scale, drop, keys: { poll, withers } }: Animal, frame: HeadFrame, near: { valley: (at: V3) => number; rims: (at: V3) => number; lips: (at: V3) => number; tail: number }): (spot: CoatSpot) => Paint {
  const [coat, back, belly, nose, white] = [against(look.coat), against(look.back), against(look.belly), against(look.nose), against("#e6e0d6")];
  return ({ at, normal, part, key, level }) => {
    const [x, y, z] = frame.of(at);
    const h = at.y / scale - drop;
    const onHead = part === 0 ? smooth(poll - 0.6, poll + 0.4, key) : 0;
    if (part === near.tail) return { tint: blend(coat, blend(white, back, smooth(0.2, 0.8, level) * 0.5), look.pale), skin: 0 };
    let tint = blend(coat, back, smooth(-0.3, 0.9, normal.y) * smooth(0.3, 0.75, h) * (1 - 0.6 * onHead) + 0.12 * wave(x, y, z));
    const under = mix(smooth(0.16, 0.05, h) * 0.5, smooth(-0.6, -0.95, normal.y) * (1 - onHead) * smooth(withers + 1.5, withers - 1, key), part === 0 ? 1 : smooth(0.12, 0.2, h));
    // The nape behind the ears is rusty, as on every wild one.
    const nape = part === 0 ? smooth(withers - 0.5, withers + 2.5, key) * smooth(poll + 1.2, poll - 0.4, key) * smooth(0.05, 0.75, normal.y) : 0;
    tint = blend(tint, [tint[0] * 1.25, tint[1] * 0.92, tint[2] * 0.6], 0.6 * look.pale * nape);
    const ring = onHead * smooth(1.75, 1.1, Math.hypot(x - 0.2, y * 1.45)) * smooth(1, 1.6, Math.abs(z));
    const jaw = onHead * smooth(-2.1, -3.2, y);
    tint = blend(tint, belly, look.pale * Math.max(under, ring * 0.85, jaw * 0.9, onHead * 0.45 * bump(x - 3.7, 0.8) * smooth(-0.9, -1.5, y)));
    if (look.white > 0) {
      const marked = part === 0 ? whiteAt([x, y, z], onHead, smooth(3, withers + 2, key), look.white) : part <= 2 ? 1 : smooth(0.12, 0.08, h);
      tint = blend(tint, white, marked);
    }
    // The soft shadow under the fur of the haunch.
    const dark = 1 - 0.3 * near.valley(at);
    if (onHead === 0) return { tint: [tint[0] * dark, tint[1] * dark, tint[2] * dark], skin: 0 };
    // The bare Y: a small pad over both slits, and the furrow under it.
    const pad = x > 3 ? smooth(0.55, 0.34, Math.hypot(z, (y + 1.1) * 1.7)) : 0;
    tint = blend(tint, nose, pad);
    return { tint: blend(blend(tint, DARK, 0.9 * near.rims(at)), blend(nose, DARK, 0.6), 0.75 * near.lips(at)), skin: 0 };
  };
}
