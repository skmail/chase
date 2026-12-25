/** Turns the clay of a frog into its skin, with bones, colours and the drawing laid from six sides. */
import { clamp, type V3, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { FIRST, limbHold, trunkHold } from "./bones.ts";
import type { Spot } from "./coat.ts";
import type { Bar, Toe } from "./form.ts";
import { type Frame, NECK } from "./frame.ts";

/** The nearest place on the middle line of the trunk. */
export function alongTrunk({ sections, at }: Frame, place: V3): number {
  let [near, best] = [Infinity, 0];
  for (let i = 0; i <= 24; i++) {
    const far = at(i / 24).at.distanceToSquared(place);
    if (far < near) [near, best] = [far, i / 24];
  }
  const own = at(best);
  const long = sections.at(-1)!.at.distanceTo(sections[0]!.at);
  return clamp(best + place.clone().sub(own.at).dot(own.along) / long, 0, 1);
}

function spotOf(frame: Frame, toes: readonly (readonly Toe[])[], place: V3, normal: V3, own: number): Spot {
  if (own < 0) {
    const t = alongTrunk(frame, place);
    const { at, up, half, over, under } = frame.at(t);
    const rel = place.clone().sub(at);
    const high = rel.dot(up);
    return { at: place, normal, t, q: Math.atan2(Math.abs(rel.z) / half, high / (high > 0 ? over : under)) / Math.PI, limb: -1, along: 0, toe: 0 };
  }
  const limb = [...frame.hind, ...frame.front][own]!;
  const chain = [limb.root, limb.joint, limb.end, limb.palm];
  let [near, along] = [Infinity, 0];
  for (let i = 0; i < 3; i++) {
    const way = chain[i + 1]!.clone().sub(chain[i]!);
    const t = clamp(place.clone().sub(chain[i]!).dot(way) / way.lengthSq(), 0, 1);
    const far = chain[i]!.clone().addScaledVector(way, t).distanceTo(place);
    if (far < near) [near, along] = [far, i + t];
  }
  const out = place.clone().sub(limb.palm).dot(limb.way);
  return { at: place, normal, t: 0, q: 0, limb: own, along, toe: toes.length > 0 ? clamp(out / 0.04, 0, 1) * clamp((0.35 - place.distanceTo(limb.palm)) / 0.02, 0, 1) : 0 };
}

export interface HideLook { /** The piece of a limb, or nothing for the trunk. */ piece?: { limb: number; bone: number }; frame: Frame; toes: readonly (readonly Toe[])[]; size: number; fine: (x: number, y: number, z: number) => number; most: number; scale: number; paint: (spot: Spot) => Tint }

export function growHide(skin: Skin, clay: Clay, { piece, frame, toes, size, fine, most, scale, paint }: HideLook): void {
  const { at, normal, faces } = clay.skin(size, fine, undefined, most);
  const spots = Array.from({ length: at.length / 3 }, (_, i) => spotOf(frame, toes, vec(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!), vec(normal[i * 3]!, normal[i * 3 + 1]!, normal[i * 3 + 2]!), piece?.limb ?? -1));
  const limbs = [...frame.hind, ...frame.front];
  const holds = spots.map((spot) => (!piece ? trunkHold(frame, spot.at, spot.t, NECK) : limbHold(limbs[piece.limb]!, FIRST[piece.limb as 0], spot.at, piece.bone)));
  const tints = spots.map(paint);
  const places = spots.map(({ at: place }) => place.clone().multiplyScalar(scale));
  for (let f = 0; f < faces.length; f += 3) {
    const ids = [faces[f]!, faces[f + 1]!, faces[f + 2]!] as const;
    const out = ids.reduce((sum, id) => sum.add(spots[id]!.normal), vec(0, 0, 0));
    const [x, y, z] = [Math.abs(out.x), Math.abs(out.y), Math.abs(out.z)];
    const flat = (id: number): [number, number] => {
      const place = places[id]!;
      return y >= x && y >= z ? [place.x, place.z] : z >= x ? [place.x, place.y] : [place.z, place.y];
    };
    skin.triangle([places[ids[0]]!, places[ids[1]]!, places[ids[2]]!], [flat(ids[0]), flat(ids[1]), flat(ids[2])], { normals: ids.map((id) => spots[id]!.normal), tints: ids.map((id) => tints[id]!), holds: ids.map((id) => holds[id]!) });
  }
}

/** A limb of few faces: a rod with corners for each bone and toe, so none of them falls apart. */
export function addSticks(skin: Skin, bars: readonly Bar[], number: number, { frame, toes, scale, paint }: Pick<HideLook, "frame" | "toes" | "scale" | "paint">): void {
  const limb = [...frame.hind, ...frame.front][number]!;
  for (const { bone, rods, balls } of bars) {
    skin.follow = (at) => limbHold(limb, FIRST[number as 0], at.clone().multiplyScalar(1 / scale), bone);
    rods.forEach(({ places }, i) => {
      const isToe = i > 0;
      const path = places.map(([at]) => at.clone().multiplyScalar(scale));
      const last = places.length - 1;
      const pad = balls.reduce((most, { at, reach }) => (isToe && at.distanceTo(places[last]![0]) < 1e-6 ? Math.max(most, reach.x) : most), 0);
      const thick = places.map(([, r], k) => (k === last ? Math.max(r, pad * 0.85) : r) * scale);
      const tint = (at: Readonly<V3>, t: number) => {
        const place = at.clone().multiplyScalar(1 / scale);
        const middle = places[Math.round(t * last)]![0];
        return paint(spotOf(frame, toes, place, place.clone().sub(middle).normalize(), number));
      };
      skin.tube(path, (t) => { const u = t * last; const k = Math.min(Math.floor(u), last - 1); return thick[k]! + (thick[k + 1]! - thick[k]!) * (u - k); }, { sides: isToe ? 4 : 6, shape: (_, angle) => (isToe ? 1 - 0.3 * Math.sin(angle) ** 2 : 1), tint, crease: 60 });
    });
  }
}
