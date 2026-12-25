/** Which bones the skin of a rabbit follows: its legs are folded inside a round body, so the skin over them gives way far around. */
import { type Animal, type Bones, clamp, type Leg, mix, type Place, smooth, type V3 } from "../../../kit/animal.ts";
import { strongest } from "../../../kit/rig.ts";

/** How far a point is from a bone, seen from the side, and how far down the bone. */
function beside({ x, y }: Readonly<V3>, a: V3, b: V3): readonly [far: number, along: number] {
  const [bx, by] = [b.x - a.x, b.y - a.y];
  const t = clamp(((x - a.x) * bx + (y - a.y) * by) / (bx * bx + by * by));
  return [Math.hypot(x - a.x - bx * t, y - a.y - by * t), t];
}

/** Four bones can hold a corner. Where a fifth one takes the place of the fourth there would be a jump, so all lose what the fifth has. */
function settled(weights: Float32Array): Float32Array {
  const fifth = weights.slice().sort().at(-5)!;
  return fifth > 0 ? weights.map((weight) => Math.max(weight - fifth, 0)) : weights;
}

/** The low rump of a sitting rabbit. It is pulled up into the body when the rabbit stands high on its hind legs. */
export const RUMP = "rump";
const LEGS = ["rightFront", "leftFront", "rightHind", "leftHind"] as const;

const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.6, 0, 0.6], [-0.6, 0, -0.6]] as const;

/** The shares of the four bones of a leg, each one the larger the nearer it is. */
function sharesOf(at: Readonly<V3>, { joints: [root, joint, heel], coronet, isFront }: Leg, pivot: V3, scale: number, own: number): number[] {
  // Sharp at the paws, soft in the round body.
  const soft = mix(0.006, 0.04, smooth(0.08, 0.3, at.y / scale));
  const near = (from: V3, to: V3) => {
    const [far, along] = beside(at, from, to);
    return [(far / scale + soft) ** -4, along, far / scale] as [number, number, number];
  };
  const [upper, fore, foot] = [near(pivot, root), near(root, isFront ? joint : heel), near(heel, coronet)];
  // The belly lies over the long foot, but does not go along with it.
  foot[0] *= own * smooth(0.15, 0.05, foot[2]);
  fore[0] *= mix(isFront ? 0.1 : 0.4, 1, own);
  // The rump behind the heel goes with the thigh alone: it is pulled up when the leg stretches, and does not trail behind the foot.
  if (!isFront) {
    const behind = (from: number, to: number) => smooth(heel.x - from * scale, heel.x - to * scale, at.x);
    [fore[0], foot[0]] = [fore[0] * (1 - behind(0.1, 0.45)), foot[0] * (1 - behind(0, 0.2))];
  }
  // On a hind leg the shank is one stiff bone, and both of its halves turn the same.
  const [first, second] = isFront ? [fore[0], near(joint, heel)[0] * own] : [fore[0] * (1 - fore[1]), fore[0] * fore[1]];
  const all = upper[0] + first + second + foot[0];
  return [upper[0] / all, first / all, second / all, foot[0] / all];
}

/**
 * The same bones, but skin that follows them softly. The lower haunch goes with the leg, and less and less so up to the back and to the
 * front along the belly. Under the body both legs share the skin, so nothing pulls between them.
 */
export function softHold(bones: Bones, { spine, scale, drop, keys: { chest } }: Animal, legs: readonly Leg[], hare: number): Bones {
  const [, , { joints: [, , heel] }] = legs as readonly [Leg, Leg, Leg];
  const rump = bones.list.length;
  bones.list.push({ name: RUMP, parent: 0, at: [heel.x - 0.3 * scale, (drop + 0.2) * scale, 0] });
  const count = bones.list.length;
  const sides = [0, 2].map((i) => {
    const [leg, pivot] = [legs[i]!, bones.pivots[i]!];
    const middle = leg.isFront ? (pivot.x + leg.joints[0].x) / 2 : mix(pivot.x, leg.joints[0].x, 0.45);
    return { leg, pivot, limb: i, middle, top: pivot.y / scale - drop, first: [0, 1].map((k) => bones.list.findIndex(({ name }) => name === `${LEGS[i + k]}Shoulder`)) as [number, number] };
  });
  type Side = (typeof sides)[number];
  // The breast hangs over the leg, and its skin gives way from the elbow up to the neck and back to the belly.
  const inFront = (at: Readonly<V3>, h: number, { leg: { joints: [root] } }: Side) => smooth(0.64, 0.2, h) * smooth(at.x > root.x ? 0.3 : 0.45, 0.04, Math.abs(at.x - root.x) / scale);
  // The haunch reaches back to the tail, and in front it ends at the belly.
  const behindBelly = (at: Readonly<V3>, h: number, { middle, top }: Side) => {
    const half = at.x < middle ? mix(0.95, 0.7, hare) : mix(0.45, 0.42, hare);
    return (at.x < middle ? 1 : mix(1, 0.1, (1 - hare) * smooth(0.05, 0.3, (at.x - middle) / scale))) * smooth(half, half * (at.x < middle ? 0.3 : 0.05), Math.abs(at.x - middle) / scale) * smooth(top + 0.1, top - 0.42, h);
  };
  const dense = (at: Readonly<V3>, key: number, limb: number): Float32Array => {
    const weights = new Float32Array(count);
    for (const [bone, weight] of bones.atKey(key)) weights[bone] = weight;
    // The breast hangs from the ribs, and hardly goes along with an arm that is lifted.
    const breast = 0.15 * (limb < 0 ? smooth(chest + 2, chest + 0.2, key) : 1);
    const h = at.y / scale - drop;
    for (const side of sides) {
      const wide = side.leg.isFront ? breast * inFront(at, h, side) : behindBelly(at, h, side);
      const isOwn = limb >= side.limb && limb < side.limb + 2;
      const own = isOwn ? Math.max(wide, smooth(0.25, 0.07, h)) : wide;
      if (own === 0) continue;
      const right = isOwn ? (limb === side.limb ? 1 : 0) : smooth(-0.08, 0.08, at.z / scale);
      for (let n = 0; n < count; n++) weights[n]! *= 1 - own;
      sharesOf(at, side.leg, side.pivot, scale, isOwn ? smooth(0.4, 0.14, h) : 0).forEach((share, k) => {
        weights[side.first[0] + k]! += own * share * right;
        weights[side.first[1] + k]! += own * share * (1 - right);
      });
    }
    const loose = 0.92 * smooth(heel.x + 0.06 * scale, heel.x - 0.3 * scale, at.x) * smooth(0.62, 0.1, h);
    if (loose > 0) for (let n = 0; n < count; n++) weights[n] = weights[n]! * (1 - loose) + (n === rump ? loose : 0);
    return weights;
  };
  /** The mean of the places around it: the higher in the round body, the wider. */
  const soft = (at: Readonly<V3>, keyAt: (at: V3) => number, limb: number): Float32Array => {
    const reach = 0.3 * scale * smooth(0.12, 0.34, at.y / scale - drop);
    const sum = dense(at, keyAt(at as V3), limb);
    if (reach < 1e-5) return settled(sum);
    for (const [x, y, z] of AROUND) {
      const near = (at as V3).clone();
      near.set(near.x + x * reach, near.y + y * reach, near.z + z * reach);
      dense(near, keyAt(near), limb).forEach((weight, i) => (sum[i]! += weight));
    }
    return settled(sum.map((weight) => weight / (AROUND.length + 1)));
  };
  return {
    ...bones,
    coat: ({ at, key, limb }: Place) => soft(at, limb < 0 ? (near) => (near === at ? key : spine.keyOf(near)) : (near) => Math.min(spine.keyOf(near), chest), limb),
    onBody: (at) => strongest(soft(at, (near) => spine.keyOf(near), -1)),
  };
}
