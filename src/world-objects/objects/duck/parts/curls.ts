import { type V3, vec } from "../../../kit/animal.ts";
import { type Bird, feather } from "../../../kit/bird.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

/** The curled feathers of a drake: from the middle of the rump they go back and roll up and forwards. */
export function addCurls(skin: Skin, bird: Bird, { size, tint, hold, detail, tile }: { size: number; tint: Tint; hold: Hold; detail: number; tile: number }, rng: Rng): void {
  if (size < 0.05) return;
  const { scale, species: { tail } } = bird;
  skin.follow = () => hold;
  const count = detail < 1 ? 1 : 4;
  const bends = Math.max(Math.round(16 * detail), 5);
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const long = (0.34 - 0.035 * i) * (0.5 + 0.5 * size) * scale;
    const point = bird.onTrunk(tail.at[0] + 0.02, tail.at[1] + (detail < 1 ? 0.12 : 0.05) + 0.012 * i, detail < 1 ? 0 : side * (0.014 + 0.012 * i));
    const [path, normals]: [V3[], V3[]] = [[], []];
    for (let k = 0; k <= bends; k++) {
      const t = k / bends;
      const angle = tail.angle + 0.15 + (3.2 + 1.7 * size) * t ** 1.5;
      path.push(point.clone());
      normals.push(vec(-Math.sin(angle), -Math.cos(angle), side * 0.25).normalize().negate());
      point.add(vec(-Math.cos(angle), Math.sin(angle), side * 0.12 * t).normalize().multiplyScalar(long / bends));
    }
    const shade = rng.range(0.9, 1.1);
    feather(skin, path, normals, { kind: "tail", width: 0.055 * scale * (detail < 1 ? 1.3 : 1), arch: 0.1, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, sky: 0.3 }, rng);
  }
}
