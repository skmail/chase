/** Places along a line: a tail, or the edge between two lips. */
import { smooth, type V3 } from "../animal/skin.ts";

/** How far along a line the nearest place is, 0 to 1. */
export function nearestOn(line: readonly V3[]): (at: V3) => number {
  return (at) => {
    let [far, best] = [Infinity, 0];
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i]!, line[i + 1]!];
      const [x, y, z] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const t = Math.min(Math.max(((at.x - a.x) * x + (at.y - a.y) * y + (at.z - a.z) * z) / (x * x + y * y + z * z), 0), 1);
      const own = (a.x + x * t - at.x) ** 2 + (a.y + y * t - at.y) ** 2 + (a.z + z * t - at.z) ** 2;
      if (own < far) [far, best] = [own, (i + t) / (line.length - 1)];
    }
    return best;
  };
}
/** 1 on a line, 0 at `reach` beside it. */
export function nearLine(lines: readonly (readonly V3[])[], reach: number): (at: V3) => number {
  return (at) => {
    let far = Infinity;
    for (const line of lines) {
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i]!, line[i + 1]!];
        const step = b.clone().sub(a);
        const t = Math.min(Math.max(at.clone().sub(a).dot(step) / step.lengthSq(), 0), 1);
        far = Math.min(far, a.clone().addScaledVector(step, t).distanceTo(at));
      }
    }
    return smooth(reach, reach * 0.3, far);
  };
}

/** The way of the tail at one place of it. */
export const wayOf = (middle: (t: number) => V3, t: number): V3 => middle(Math.min(t + 0.03, 1)).sub(middle(Math.max(t - 0.03, 0))).normalize();
