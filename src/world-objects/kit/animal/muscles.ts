/** Muscles and the furrows between them. They lie on the finished skin, where the legs already flow into the trunk. */
import { clamp, mix, type Place, smooth, type V3, vec } from "./skin.ts";
import type { Animal, Leg, Spot } from "./species.ts";

/** Points along a muscle, so it follows the round of the body. */
const STEPS = 6;

function pointOf([where, key, value]: Spot, { spine }: Animal, { sections, left }: Leg): V3 {
  const sign = left ? 1 : -1;
  if (where === "trunk") return spine.at(key, Math.acos(-value) * sign);
  const i = Math.min(Math.floor(key), sections.length - 2);
  const [a, b] = [sections[i]!, sections[i + 1]!];
  const t = key - i;
  const reach = mix(value > 0 ? a.front : a.back, value > 0 ? b.front : b.back, t);
  return a.at.clone().lerp(b.at, t).addScaledVector(a.fore, value * reach * 0.8).addScaledVector(a.side, sign * mix(a.half, b.half, t) * Math.sqrt(1 - (value * 0.8) ** 2));
}

/** How far the skin moves out at a place. */
export function musclesOf(animal: Animal, legs: readonly Leg[], strength: number): (place: Place, normal: V3) => number {
  const { scale } = animal;
  const bodies = legs.flatMap((one) =>
    animal.species.muscles.filter(({ isFront }) => isFront === one.isFront).map(({ from, to, wide, push }) => {
      const both = from[0] === "trunk" && to[0] === "trunk";
      const [start, end] = [pointOf(from, animal, one), pointOf(to, animal, one)];
      const line = Array.from({ length: STEPS }, (_, i) => {
        const t = i / (STEPS - 1);
        return both ? pointOf(["trunk", mix(from[1], to[1], t), mix(from[2], to[2], t)], animal, one) : start.clone().lerp(end, t);
      });
      const middle = line.reduce((sum, point) => sum.add(point), start.clone().set(0, 0, 0)).divideScalar(STEPS);
      const side = (from[0] === "trunk" ? animal.spine.section(from[1]).side : vec(0, 0, 1)).clone().multiplyScalar(one.left ? 1 : -1);
      return { line, middle, side, wide: wide * scale, push: push * scale, reach: Math.max(...line.map((point) => point.distanceTo(middle))) + wide * scale * 2 };
    })
  );
  return ({ at }, normal) => {
    let out = 0;
    for (const { line, middle, side, wide, push, reach } of bodies) {
      if (at.distanceToSquared(middle) > reach * reach) continue;
      // Only the outer side of the body has it.
      const facing = smooth(-0.1, 0.5, normal.dot(side));
      if (facing === 0) continue;
      let near = Infinity;
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i]!, line[i + 1]!];
        const [ax, ay, az] = [b.x - a.x, b.y - a.y, b.z - a.z];
        let [x, y, z] = [at.x - a.x, at.y - a.y, at.z - a.z];
        const share = clamp((x * ax + y * ay + z * az) / (ax * ax + ay * ay + az * az));
        const t = (i + share) / (STEPS - 1);
        [x, y, z] = [x - ax * share, y - ay * share, z - az * share];
        // The body under a muscle may lie a little deeper than its line.
        const deep = -0.6 * (x * side.x + y * side.y + z * side.z);
        [x, y, z] = [x + side.x * deep, y + side.y * deep, z + side.z * deep];
        // Thin at both ends, like a real one.
        near = Math.min(near, Math.sqrt(x * x + y * y + z * z) / (wide * (0.55 + 0.45 * Math.sin(Math.PI * t))));
      }
      if (near < 1) out += push * (1 - near * near) ** 2 * facing;
    }
    return out * strength;
  };
}
