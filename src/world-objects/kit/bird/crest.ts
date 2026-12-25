import { mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather } from "./feathers.ts";
import type { Bird } from "./species.ts";

/** A round crown of feathers that rise from the top of the head and fall to all sides. */
export function addCrest(skin: Skin, bird: Bird, { at, size, tint, hold, detail, tile, front = 1 }: { /** Its middle on the head. */ at: readonly [x: number, y: number]; size: number; tint: Tint; hold: Hold; detail: number; tile: number; /** The length of those that fall to the bill, against the others: short ones stay out of the eyes. */ front?: number }, rng: Rng): void {
  skin.follow = () => hold;
  const count = detail < 0.5 ? 5 : Math.max(Math.round(130 * detail * size), 14);
  const unit = bird.scale * bird.build.headSize;
  const middle = bird.onHead(...at);
  for (let i = 0; i < count; i++) {
    // Even places on a dome.
    const high = 1 - (i + 0.5) / count;
    const turn = i * 2.39996 + rng.range(-0.2, 0.2);
    const wide = Math.sqrt(1 - high * high);
    const out = vec(Math.cos(turn) * wide, 0.25 + high * 0.9, Math.sin(turn) * wide).normalize();
    const side = vec(Math.cos(turn), 0, Math.sin(turn));
    const root = middle.clone().addScaledVector(side, wide * 0.045 * unit).add(vec(0, high * 0.02 * unit, 0));
    const long = mix(0.1, 0.17, size) * rng.range(0.85, 1.1) * unit * mix(1, front, smooth(-0.1, 0.6, Math.cos(turn) * wide));
    const path: V3[] = [];
    const normals: V3[] = [];
    const bends = detail === 1 ? 5 : 3;
    for (let k = 0; k <= bends; k++) {
      const t = k / bends;
      path.push(root.clone().addScaledVector(out, long * t).addScaledVector(side, long * 0.35 * t * t).add(vec(0, -long * (0.35 + 0.5 * wide) * t * t, 0)));
      normals.push(out.clone().add(vec(0, 0.4 * (1 - t), 0)).addScaledVector(side, t * 0.6).normalize());
    }
    feather(skin, path, normals, { kind: "contour", width: 0.042 * unit * (detail === 1 ? 1 : detail < 0.5 ? 2.8 : 1.8), arch: 0.12, tint, tile }, rng);
  }
}
