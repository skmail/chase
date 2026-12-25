import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { addSheet } from "./blade.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, pointAt, wayAt, type Shoot, type V } from "./growth.ts";

export interface BlossomSkins {
  petals: Skin;
  green: Skin;
}
export interface BlossomOptions {
  /** Radius of one open flower in metres. */
  radius: number;
  fine: boolean;
  /** One of many: a simple form without a middle. */
  small: boolean;
  /** Turns the petal colour into the colour of the middle. */
  middle: Tint;
}

function axesOf(way: V): [V, V] {
  const x = new MATHS.Vector3(0, 1, 0).cross(way);
  if (x.lengthSq() < 1e-3) x.set(1, 0, 0).addScaledVector(way, -way.x);
  x.normalize();
  return [x, way.clone().cross(x).normalize()];
}

/** One flower: petals that leave the middle and bend up into a cup or lie flat. */
function addFlower({ petals: skin, green }: BlossomSkins, g: Genes, at: V, way: V, { radius, fine, middle, small }: BlossomOptions, rng: Rng): void {
  const [x, y] = axesOf(way);
  const count = small ? Math.min(g.petals, fine ? 5 : 4) : fine ? g.petals : Math.min(g.petals, 9);
  const disc = radius * clamp(g.disc, 0.08, 0.7);
  const steps = small ? 2 : fine ? 4 : 2;
  const start = small ? radius * 0.05 : disc * 0.72;
  const wide = Math.max(g.petalWidth, small ? 0.4 : (2.2 / count) * (fine ? 0.6 : 1)) * radius;
  for (let i = 0; i < count; i++) {
    const turn = ((i + rng.range(-0.12, 0.12)) / count) * Math.PI * 2;
    const out = x.clone().multiplyScalar(Math.cos(turn)).addScaledVector(y, Math.sin(turn));
    const side = way.clone().cross(out).normalize();
    // Every second petal lies a little further back.
    const back = (i % 2) * 0.16 + rng.range(-0.05, 0.05);
    const long = (radius - start) * rng.range(0.9, 1.08) * (1 + g.bell * 0.9);
    const p = at.clone().addScaledVector(out, start).addScaledVector(way, radius * (0.03 - (i % 2) * 0.025));
    const light = rng.range(0.86, 1.1);
    const [grid, uvs, tints]: [V[][], [number, number][][], Tint[][]] = [[], [], []];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const half = (wide / 2) * (t < 0.55 ? lerp(0.4, 1, Math.sin((t / 0.55) * 1.57)) : Math.sqrt(Math.max(1 - ((t - 0.55) / 0.45) ** 2, 0)) * 0.94 + 0.06 * (1 - t));
      const open = lerp(lerp(1.25, 1.75, t), lerp(1.3, -0.42, Math.min(t * 1.7, 1) ** 0.8), g.bell) + back + g.thirst * t;
      const normal = way.clone().multiplyScalar(Math.sin(open)).addScaledVector(out, -Math.cos(open));
      const cup = normal.multiplyScalar(half * 0.3);
      grid.push([p.clone().addScaledVector(side, -half).add(cup), p.clone().addScaledVector(side, half).add(cup)]);
      uvs.push([[-half, t * long], [half, t * long]]);
      const shade = light * lerp(0.78, 1.06, t);
      tints.push([[shade, shade, shade], [shade, shade, shade]]);
      p.addScaledVector(out, (Math.sin(open) * long) / steps).addScaledVector(way, (Math.cos(open) * long) / steps);
    }
    addSheet(skin, grid.map((row) => [row[1]!, row[0]!]), uvs.map((row) => [row[1]!, row[0]!]), tints, [], false);
  }
  if (small) return;
  const sides = fine ? 12 : 6;
  const dome = [[0.5, -0.12], [1, 0.02], [0.86, 0.16], [0.45, 0.24], [0.12, 0.25]].map(([r, d]): [number, number] => [r! * disc, d! * disc]);
  skin.lathe(at, way, dome, { sides, crease: 70, tint: (_, t) => [middle[0] * (1.15 - 0.35 * t), middle[1] * (1.15 - 0.35 * t), middle[2] * (1.15 - 0.35 * t)] });
  const cup = [[0.12, -0.42], [0.62, -0.24], [0.95, -0.05]].map(([r, d]): [number, number] => [r! * Math.max(disc * 0.9, radius * 0.14), d! * Math.max(disc, radius * 0.25)]);
  green.lathe(at, way, cup, { sides: fine ? 9 : 5, crease: 70 });
}

/** At low detail a spike or a ball of flowers is one lumpy body. */
function addMass(skin: Skin, path: V[], radius: number, rng: Rng): void {
  const phase = rng.range(0, 6);
  skin.tube(path, (t) => radius * (0.35 + 0.75 * Math.sin(Math.PI * clamp(t * 0.85 + 0.12, 0, 1))), { sides: 5, shape: (t, angle) => 1 + 0.16 * Math.sin(angle * 2 + t * 9 + phase) });
}

export function addBlossoms(scapes: readonly Shoot[], g: Genes, options: Omit<BlossomOptions, "small">, rng: Rng, skins: BlossomSkins): void {
  const { radius, fine } = options;
  const many = g.cluster * scapes.length > (g.flowerSize < 0.07 ? 2 : 7);
  const cluster = many ? Math.max(1, Math.min(g.cluster, Math.floor((fine ? 130 : 40) / scapes.length))) : g.cluster;
  scapes.forEach(({ path, radius: thickness }, i) => {
    const own = rng.fork(`flower ${i}`);
    const end = pointAt(path, 1);
    if (cluster === 1) {
      addFlower(skins, g, end, wayAt(path, 1), { ...options, small: many }, own);
      return;
    }
    const long = lerp(0.12, 0.62, g.spike);
    if (!fine && g.cluster > 4) {
      const top = wayAt(path, 1);
      const reach = radius * lerp(2.2, 1.2, g.spike);
      addMass(skins.petals, [pointAt(path, 1 - long), pointAt(path, 1 - long / 2), end, end.clone().addScaledVector(top, reach)], reach, own);
      return;
    }
    // A full spike has a core of closed buds.
    if (many && g.spike > 0.5 && cluster > 4) addMass(skins.petals, [pointAt(path, 1 - long), pointAt(path, 1 - long / 2), pointAt(path, 0.98), end.clone().addScaledVector(wayAt(path, 1), radius * 0.7)], Math.max(radius * 0.45, thickness * 1.3), own);
    for (let k = 0; k < cluster; k++) {
      const q = cluster === 1 ? 0 : k / (cluster - 1);
      const from = pointAt(path, 1 - q * long);
      const way = wayAt(path, 1 - q * long);
      const [x, y] = axesOf(way);
      const turn = k * 2.4 + own.range(-0.3, 0.3);
      const spread = lerp(0.15 + q * 1.25, 0.25 + Math.min(q * 4, 1) * 0.75, g.spike);
      const heading = way.clone().multiplyScalar(Math.cos(spread)).addScaledVector(x, Math.cos(turn) * Math.sin(spread)).addScaledVector(y, Math.sin(turn) * Math.sin(spread)).normalize();
      const reach = radius * lerp(2.6, 0.35, g.spike);
      const at = from.clone().addScaledVector(heading, reach);
      if (reach > thickness * 1.5) skins.green.tube([from, at.clone().addScaledVector(heading, radius * 0.05)], thickness * 0.5, { sides: 3, ends: [false, false] });
      addFlower(skins, g, at, heading, { ...options, radius: radius * (1 - q * 0.12) * own.range(0.9, 1.1), small: many }, own.fork(`${k}`));
    }
  });
}
