/** Small feathers like hairs on a bare face: close together where the plumage ends, and few in the middle. */
import { smooth, type V3 } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather, type Hull } from "./feathers.ts";

export interface Bristles {
  from: number;
  to: number;
  /** How far a place is inside the bare skin, in metres. Below 0 is under the feathers. */
  depth: (key: number, angle: number) => number;
  /** How far inside only few are left, and the length of one, in metres. */
  reach: number;
  length: number;
  count: number;
  tint: Tint;
  hold: (key: number) => Hold;
  tile: number;
}

export function addBristles(skin: Skin, hull: Hull, { from, to, depth, reach, length, count, tint, hold, tile }: Bristles, rng: Rng): void {
  for (let i = 0; i < count; i++) {
    const [key, angle] = [rng.range(from, to), rng.range(0.25, 2.9) * (i % 2 === 0 ? 1 : -1)];
    const inside = depth(key, angle);
    if (inside < -length * 0.4 || !rng.chance(0.12 + 0.88 * smooth(reach, 0, inside))) continue;
    const long = length * rng.range(0.6, 1.2) * (1 - 0.4 * smooth(0, reach, inside));
    const { at, normal } = hull.on(key, angle);
    const back = hull.on(key - 0.3, angle).at.sub(at).normalize().addScaledVector(hull.on(key, angle * 0.93).at.sub(at).normalize(), rng.range(-0.1, 0.5)).normalize();
    const path: V3[] = [0, 0.5, 1].map((t) => at.clone().addScaledVector(back, long * t).addScaledVector(normal, long * (0.32 * t - 0.1 - 0.12 * t * t)));
    const own = hold(key);
    skin.follow = () => own;
    const shade = rng.range(0.8, 1.15);
    feather(skin, path, path.map(() => normal), { kind: "contour", width: long * 0.3, arch: 0.2, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile }, rng);
  }
}
