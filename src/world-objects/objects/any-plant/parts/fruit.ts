import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, type V } from "./growth.ts";

export interface FruitOptions {
  radius: number;
  fine: boolean;
  /** How far under the ground a fruit may hang, in metres. */
  depth: number;
  stalk: number;
  /** Turns the ripe colour into green. */
  unripe: Tint;
}

/** Fruit that hangs from its stalk with a green star on top: round, flat, or long and pointed. */
export function addFruit(hangers: readonly V[][], g: Genes, { radius, fine, depth, stalk, unripe }: FruitOptions, rng: Rng, skins: { fruit: Skin; green: Skin }): void {
  const crowded = hangers.length > 12;
  const sides = fine ? (crowded ? 6 : 8) : 5;
  const rows = fine ? (crowded ? 4 : 5) : 3;
  hangers.forEach((path, i) => {
    const own = rng.fork(`fruit ${i}`);
    const end = path.at(-1)!;
    const wanted = radius * own.range(0.72, 1.08);
    const size = wanted * Math.min(1, Math.max(end.y + depth, depth * 0.3) / (wanted * 2 * g.fruitLong));
    const long = size * 2 * g.fruitLong;
    const way = new MATHS.Vector3(own.range(-0.2, 0.2), -1, own.range(-0.2, 0.2)).normalize();
    const taper = clamp((g.fruitLong - 1.1) / 1.6, 0, 1);
    const green = own.chance(0.3) ? own.range(0.5, 1) : own.range(0, 0.12);
    skins.green.tube(fine ? [path[0]!, path[1]!, end] : [path[0]!, end], Math.min(stalk, size * 0.16), { sides: 3, ends: [false, false] });
    const profile = Array.from({ length: rows + 1 }, (_, k): [number, number] => {
      const s = lerp(0.03, 0.985, k / rows);
      const round = Math.sin(Math.PI * s) ** lerp(0.62, 0.45, taper);
      return [size * round * lerp(1, 1.15 - s * 0.95, taper), long * (s - 0.03)];
    });
    const ribs = own.range(0.02, 0.05);
    skins.fruit.lathe(end, way, profile, {
      sides, crease: 80, shape: (_, angle) => 1 + ribs * Math.cos(angle * 2 + 1) * (0.4 + 0.6 * taper), shift: [own.range(0, 0.1), own.range(0, 0.1)],
      tint: (_, t) => {
        const share = clamp(green + (0.25 - t) * 0.12, 0, 1);
        return [lerp(1, unripe[0], share), lerp(1, unripe[1], share), lerp(1, unripe[2], share)];
      },
    });
    if (fine) addStar(skins.green, end, way, size, 5, own);
  });
}

function addStar(skin: Skin, at: V, way: V, size: number, points: number, rng: Rng): void {
  const x = new MATHS.Vector3(1, 0, 0).addScaledVector(way, -way.x).normalize();
  const y = way.clone().cross(x);
  const top = at.clone().addScaledVector(way, -size * 0.1);
  for (let i = 0; i < points; i++) {
    const turn = ((i + rng.range(-0.15, 0.15)) / points) * Math.PI * 2;
    const direction = (angle: number, reach: number, drop: number) => at.clone().addScaledVector(x, Math.cos(angle) * reach).addScaledVector(y, Math.sin(angle) * reach).addScaledVector(way, drop);
    const [a, b, tip] = [direction(turn - 0.42, size * 0.3, -size * 0.06), direction(turn + 0.42, size * 0.3, -size * 0.06), direction(turn, size * rng.range(0.75, 0.95), -size * rng.range(0.02, 0.2))];
    // Both sides, because the green parts show only their front.
    const uvs = [[0, 0], [0, size * 0.35], [size * 0.8, size * 0.17]] as const;
    skin.triangle([top, b, a], [uvs[0], uvs[1], [size * 0.3, 0]]);
    skin.triangle([a, b, tip], uvs);
    skin.triangle([b, a, tip], uvs);
  }
}
