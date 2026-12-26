/** The colour of every place of the coat: darker on the back, pale on belly and throat, with a light patch on the rump. */
import { Color } from "../../../maths/index.ts";
import { type Animal, clamp, type Dye, mix, type Place, smooth } from "../../../kit/animal.ts";
import type { Tint } from "../../../kit/shape.ts";
import { padOf } from "./head.ts";

export interface CoatLook {
  coat: string;
  neck: string;
  belly: string;
  nose: string;
  rump: number;
  backLine: number;
  spots: number;
  mane: number;
  flank: number;
  flankWidth: number;
  eyeStripe: number;
  whiteFace: number;
  band: string;
}
/** A colour as a tint of the surface with another colour. */
export function against(wanted: string, surface: string): Tint {
  const [a, b] = [new Color(wanted), new Color(surface)];
  return [a.r / b.r, a.g / b.g, a.b / b.b];
}
export const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** How high the flank is, in parts of the height of the withers: from a level to a distance on the skin. */
const TALL = 0.18;

/**
 * A gazelle: a dark band goes from the flank down to the elbow, and all below it is white.
 * Gives the coat with the white, the colour of the band, and how far a place is inside the band.
 */
function flankOf({ flank, flankWidth }: CoatLook, belly: Tint, band: Tint) {
  return (tint: Tint, key: number, level: number): readonly [under: Tint, band: Tint, inside: number] => {
    const t = (key - 4.2) / 4.6;
    const middle = mix(0.3, -0.42, clamp(t));
    const half = 0.24 * flankWidth * (1 - 0.4 * clamp(t)) * mix(0.35, 1, smooth(-0.1, 0.35, t));
    const under = smooth(0.02, -0.05, level - middle) * smooth(0.12, 0.26, t) * smooth(1.35, 1.02, t);
    const inside = Math.min((half - Math.abs(level - middle)) * TALL, (t + 0.08) * 0.35, (1.06 - t) * 0.35);
    return [blend(tint, belly, under * Math.min(flank * 4, 1)), blend(tint, band, flank), inside];
  };
}

interface FacePlace {
  along: number;
  level: number;
  /** From the middle of the eye: to its outer corner and up, in halves of its width. */
  ex: number;
  ey: number;
  hairs: number;
}
/** The pale stripe over the eye down to the nose, with a dark line under it from the eye to the mouth. */
function stripeOf({ eyeStripe, whiteFace }: CoatLook, belly: Tint, band: Tint) {
  return (tint: Tint, { along, level, ex, ey, hairs }: FacePlace): Tint => {
    const white = blend(tint, belly, 0.95 * whiteFace * smooth(0.12, 0.3, along + hairs * 0.03));
    // Ahead of the eye both go down to the corner of the mouth.
    const ahead = Math.max(-ex, 0);
    const from = ey + ahead * 0.34;
    const ends = smooth(0.94, 0.84, along);
    const pale = smooth(2.6, 1.9, from) * smooth(0.35, 0.8, from) * smooth(2.4, 1.2, ex) * ends * smooth(0.93, 0.8, level);
    const line = smooth(0.95, 0.6, Math.abs(from + 0.1)) * smooth(0.5, 1.1, ahead) * ends;
    return blend(blend(white, belly, 0.95 * eyeStripe * pale), band, 0.95 * eyeStripe * line);
  };
}

/** The edge of the band is cut exactly, with small faces along it. */
export const nearBand = (scale: number) => ({ limb, key }: Place) => (limb < 0 && key > 3.4 && key < 9.6 ? 0.014 * scale : Infinity);

/** All tints are against the colour of the coat. Where the mask is above 0 the skin goes to the surface with the spots. */
export function coatDye(look: CoatLook, animal: Animal): (place: Place) => Dye {
  const { scale, drop, skull, species, keys: { withers, chest, poll, nose: end } } = animal;
  const { half } = species.skull!.eye;
  const pad = padOf(animal);
  const [neck, belly, nose, band] = [look.neck, look.belly, look.nose, look.band].map((hex) => against(hex, look.coat)) as [Tint, Tint, Tint, Tint];
  const flank = flankOf(look, belly, band);
  const stripe = stripeOf(look, belly, band);
  const own: Tint = [1, 1, 1];
  const dark: Tint = [0.42, 0.36, 0.32];
  return ({ limb, key, level, at }) => {
    const [x, y] = [at.x / scale, at.y / scale - drop];
    const ragged = 0.03 * Math.sin(x * 31 + y * 17) + 0.02 * Math.sin(y * 53 - x * 23);
    let tint = own;
    let mask = -1;
    if (limb >= 0) {
      // Legs: grey brown in front, and paler where they look to each other.
      tint = blend(tint, neck, 0.75 * smooth(0.62, 0.3, y));
      tint = blend(tint, dark, 0.3 * (1 - look.flank) * smooth(0.2, 0.04, y));
      return { own: tint, mark: tint, mask };
    }
    if (key <= poll) {
      tint = blend(tint, [0.86, 0.72, 0.6], 0.65 * smooth(0.25, 0.95, level + ragged * 2));
      tint = blend(tint, [1.06, 1.12, 1.2], 0.6 * smooth(0.35, -0.3, level + ragged * 2));
      tint = blend(tint, neck, smooth(withers + 0.6, chest + 2.2, key - level * 0.9 + ragged * 6));
      tint = blend(tint, belly, 0.9 * smooth(-0.62, -0.92, level + ragged) * smooth(chest + 1, withers - 1, key));
      tint = blend(tint, belly, (0.55 - 0.4 * look.mane) * smooth(-0.55, -0.95, level + ragged) * smooth(poll - 3.4, poll - 0.5, key));
      tint = blend(tint, dark, look.backLine * 0.8 * smooth(0.965, 0.99, level) * smooth(chest + 4, chest, key));
      const [under, band, on] = flank(tint, key, level + ragged * 0.5);
      tint = under;
      // The mirror under the tail, with a dark line around it.
      const inside = 2.1 - key - smooth(0.5, 1, level) * 0.45 - smooth(-0.1, -0.7, level) * 1.6 + ragged * 3;
      tint = blend(tint, dark, look.rump * 0.4 * smooth(-0.75, -0.05, inside));
      tint = blend(tint, belly, look.rump * smooth(-0.1, 0.22, inside));
      // Spots go down to the belly only between the legs: the skin has a seam where a leg grows out.
      if (look.spots > 0) mask = Math.min(level - 0.06 + 0.42 * smooth(5.2, 6, key) * smooth(8, 7.2, key) + ragged, (key - 1.6) * 0.4, (chest + 2.4 - key) * 0.3, (0.985 - level) * 6) * 0.14;
      if (look.flank > 0 && look.spots === 0) return { own: tint, mark: band, mask: on * scale };
      if (look.flank > 0 && on > 0) return { own: band, mark: band, mask: -scale };
      return { own: tint, mark: tint, mask: mask * scale };
    }
    const along = (key - poll) / (end - poll);
    const hairs = 0.5 * Math.sin(x * 190 + y * 90) + 0.5 * Math.sin(y * 230 - x * 70 + at.z * 160);
    tint = blend(neck, own, 0.45 * smooth(0, 0.8, level) * smooth(0.85, 0.55, along));
    // Dark forehead and bridge, pale cheek and throat, white lips and chin.
    tint = blend(tint, [0.26, 0.23, 0.22], 0.9 * smooth(0.5, 0.85, level + ragged) * smooth(0.45, 0.3, along + hairs * 0.03));
    tint = blend(tint, dark, 0.26 * smooth(0.72, 0.95, level) * smooth(0.25, 0.5, along));
    tint = blend(tint, belly, 0.22 * smooth(0.75, 0.3, level) * smooth(0.2, 0.45, along));
    tint = blend(tint, belly, 0.6 * smooth(-0.5, -0.9, level + ragged) * smooth(0.95, 0.5, along));
    tint = blend(tint, belly, 0.8 * smooth(0.62, 0.8, along) * smooth(0.05, -0.4, level + ragged));
    // Around the eye: a pale ring, dark lids, and the dark line from the inner corner down the face.
    const { middle, along: outer, up } = skull!.socket(at.z);
    const eye = at.clone().sub(middle).divideScalar(skull!.size * half);
    const [ex, ey] = [eye.dot(outer), eye.dot(up)];
    if (eye.length() < 6) {
      const far = Math.hypot(ex / 1.35, ey);
      tint = blend(tint, belly, 0.14 * smooth(3.4, 1.7, far + hairs * 0.1) * smooth(1, 1.4, far));
      tint = blend(tint, dark, 0.75 * smooth(1.35, 0.95, far));
      const t = clamp((-ex - 0.9) / 2.3);
      const off = Math.abs(ey + 0.3 + t * 1.5 - t * t * 0.3);
      tint = blend(tint, [0.24, 0.2, 0.18], 0.85 * smooth(0.62, 0.15, off) * smooth(0.6, 1, -ex) * smooth(3.5, 2.5, -ex));
    }
    if (look.whiteFace + look.eyeStripe > 0) tint = stripe(tint, { along, level, ex, ey, hairs });
    // The bare pad has short dark hair around it, which ends close to it.
    const rel = at.clone().sub(pad.middle);
    const [px, py, pz] = [rel.dot(pad.side) / pad.wide, rel.dot(pad.up) / pad.high, rel.dot(pad.ahead) / pad.long];
    const near = Math.hypot(px, py > 0 ? py * 0.75 : py * 1.15, Math.min(pz + 0.2, 0) * 0.5);
    tint = blend(tint, nose, 0.85 * smooth(1.34, 0.98, near + hairs * 0.08) * smooth(-0.75, -0.35, py));
    return { own: tint, mark: tint, mask };
  };
}
