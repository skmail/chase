/** Bends the finished rock. Every height stays where it is and is only turned, narrowed and pushed aside, so nothing can fold and there is an exact way back. */
import type * as MATHS from "../../../maths/index.ts";
import { clamp } from "./field.ts";

export interface Warp {
  /** Both change the point that they get, and return it. */
  on(p: MATHS.Vector3): MATHS.Vector3;
  off(p: MATHS.Vector3): MATHS.Vector3;
}
export interface WarpSettings {
  width: number;
  height: number;
  depth: number;
  /** Above 0 narrow in the middle, below 0 thick. */
  waist: number;
  /** Degrees from the foot to the top. */
  twist: number;
  /** A split rock twists less, because each half is thin and leans on its own. */
  split: number;
  /** -1 to 1, along x. */
  bend: number;
}

export const STRAIGHT: Warp = { on: (p) => p, off: (p) => p };

export function createWarp({ width, height, depth, waist, twist, bend, split }: WarpSettings): Warp {
  if (waist === 0 && twist === 0 && bend === 0) return STRAIGHT;
  // A low wide rock would be sheared to pieces by a strong turn.
  const turn = ((twist * Math.PI) / 180) * clamp(height / (0.8 * Math.max(width, depth)), 0.08, 1) * (1 - 0.65 * clamp(split * 3, 0, 1));
  const thin = waist * 0.44 * clamp(height / (0.6 * Math.max(width, depth)), 0.12, 1);
  const aside = bend * 0.42 * Math.min(height, Math.max(width, depth) * 1.6);
  const at = (y: number) => {
    // What stands over the height goes on in the same way, without a kink.
    const k = clamp(y / height, 0, 1.6);
    const angle = turn * k;
    return { size: 1 - thin * Math.sin(Math.PI * Math.min(k, 1) ** 0.75) ** 2, cos: Math.cos(angle), sin: Math.sin(angle), x: aside * (k * k - 0.3) };
  };
  return {
    on(p) {
      const { size, cos, sin, x } = at(p.y);
      return p.set((p.x * cos - p.z * sin) * size + x, p.y, (p.x * sin + p.z * cos) * size);
    },
    off(p) {
      const { size, cos, sin, x } = at(p.y);
      const [a, b] = [(p.x - x) / size, p.z / size];
      return p.set(a * cos + b * sin, p.y, b * cos - a * sin);
    },
  };
}
