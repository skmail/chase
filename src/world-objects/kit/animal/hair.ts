/** Hair that is longer than the coat, and the line of the tail. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { smooth, type V3, vec } from "./skin.ts";
import type { Animal } from "./species.ts";

/** A lock is a flat lens, narrow at the root and pointed at the end. `out` is where its flat side looks, and `roll` turns it a little. */
export function lock(hair: Skin, path: readonly V3[], out: readonly V3[], [width, thick]: readonly [number, number], rng: Rng, { roll, tint = [1, 1, 1] }: { roll: number; tint?: Tint }): void {
  const shade = rng.range(0.82, 1.14);
  const rings = path.map((at, i) => {
    const t = i / (path.length - 1);
    const along = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    const up = out[i]!.clone().addScaledVector(along, -out[i]!.dot(along)).normalize();
    up.applyAxisAngle(along, roll);
    const side = up.clone().cross(along);
    const wide = width * (0.55 + 0.45 * smooth(0, 0.35, t)) * (1 - 0.6 * smooth(0.45, 0.95, t) - 0.32 * smooth(0.8, 1, t)) * 0.5;
    const high = thick * (1 - 0.7 * smooth(0.6, 1, t)) * 0.5;
    return [[wide, 0], [0, high], [-wide, 0], [0, -high]].map(([x, y]) => at.clone().addScaledVector(side, x!).addScaledVector(up, y!));
  });
  hair.loft(rings, { crease: 75, shift: [rng.range(0, 1), rng.range(0, 1)], tint: (_, t): Tint => [tint[0] * shade * (0.9 + t * 0.16), tint[1] * shade * (0.9 + t * 0.14), tint[2] * shade * (0.9 + t * 0.1)] });
}

/** Locks that lie side by side turn a little differently, so no two of them share one surface. */
export const tilt = (i: number) => (((i * 5) % 13) - 6) * 0.045;

/** The middle line of the tail, from the dock (0) to the tip (1). */
export function tailLine({ species, spine, scale, drop }: Animal, length: number, swing: number): (t: number) => V3 {
  const dock = spine.at(species.tail.dock, Math.PI, -0.012 * scale);
  const floor = (drop + 0.03) * scale;
  const long = Math.min(length * scale, (dock.y - floor) * 1.03);
  // Out over the dock first, then down, and to the side when it swings.
  return (t: number) =>
    vec(
      dock.x - (0.075 * (1 - Math.exp(-7 * t)) + swing * 0.2 * Math.sin(t * 2.2)) * scale,
      dock.y + (0.02 * Math.sin(Math.min(t * 9, Math.PI)) + swing * 0.03 * Math.sin(t * Math.PI)) * scale - long * t ** 1.12 * (1 - swing * 0.16),
      swing * long * 0.42 * t ** 1.6 * (1.25 - 0.25 * t)
    );
}
