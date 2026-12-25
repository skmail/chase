/** The bones of a four-legged animal, and which of them each part of the skin follows. */
import { type Bone, strongest } from "../rig.ts";
import { heightOf, middleOf } from "./body.ts";
import { clamp, mix, type Place, smooth, type V3, vec } from "./skin.ts";
import type { Animal, Bones, Leg } from "./species.ts";

/** In the order of `makeLegs`: the side of +z first, and that is the right one of an animal that looks to +x. */
export const LEGS = ["rightFront", "leftFront", "rightHind", "leftHind"] as const;
const JOINTS = ["Shoulder", "Upper", "Lower", "Foot"] as const;

/** Shoulder blade and thigh turn inside the trunk, around a place high above the leg. */
function pivotOf({ species, build: b, scale }: Animal, { shape: { pivot: [x, y] }, joints: [root] }: Leg): V3 {
  return vec(x * b.bodyLength, heightOf(species, b, y)).multiplyScalar(scale).setZ(root.z);
}

function between(keys: readonly number[], key: number, weights: Float32Array, first: number): void {
  const next = keys.findIndex((other) => other > key);
  if (next <= 0) weights[first + (next < 0 ? keys.length - 1 : 0)] = 1;
  else {
    // Even steps: a soft start at every bone would make waves on a bent neck.
    const t = (key - keys[next - 1]!) / (keys[next]! - keys[next - 1]!);
    weights[first + next - 1] = 1 - t;
    weights[first + next] = t;
  }
}

export function bonesOf(animal: Animal, legs: readonly Leg[], tailAt: (t: number) => V3): Bones {
  const { species, spine, scale, keys: { chest } } = animal;
  const { pelvis, back, chest: breast, neck: turns, head } = species.bones;
  const neck = [...turns.map((key, i) => ({ name: `neck${i + 1}`, key })), { name: "head", key: head }];
  const line = [{ name: "pelvis", key: pelvis }, { name: "back", key: back }, { name: "chest", key: breast }, ...neck];
  const tail = species.tail.joints.map(tailAt);
  const tails = tail.map((_, i) => `tail${i + 1}`);
  const firstTail = line.length;
  const firstLeg = firstTail + tails.length;
  const list: Bone[] = line.map(({ name, key }, i) => ({ name, parent: i - 1, at: middleOf(spine.section(key)).toArray() }));
  tails.forEach((name, i) => list.push({ name, parent: i === 0 ? 0 : firstTail + i - 1, at: tail[i]!.toArray() }));
  const pivots = legs.map((leg) => pivotOf(animal, leg));
  legs.forEach(({ isFront, joints }, i) =>
    JOINTS.forEach((joint, j) => list.push({ name: `${LEGS[i]}${joint}`, parent: j === 0 ? (isFront ? 2 : 0) : list.length - 1, at: (j === 0 ? pivots[i]! : joints[j - 1]!).toArray() }))
  );
  const count = list.length;
  const keys = line.map(({ key }) => key);

  const trunk = (point: Readonly<V3>, key: number): Float32Array => {
    const weights = new Float32Array(count);
    between(keys, key, weights, 0);
    if (key > chest + 1) return weights;
    for (const [i, { shape: { carries }, joints: [root], left }] of legs.entries()) {
      const pivot = pivots[i]!;
      const [bx, by] = [root.x - pivot.x, root.y - pivot.y];
      const t = clamp(((point.x - pivot.x) * bx + (point.y - pivot.y) * by) / (bx * bx + by * by));
      const far = Math.hypot(point.x - pivot.x - bx * t, point.y - pivot.y - by * t) / scale;
      const reach = mix(carries[0], carries[1], t);
      const own = smooth(reach, reach * 0.3, far) * smooth(0.01, 0.075, (left ? point.z : -point.z) / scale);
      if (own === 0) continue;
      for (let n = 0; n < count; n++) weights[n]! *= 1 - own;
      weights[firstLeg + i * 4]! += own;
    }
    return weights;
  };
  const coat = ({ limb, key, along, at }: Place): Float32Array => {
    if (limb < 0) return trunk(at, key);
    const weights = new Float32Array(count);
    const first = firstLeg + limb * 4;
    const [upper, lower, foot] = [smooth(-0.1, 0.4, along), smooth(0.86, 1.14, along), smooth(1.82, 2.2, along)];
    weights.set([1 - upper, upper * (1 - lower), lower * (1 - foot), foot], first);
    return weights;
  };
  const lengths = tail.map((at, i) => (i === 0 ? 0 : at.distanceTo(tail[i - 1]!)));
  return {
    list,
    neck,
    tails,
    pivots,
    coat,
    onBody: (point) => strongest(trunk(point, spine.keyOf(point))),
    atKey(key) {
      const weights = new Float32Array(count);
      between(keys, key, weights, 0);
      return strongest(weights);
    },
    tail(point) {
      // How far down the tail, in bones: the nearest place on the line through its joints.
      let [nearest, best] = [Infinity, 0];
      for (let i = 0; i + 1 < tail.length; i++) {
        const step = tail[i + 1]!.clone().sub(tail[i]!);
        const t = clamp(point.clone().sub(tail[i]!).dot(step) / lengths[i + 1]! ** 2);
        const far = tail[i]!.clone().addScaledVector(step, t).distanceTo(point);
        if (far < nearest) [nearest, best] = [far, i + t];
      }
      const weights = new Float32Array(count);
      between(tails.map((_, i) => i), best, weights, firstTail);
      return strongest(weights);
    },
    foot: (leg) => [[firstLeg + leg * 4 + 3, 1]],
    head: [[firstTail - 1, 1]],
  };
}
