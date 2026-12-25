/** The patches of a giraffe: cells around seeds on the skin with pale lines between them, large on the body, smaller on neck and legs, and tiny on the cheeks. */
import type { Rng } from "../rng.ts";
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Animal } from "../animal/species.ts";
import type { Spot } from "../animal/clay.ts";

interface Seed { x: number; y: number; z: number; size: number }

/** Over 0 in a patch and below 0 in the lines, for every place of the skin. `crown` is 1 where the head is brown all over, and below 0 where it is pale. */
export function giraffePatches({ scale, drop, species, keys }: Animal, legs: number, much: number, crown: (at: V3) => number) {
  const { withers, poll } = keys;
  const down = ({ part, at }: Spot) => (part > 0 && part <= legs ? 1 - (at.y / scale - drop) / species.elbow : 0);
  /** Across one patch, in metres. */
  const sizeAt = (spot: Spot) => {
    if (spot.part > legs) return 0.4 * much * scale;
    if (spot.part > 0) return much * scale * mix(0.85, 0.34, smooth(-0.1, 0.4, down(spot)));
    const neck = mix(1, 0.62, smooth(withers, poll - 1, spot.key));
    return much * scale * neck * mix(0.72, 1, smooth(0, 3, spot.key)) * mix(1, 0.36, smooth(poll - 0.6, poll + 1.6, spot.key));
  };
  return (spots: readonly Spot[], rng: Rng): ((spot: Spot) => number) => {
    const seeds: Seed[] = [];
    const isFree = ({ x, y, z }: V3, size: number) => seeds.every((seed) => (seed.x - x) ** 2 + (seed.y - y) ** 2 + (seed.z - z) ** 2 > (0.45 * (seed.size + size)) ** 2);
    const tries = Math.min(spots.length, 14000);
    for (let i = 0; i < tries; i++) {
      const spot = spots[rng.int(0, spots.length - 1)]!;
      const size = sizeAt(spot) * rng.range(0.82, 1.18);
      if (isFree(spot.at, size)) seeds.push({ x: spot.at.x, y: spot.at.y, z: spot.at.z, size });
    }
    return (spot) => {
      const { at } = spot;
      const size = sizeAt(spot);
      // The edges of the patches are a little torn.
      const f = 9 / size;
      const [x, y, z] = [at.x + 0.05 * size * Math.sin(at.y * f + at.z * f * 0.7), at.y + 0.05 * size * Math.sin(at.x * f * 1.1 - at.z * f), at.z];
      let [one, two, first, second] = [Infinity, Infinity, seeds[0], seeds[0]];
      for (const seed of seeds) {
        const far = (seed.x - x) ** 2 + (seed.y - y) ** 2 + (seed.z - z) ** 2;
        if (far < one) [two, second, one, first] = [one, first, far, seed];
        else if (far < two) [two, second] = [far, seed];
      }
      if (!first || !second) return -1;
      const apart = Math.max(Math.hypot(first.x - second.x, first.y - second.y, first.z - second.z), 1e-6);
      const edge = (two - one) / (2 * apart) / size;
      const patch = clamp((edge - 0.075) * 7, -1, 1) - 1.9 * smooth(0.34, 0.66, down(spot));
      const own = spot.part === 0 && spot.key > poll - 2 ? crown(at) : 0;
      return Math.max(patch + 1.7 * Math.min(own, 0), 2 * own - 1);
    };
  };
}
