import { mix, type V3, vec } from "../animal/skin.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { legBone } from "./bones.ts";
import { feather, type FeatherKind } from "./feathers.ts";
import type { Bird } from "./species.ts";

/** Loose feathers on the thigh, over the joint where the bare leg begins. */
export function addThighs(skin: Skin, bird: Bird, { tint, kind, fluff, size, tile, long: share = 1, hem }: { tint: Tint; kind: FeatherKind; fluff: number; size: number; tile: number; /** Against the length on a hen. */ long?: number; /** Without the first rows, for a coat that is only drawn. */ hem?: boolean }, rng: Rng): void {
  for (const [s, { sections }] of bird.legs.entries()) {
    const shin = legBone(s) + 1;
    const bends = hem || bird.species.wing.flies ? 2 : 3;
    skin.follow = () => [[shin, 1]];
    const rows = 7;
    for (let r = hem ? 2 : 0; r < rows; r++) {
      const at = (r / (rows - 1)) * (sections.length - 1.4);
      const [i, t] = [Math.floor(at), at - Math.floor(at)];
      const [a, b] = [sections[i]!, sections[Math.min(i + 1, sections.length - 1)]!];
      const [wide, deep] = [mix(a.half, b.half, t), mix(a.front, b.front, t)];
      const middle = a.at.clone().lerp(b.at, t);
      const count = hem ? 11 - r : 15 - r;
      for (let c = 0; c < count; c++) {
        const angle = ((c + rng.range(-0.3, 0.3)) / count) * Math.PI * 2;
        const out = a.fore.clone().multiplyScalar(Math.cos(angle) * deep).addScaledVector(a.side, Math.sin(angle) * wide);
        const root = middle.clone().add(out.clone().multiplyScalar(0.8));
        const normal = out.normalize();
        const long = mix(0.115, 0.075, r / rows) * (1 + fluff * 0.35) * (kind === "down" ? 0.7 : 1) * bird.scale * share * rng.range(0.85, 1.1);
        const way = b.at.clone().sub(a.at).normalize().add(vec(0, -0.7, 0)).normalize();
        const floor = rng.range(0.01, 0.05) * bird.scale;
        const path: V3[] = [];
        for (let k = 0; k <= bends; k++) {
          const p = root.clone().addScaledVector(way, long * (k / bends)).addScaledVector(normal, long * (0.02 + 0.1 * (k / bends) ** 2 - 0.12 * (k / bends) * (r / rows)));
          path.push(p.setY(Math.max(p.y, floor)));
        }
        feather(skin, path, path.map(() => normal), { kind, width: 0.07 * size * bird.scale, arch: 0.1, tint, tile }, rng);
      }
    }
  }
}
