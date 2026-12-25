/** Bones of a frog, and how its skin follows them. */
import { clamp, smooth, type V3 } from "../../../kit/animal.ts";
import type { Bone, Hold } from "../../../kit/rig.ts";
import type { Frame, Limb } from "./frame.ts";

export const SIDES = ["Right", "Left"] as const;
const HIND = ["thigh", "shank", "tarsus", "foot"] as const;
const FRONT = ["upper", "fore", "hand"] as const;
/** The number of the first bone of each limb: both hind legs, then both arms. */
export const FIRST = [4, 8, 12, 15] as const;

const of = (name: string, parent: number, place: V3): Bone => ({ name, parent, at: place.toArray() });
export function bonesOf({ at, hind, front }: Frame, neck: number): Bone[] {
  const [hips, nape, throat] = [at(0.13), at(neck), at(0.8)];
  const list = [of("body", -1, hips.at), of("head", 0, nape.at), of("throat", 1, throat.at.clone().addScaledVector(throat.up, -throat.under * 0.6)), of("sac", 1, throat.at)];
  hind.forEach((leg, i) => [leg.root, leg.joint, leg.end, leg.palm].forEach((place, k) => list.push(of(`${HIND[k]}${SIDES[i]}`, k === 0 ? 0 : list.length - 1, place))));
  front.forEach((arm, i) => [arm.root, arm.joint, arm.end].forEach((place, k) => list.push(of(`${FRONT[k]}${SIDES[i]}`, k === 0 ? 0 : list.length - 1, place))));
  return list;
}

/** Each piece of a limb goes with one bone. Only between heel and toes the skin is soft. */
export function limbHold(limb: Limb, first: number, at: V3, bone: number): Hold {
  if (bone < 2 || first >= FIRST[2]) return [[first + bone, 1]];
  const way = limb.palm.clone().sub(limb.end);
  const toes = smooth(0.62, 1.05, at.clone().sub(limb.end).dot(way) / way.lengthSq());
  return ([[first + 2, 1 - toes], [first + 3, toes]] as const).filter(([, weight]) => weight > 0.003);
}

/** Trunk and head. The skin of the throat goes with the breath. */
export function trunkHold({ at }: Frame, place: V3, t: number, neck: number): Hold {
  const head = smooth(neck - 0.12, neck + 0.08, t);
  const { at: middle, up, under, half } = at(t);
  const down = clamp(-place.clone().sub(middle).dot(up) / under, 0, 1);
  const throat = smooth(0.3, 0.85, down) * smooth(0.6, 0.72, t) * smooth(0.94, 0.84, t) * smooth(half * 0.95, half * 0.45, Math.abs(place.z));
  return ([[0, 1 - head], [1, head * (1 - throat)], [2, head * throat]] as const).filter(([, weight]) => weight > 0.003);
}
