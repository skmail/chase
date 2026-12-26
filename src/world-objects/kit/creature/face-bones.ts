/** Small bones of a face: ears, eyes and upper lids. The one for the jaw comes with the mouth. */
import { smooth, type V3 } from "../animal/skin.ts";
import type { Bones } from "../animal/species.ts";
import type { Hold } from "../rig.ts";
import type { Ear } from "./ears.ts";
import type { Eye } from "./eyes.ts";

const SIDES = ["right", "left"] as const;
export interface FaceBones {
  /** The bones that carry a place on the skin, beside that of the head. */
  moving(at: Readonly<V3>): readonly (readonly [bone: number, share: number])[];
  /** For the ball of an eye and the hair of an ear. The first is the one at +z. */
  eyes: readonly Hold[];
  ears: readonly ((at: Readonly<V3>) => Hold)[];
}

/** `onEar` says how much a place belongs to an ear. */
export function addFaceBones(bones: Bones, { ears, eyes, onEar }: { ears: readonly Ear[]; eyes: readonly Eye[]; onEar: (at: Readonly<V3>) => number }): FaceBones {
  const head = bones.head[0]![0];
  const add = (name: string, at: V3) => bones.list.push({ name, parent: head, at: at.toArray() }) - 1;
  const ear = ears.map(({ at }, i) => {
    const [root, tip] = [at(0, 0, 0), at(1, 0, 0)];
    const up = tip.clone().sub(root);
    return { root, up: up.clone().divideScalar(up.lengthSq()), bone: add(`${SIDES[i]}Ear`, root) };
  });
  const ball = eyes.map(({ middle }, i) => ({ ball: add(`${SIDES[i]}Eye`, middle), lid: add(`${SIDES[i]}Lid`, middle) }));
  return {
    eyes: ball.map((own) => [[own.ball, 1]]),
    ears: ear.map(({ root, up, bone }) => (point) => { const share = smooth(-0.2, 0.75, point.clone().sub(root).dot(up)); return [[head, 1 - share], [bone, share]]; }),
    moving: (point) => {
      const found: [number, number][] = [];
      const own = ear.reduce((best, other) => (other.root.distanceToSquared(point) < best.root.distanceToSquared(point) ? other : best));
      const rel = point.clone().sub(own.root);
      const high = rel.dot(own.up);
      // It bends softly from the root on. Beside the bowl the skin of the head stays.
      const share = high > -0.2 && high < 1.8 && rel.lengthSq() * own.up.lengthSq() < 4 ? smooth(-0.2, 0.75, high) * Math.max(onEar(point), smooth(0.35, 0.7, high)) : 0;
      if (share > 0.004) found.push([own.bone, share]);
      eyes.forEach(({ middle, out, along, up, radius, half, over }, i) => {
        const rel = point.clone().sub(middle);
        if (rel.length() > radius * 2.2 || rel.dot(out) < radius * 0.1) return;
        const [x, y] = [rel.dot(along) / half, rel.dot(up)];
        // The edge of the upper lid goes down over the ball, and the skin of the brow stays.
        const share = smooth(-0.05 * radius, 0.25 * over, y) * smooth(over + 0.85 * radius, over + 0.05 * radius, y) * smooth(1.3, 0.85, Math.abs(x));
        if (share > 0.004) found.push([ball[i]!.lid, share]);
      });
      return found;
    },
  };
}
