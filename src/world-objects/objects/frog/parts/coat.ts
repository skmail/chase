/** The colours of a frog at every place of its skin. All drawings lie over each other, so they mix freely. */
import { clamp, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import { against, blend } from "../../../kit/creature.ts";
import type { Tint } from "../../../kit/shape.ts";

export const PATTERNS = ["plain", "spots", "blotches", "marbled", "stripes", "saddle"] as const;
export const FLANKS = ["plain", "bars", "spots", "band"] as const;
export interface Coat {
  back: string; flank: string; belly: string; mark: string; rim: string; toes: string; pattern: (typeof PATTERNS)[number]; flankMark: (typeof FLANKS)[number]; flankColor: string;
  marks: number; markSize: number; markMany: number; markRim: number; markRough: number; legBars: number; mask: number; stripe: number; lip: number; bellyMarks: number; bellyFrom: number; blush: number; speckle: number;
}
/** A place on the frog: `t` along the trunk, `q` from the back (0) to the belly (1). `limb` is -1 on the trunk, and `along` counts its bones. */
export interface Spot { at: V3; normal: V3; t: number; q: number; limb: number; along: number; toe: number }

const luck = (a: number, b: number, c: number) => Math.abs(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5) % 1;
/** Distance to the edge of the nearest of many round marks: below 0 inside, in lengths of the frog. */
function marksAt({ x, y, z }: V3, cell: number, many: number): number {
  let near = Infinity;
  const [i, j, k] = [x, y, z].map((value) => Math.floor(value / cell)) as [number, number, number];
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) {
    if (luck(a, b, c) > many) continue;
    const r = cell * (0.26 + 0.24 * luck(b, c, a + 7));
    near = Math.min(near, Math.hypot(x - (a + 0.25 + 0.5 * luck(c, a, b)) * cell, y - (b + 0.25 + 0.5 * luck(a, c, b + 3)) * cell, z - (c + 0.25 + 0.5 * luck(b, a, c + 5)) * cell) - r);
  }
  return near;
}
const wave = ({ x, y, z }: V3, k: number) => Math.sin(x * k + 1.3 * Math.sin(z * k * 0.7 + 1)) * 0.5 + Math.sin(z * k * 1.2 + 1.1 * Math.sin(y * k + x * k * 0.6)) * 0.5;

export function coatOf(p: Coat, eyes: readonly { at: V3; r: number }[], mouth: (at: V3) => number, luckOf: number): (spot: Spot) => Tint {
  const [back, flank, belly, mark, rim, toes, flankColor] = [p.back, p.flank, p.belly, p.mark, p.rim, p.toes, p.flankColor].map((hex) => against(hex)) as [Tint, Tint, Tint, Tint, Tint, Tint, Tint];
  const edge = 0.004;
  const lay = (own: Tint, far: number, amount: number): Tint => blend(blend(own, rim, amount * p.markRim * smooth(0.013, 0.011, far)), mark, amount * smooth(edge * 0.5, -edge * 0.5, far));
  const patterned = (own: Tint, { at: place, t, q, limb }: Spot): Tint => {
    const at = place.clone().add(vec(luckOf, 0, 0));
    const rough = 0.008 * p.markRough * wave(at, 95);
    const upper = limb < 0 ? smooth(p.bellyFrom, p.bellyFrom - 0.12, q) : 1;
    const amount = p.marks * upper;
    if (amount < 0.02 || p.pattern === "plain") return own;
    if (p.pattern === "spots") return lay(own, marksAt(at, 0.085 * p.markSize, 0.25 + 0.65 * p.markMany) + rough, amount);
    if (p.pattern === "blotches") return lay(own, marksAt(at, 0.19 * p.markSize, 0.35 + 0.6 * p.markMany) + rough, amount);
    if (p.pattern === "marbled") return lay(own, (wave(at, 26 / p.markSize) - 0.7 * (p.markMany - 0.5) + 0.25 * wave(at, 71 / p.markSize) * p.markRough) * 0.045 * p.markSize, amount);
    if (limb >= 0) return own;
    if (p.pattern === "stripes") return lay(own, (Math.abs(q - 0.24) - 0.035 * p.markSize - 0.03 * p.markMany) * 0.5 + rough, amount * smooth(0.02, 0.1, t));
    // A dark field between the shoulders, drawn in like an hourglass.
    return lay(own, (q - (0.17 + 0.09 * Math.cos((t - 0.24) * 14)) * p.markSize) * 0.45 + rough, amount * smooth(0.06, 0.1, t) * smooth(0.84, 0.8, t));
  };
  const faced = (own: Tint, { at, t, q }: Spot): Tint => {
    let tint = own;
    if (p.mask > 0.02 && t > 0.55) {
      const eye = eyes[at.z > 0 ? 0 : 1]!;
      const behind = eye.at.x - at.x;
      const far = Math.abs(at.y - eye.at.y + eye.r * 0.35 + 0.28 * behind) - eye.r * mix(0.75, 0.5, clamp(behind / 0.22, 0, 1));
      tint = blend(tint, rim, p.mask * smooth(0.004, -0.004, far) * smooth(0.225, 0.215, behind) * smooth(-0.16, -0.15, behind) * smooth(0.16, 0.24, q));
    }
    const far = mouth(at);
    if (p.lip > 0.02) tint = blend(tint, belly, p.lip * smooth(0.024, 0.016, far) * (q < 0.62 ? 1 : 0));
    return blend(tint, rim, 0.3 * smooth(0.012, 0.004, far));
  };
  const onTrunk = (spot: Spot): Tint => {
    const { at, t, q } = spot;
    let tint = blend(back, flank, smooth(0.3, 0.5, q));
    if (p.flankMark !== "plain" && q > 0.32) {
      const side = smooth(0.36, 0.4, q) * smooth(p.bellyFrom + 0.05, p.bellyFrom, q) * smooth(0.68, 0.62, t);
      const bars = Math.abs(((t * 11 + q * 0.8) % 1) - 0.5);
      const own = p.flankMark === "bars" ? smooth(0.2, 0.25, bars) : p.flankMark === "spots" ? smooth(0.002, -0.002, marksAt(at, 0.06, 0.8)) : smooth(0.46, 0.5, q);
      tint = blend(tint, flankColor, side * own);
    }
    tint = patterned(tint, spot);
    if (p.stripe > 0.02) tint = blend(tint, belly, p.stripe * smooth(0.012, 0.008, Math.abs(at.z)) * (q < 0.5 ? 1 : 0));
    const low = smooth(p.bellyFrom - 0.05, p.bellyFrom + 0.05, q);
    tint = blend(tint, belly, low);
    if (p.bellyMarks > 0.02) tint = blend(tint, rim, p.bellyMarks * low * smooth(0.003, -0.003, marksAt(at.clone().add(vec(3, 0, 0)), 0.07, 0.7)));
    return t > 0.55 ? faced(tint, spot) : tint;
  };
  const onLimb = (spot: Spot): Tint => {
    const { normal, along, limb, toe } = spot;
    const inner = clamp(-normal.y * 0.8 + 0.1, 0, 1);
    let tint = patterned(blend(back, flank, 0.25 + 0.4 * inner), spot);
    if (p.legBars > 0.02) {
      const x = along * (limb < 2 ? 3.2 : 2.6);
      tint = blend(tint, mark, p.legBars * smooth(0.21, 0.17, Math.abs(x - Math.round(x)) + 0.05 * p.markRough * wave(spot.at, 60)) * smooth(-0.35, 0, normal.y));
    }
    tint = blend(tint, belly, smooth(0.35, 0.75, inner) * 0.85);
    return blend(blend(tint, toes, 0.9 * p.blush * smooth(0.5, 0.85, inner) * (along < 1 ? 1 : 0.4)), toes, toe);
  };
  return (spot) => {
    const tint = spot.limb < 0 ? onTrunk(spot) : onLimb(spot);
    const own = 1 + 0.3 * p.speckle * wave(spot.at, 210) + 0.12 * p.speckle * wave(spot.at, 40);
    return [tint[0] * own, tint[1] * own, tint[2] * own];
  };
}
