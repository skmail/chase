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
}
/** A colour as a tint of the surface with another colour. */
export function against(wanted: string, surface: string): Tint {
  const [a, b] = [new Color(wanted), new Color(surface)];
  return [a.r / b.r, a.g / b.g, a.b / b.b];
}
export const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** All tints are against the colour of the coat. Where the mask is above 0 the skin goes to the surface with the spots. */
export function coatDye(look: CoatLook, animal: Animal): (place: Place) => Dye {
  const { scale, drop, skull, species, keys: { withers, chest, poll, nose: end } } = animal;
  const { half } = species.skull!.eye;
  const pad = padOf(animal);
  const [neck, belly, nose] = [look.neck, look.belly, look.nose].map((hex) => against(hex, look.coat)) as [Tint, Tint, Tint];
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
      tint = blend(tint, dark, 0.3 * smooth(0.2, 0.04, y));
      return { own: tint, mark: tint, mask };
    }
    if (key <= poll) {
      tint = blend(tint, [0.86, 0.72, 0.6], 0.65 * smooth(0.25, 0.95, level + ragged * 2));
      tint = blend(tint, [1.06, 1.12, 1.2], 0.6 * smooth(0.35, -0.3, level + ragged * 2));
      tint = blend(tint, neck, smooth(withers + 0.6, chest + 2.2, key - level * 0.9 + ragged * 6));
      tint = blend(tint, belly, 0.9 * smooth(-0.62, -0.92, level + ragged) * smooth(chest + 1, withers - 1, key));
      tint = blend(tint, belly, (0.55 - 0.4 * look.mane) * smooth(-0.55, -0.95, level + ragged) * smooth(poll - 3.4, poll - 0.5, key));
      tint = blend(tint, dark, look.backLine * 0.8 * smooth(0.965, 0.99, level) * smooth(chest + 4, chest, key));
      // The mirror under the tail, with a dark line around it.
      const inside = 2.1 - key - smooth(0.5, 1, level) * 0.45 - smooth(-0.1, -0.7, level) * 1.6 + ragged * 3;
      tint = blend(tint, dark, look.rump * 0.4 * smooth(-0.75, -0.05, inside));
      tint = blend(tint, belly, look.rump * smooth(-0.1, 0.22, inside));
      // Spots go down to the belly only between the legs: the skin has a seam where a leg grows out.
      if (look.spots > 0) mask = Math.min(level - 0.06 + 0.42 * smooth(5.2, 6, key) * smooth(8, 7.2, key) + ragged, (key - 1.6) * 0.4, (chest + 2.4 - key) * 0.3, (0.985 - level) * 6) * 0.14;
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
    // The bare pad has short dark hair around it, which ends close to it.
    const rel = at.clone().sub(pad.middle);
    const [px, py, pz] = [rel.dot(pad.side) / pad.wide, rel.dot(pad.up) / pad.high, rel.dot(pad.ahead) / pad.long];
    const near = Math.hypot(px, py > 0 ? py * 0.75 : py * 1.15, Math.min(pz + 0.2, 0) * 0.5);
    tint = blend(tint, nose, 0.85 * smooth(1.34, 0.98, near + hairs * 0.08) * smooth(-0.75, -0.35, py));
    return { own: tint, mark: tint, mask };
  };
}
