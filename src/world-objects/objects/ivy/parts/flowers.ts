import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Runner } from "./grow.ts";
import type { Mass } from "./mass.ts";
import { axesAt, clamp, mix, roomAt, type Site, type Spot } from "./place.ts";

export interface FlowerOptions {
  count: number;
  /** Width of one open flower. */
  size: number;
  /** 0 is one open bloom, 1 a long hanging cluster. */
  cluster: number;
  bare: number;
  mass: Mass;
  fine: boolean;
  stalk: Tint;
}

const shade = (value: number): Tint => [value, value, value];

/** A filled flower: rings of petals that stand up more towards the middle. */
function addBloom(skin: Skin, at: MATHS.Vector3, facing: MATHS.Vector3, { size, fine }: Pick<FlowerOptions, "size" | "fine">, rng: Rng): void {
  const open = rng.range(0.35, 1);
  const z = facing.clone().normalize();
  const x = new MATHS.Vector3(z.z, 0, -z.x).normalize();
  const y = z.clone().cross(x);
  const rings = fine ? [[0.5, 0.02, 5], [0.34, 0.11, 5], [0.18, 0.17, 4]] as const : [[0.5, 0.04, 5]] as const;
  const [turn, light] = [rng.range(0, 6), rng.range(0.86, 1.1)];
  const point = (angle: number, r: number, up: number) => at.clone().addScaledVector(x, Math.cos(angle) * r * size).addScaledVector(y, Math.sin(angle) * r * size).addScaledVector(z, up * size);
  rings.forEach(([radius, lift, petals], ring) => {
    const middle = { at: point(0, 0, lift * 0.55 - 0.06), uv: [0, 0] as const };
    for (let i = 0; i < petals; i++) {
      const angle = turn + ring * 0.7 + (i / petals) * Math.PI * 2;
      const wide = (Math.PI / petals) * 1.16;
      const reach = radius * rng.range(0.9, 1.08);
      const up = lift + (1 - open) * reach * 0.6 + rng.range(-0.02, 0.03);
      const corner = (a: number, r: number, h: number) => ({ at: point(a, r, h), uv: [Math.cos(a) * r * size, Math.sin(a) * r * size] as const, normal: z.clone().addScaledVector(x, Math.cos(a) * 0.75).addScaledVector(y, Math.sin(a) * 0.75).normalize() });
      const rim = [corner(angle - wide, reach * 0.8, up + 0.015), corner(angle - wide * 0.35, reach, up - 0.03), corner(angle + wide * 0.45, reach * 0.98, up - 0.035), corner(angle + wide, reach * 0.78, up - 0.015)];
      const tone = light * (1 - ring * 0.1);
      for (let k = 0; k < 3; k++) {
        const [a, b] = [rim[k]!, rim[k + 1]!];
        skin.triangle([middle.at, a.at, b.at], [middle.uv, a.uv, b.uv], { normals: [z, a.normal, b.normal], tints: [shade(tone * 0.62), shade(tone), shade(tone)] });
      }
    }
  });
}

/** A cluster that hangs from its stalk: full at the top, with closed buds at the tip. */
function addCluster({ skin, bark }: { skin: Skin; bark: Skin }, { from, away, long, wide }: { from: MATHS.Vector3; away: MATHS.Vector3; long: number; wide: number }, options: FlowerOptions, rng: Rng): void {
  const size = options.size * 0.62;
  const rows = options.fine ? 6 : 3;
  const [swing, turn] = [rng.range(-0.12, 0.12), rng.range(0, 6)];
  const across = new MATHS.Vector3(away.z, 0, -away.x);
  const axis = (t: number) => from.clone().addScaledVector(away, 0.02 + wide * 0.6 * Math.min(t * 5, 1)).addScaledVector(across, swing * long * t * t).add(new MATHS.Vector3(0, -long * t, 0));
  const outline = (t: number) => wide * 0.5 * Math.min(0.35 + t * 5.5, 1) * (1 - 0.86 * t ** 1.5);
  const path = Array.from({ length: rows + 1 }, (_, i) => axis(0.05 + (0.95 * i) / rows));
  const light = rng.range(0.88, 1.08);
  skin.tube(path, (t) => outline(t) * 0.66, { sides: options.fine ? 6 : 4, ends: [true, true], shape: (t, angle) => 1 + 0.3 * Math.sin(angle * 3 + t * 19 + turn), tint: (_, t) => shade(light * mix(1.02, 0.6, t ** 1.6)), shift: [rng.range(0, 1), rng.range(0, 1)] });
  if (!options.fine) return;
  bark.tube([from.clone().addScaledVector(away, -0.02), axis(0.02), axis(0.14)], 0.0022, { sides: 3, ends: [false, false], tint: () => options.stalk });
  const florets = Math.round(clamp((long / size) * 3.6, 6, 20));
  for (let i = 0; i < florets; i++) {
    const t = 0.05 + (0.9 * (i + rng.range(0, 0.8))) / florets;
    const angle = i * 2.4 + turn;
    const out = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(away, Math.sin(angle));
    const base = axis(t).addScaledVector(out, outline(t) * 0.55);
    const s = size * mix(1.3, 0.55, t);
    const side = new MATHS.Vector3(-out.z, 0, out.x);
    const tone = shade(light * mix(rng.range(1.05, 1.5), 0.75, t ** 2));
    // Two petals that meet in a fold: the upper one stands, the lower one hangs.
    const tip = base.clone().addScaledVector(out, s * 0.62).add(new MATHS.Vector3(0, -s * 0.28, 0));
    const corners = [base.clone().addScaledVector(side, s * 0.42).add(new MATHS.Vector3(0, s * 0.28, 0)), base.clone().addScaledVector(side, -s * 0.42).add(new MATHS.Vector3(0, s * 0.24, 0))] as const;
    skin.triangle([corners[0], corners[1], tip], [[0, 0], [s * 0.84, 0], [s * 0.42, s * 0.8]], { tints: [tone, tone, shade(tone[0] * 0.85)] });
    const low = base.clone().add(new MATHS.Vector3(0, -s * 0.55, 0));
    skin.triangle([base.clone().addScaledVector(side, s * 0.34), tip, low], [[0, 0], [s * 0.7, 0], [s * 0.35, s * 0.6]], { tints: [shade(tone[0] * 0.8), tone, tone] });
  }
}

/** The emptiest of a few places where a flower has room to open or a cluster to hang. */
function placeFor(site: Site, homes: readonly Runner[], used: readonly [number, number][], options: FlowerOptions & { long: number }, rng: Rng): (Spot & { gap: number }) | null {
  const { mass, size, long, fine } = options;
  const single = long === 0;
  const low = Math.max(options.bare, single ? size : long * 1.1 + 0.04);
  let best: (Spot & { gap: number }) | null = null;
  for (let j = 0; j < 7; j++) {
    const { points, kind } = rng.pick(homes);
    const at = points[rng.int(1, points.length - 1)]!;
    const [x, y] = [clamp(at.s + rng.range(-0.1, 0.1), site.left + 0.03, site.right - 0.03), at.h + rng.range(-0.08, 0.08)];
    // Outside the leaves, a flower sits on the runner itself.
    const held = kind !== "free" && mass.inside(x, y) > 0.02;
    if (!held && !fine) continue;
    const [s, h] = held ? [x, y] : [at.s, at.h];
    if (h < low || h > site.top - 0.01 || (!single && h > site.height)) continue;
    if ([0, long / 2, long].some((below) => roomAt(site, s, h - below) < size)) continue;
    const gap = Math.min(...used.map(([a, b]) => Math.hypot(a - s, (b - h) * (single ? 1 : 0.6))), 1) * (single ? 1 : rng.range(0.7, 1));
    if (gap > (best?.gap ?? 0)) best = { s, h, out: held ? mass.depth(s, h) : at.out, gap };
  }
  return best;
}

export function addFlowers(site: Site, runners: readonly Runner[], options: FlowerOptions, rng: Rng, skin: Skin, bark: Skin): void {
  if (runners.length === 0) return;
  const { size, fine, stalk } = options;
  const single = options.cluster < 0.22;
  const long = single ? 0 : options.cluster * 0.42 * clamp(site.height / 2.2, 0.35, 1.15);
  const apart = Math.max(size * 1.3, long * 0.5);
  const used: [number, number][] = [];
  for (let i = 0; i < options.count; i++) {
    const best = placeFor(site, runners, used, { ...options, long }, rng);
    if (!best || best.gap < apart * 0.55) continue;
    used.push([best.s, best.h]);
    const { away, up, side, at } = axesAt(site, { ...best, out: best.out + (single ? size * 0.3 : 0.005) });
    if (!single) {
      addCluster({ skin, bark }, { from: at, away, long: long * rng.range(0.6, 1.15), wide: clamp(long * 0.42, size * 1.2, 0.17) }, options, rng);
      continue;
    }
    const facing = away.clone().addScaledVector(up, rng.range(-0.1, 0.6)).addScaledVector(side, rng.range(-0.5, 0.5));
    addBloom(skin, at, facing, { size: size * rng.range(0.6, 1.12), fine }, rng);
    if (fine) bark.tube([at.clone().addScaledVector(away, -size * 0.5).addScaledVector(up, -size * 0.2), at], Math.min(0.002, size * 0.06), { sides: 3, ends: [false, false], tint: () => stalk });
  }
}
