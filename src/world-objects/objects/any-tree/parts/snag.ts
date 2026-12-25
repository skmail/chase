import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { framesOf, type Skin, type Tint } from "../../../kit/shape.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, type Limb } from "./growth.ts";
import type { Dead } from "./wither.ts";

const smooth = (a: number, b: number, value: number) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** A trunk as a surface that one can ask for any point of. */
class Trunk {
  readonly length: number;
  readonly radius: number;
  /** Radius of the upper end. */
  readonly top: number;
  private readonly frames;
  private readonly radii: readonly number[];

  constructor({ path, radii }: Limb) {
    this.frames = framesOf(path, new MATHS.Vector3(1, 0, 0.01));
    this.radii = radii;
    this.radius = radii[0]!;
    this.top = radii.at(-1)!;
    this.length = path.reduce((sum, p, i) => sum + (i ? p.distanceTo(path[i - 1]!) : 0), 0);
  }

  /** `s` from 0 to 1 along the trunk, and further in a straight line. */
  at(s: number, turn: number, factor: number): MATHS.Vector3 {
    const { frames, radii } = this;
    const t = clamp(s, 0, 1);
    const i = clamp(frames.findIndex((frame) => frame.t >= t) - 1, 0, frames.length - 2);
    const [a, b] = [frames[i]!, frames[i + 1]!];
    const mix = clamp((t - a.t) / (b.t - a.t || 1), 0, 1);
    const reach = lerp(radii[i]!, radii[i + 1]!, mix) * factor;
    const mixed = (one: MATHS.Vector3, other: MATHS.Vector3) => one.clone().lerp(other, mix);
    return mixed(a.at, b.at)
      .addScaledVector(mixed(a.along, b.along), (s - t) * this.length)
      .addScaledVector(mixed(a.side, b.side), Math.cos(turn) * reach)
      .addScaledVector(mixed(a.up, b.up), Math.sin(turn) * reach);
  }
}

/** What all parts of a dead tree need: its settings, where they go, and how fine they are (1 is all corners). */
export interface Work {
  g: Genes;
  bark: Skin;
  wood: Skin;
  share: number;
}

/** The trunk with its hollow, its broken end with splinters, and the bark that hangs off it. */
export function addTrunk(limb: Limb, isBroken: boolean, { g, bark, wood, share }: Work, rng: Rng): void {
  const trunk = new Trunk(limb);
  const { length, radius } = trunk;
  const columns = Math.max(Math.round(34 * share), 10);
  const phases = Array.from({ length: 4 }, () => rng.range(0, 6.3));
  // The columns stand closer where the hollow is.
  const turns = Array.from({ length: columns }, (_, c) => ((c / columns) * 2 - 1) * Math.PI).map((u) => u + Math.sin(u) * -0.5 * g.hollow);
  // To the front, a little to one side.
  const face = rng.range(-0.5, 0.5);
  /** Near the ground the trunk spreads into the roots. */
  const lobes = (turn: number) => Math.max(Math.sin(turn * 5 + phases[2]! + 0.7 * Math.sin(turn + phases[3]!)), -0.45);
  const lumps = (turn: number, s: number) => 1 + 0.17 * lobes(turn) * Math.exp((-Math.max(s, 0) * length) / (radius * 0.9)) + 0.035 * Math.sin(turn * 3 + phases[0]! + s * 5) + 0.025 * Math.sin(turn * 5 + phases[1]! - s * 9);

  // A thin end breaks with short splinters.
  const tear = clamp((trunk.top * lerp(0.7, 4.4, g.splinters)) / length, 0.01, 0.36);
  /** Up to here the bark is whole all around. */
  const level = isBroken ? 1 - tear * 1.6 : 1;
  const half = clamp((radius * lerp(0.5, 1.9, g.hollow)) / length, 0.02, Math.min(level * 0.3, 0.2));
  const hole = clamp((radius * 3.2) / length, half * 1.42 + 0.01, level - half * 1.42);
  /** Bark swells around the hollow, and rot goes deep inside. */
  const pit = (s: number, turn: number) => {
    if (g.hollow < 0.01) return { deep: 0, lip: 0 };
    const wide = lerp(0.22, 0.62, g.hollow) * (1 + 0.16 * Math.sin(s * length * 6 + phases[2]!));
    const away = Math.hypot((s - hole) / half, turn / wide);
    return { deep: 1 - smooth(0.7, 1.06, away), lip: Math.exp(-(((away - 1.2) / 0.22) ** 2)) };
  };
  const outer = (s: number, turn: number, thin = 0) => {
    const { deep, lip } = pit(s, turn);
    return trunk.at(s, turn + face, (lumps(turn, s) + lip * 0.07 * Math.min(g.hollow * 4, 1)) * (1 - deep * lerp(0.35, 0.74, g.hollow)) - thin);
  };
  const dark = (s: number, turn: number): Tint => {
    const shade = 1 - pit(s, turn).deep * 0.72;
    return [shade, shade * 0.98, shade * 0.95];
  };

  const ends = turns.map((turn, c) => (isBroken ? 1 - tear * (0.5 + 0.35 * Math.sin(turn + phases[3]!) + 0.15 * Math.sin(turn * 3 + phases[0]!)) + tear * 0.55 * (c % 2 ? 1 : 0) * rng.range(0.15, 1) ** 1.6 : 1));
  const barks = turns.map((turn, c) => (isBroken ? Math.min(1 - tear * (1 + 0.3 * Math.sin(turn * 2 + phases[1]!) + 0.17 * Math.sin(turn * 7 + phases[2]!) + rng.range(0, 0.07)), ends[c]! - tear * 0.32) : 1));
  const rows = [...new Set([...Array.from({ length: Math.max(Math.round(20 * share), 7) }, (_, i) => (i / (Math.max(Math.round(20 * share), 7) - 1)) ** 1.25), ...(g.hollow < 0.01 ? [] : Array.from({ length: Math.max(Math.round(13 * share), 6) }, (_, i, all = Math.max(Math.round(13 * share), 6)) => hole + half * 1.4 * ((i / (all - 1)) * 2 - 1)))])].sort((a, b) => a - b).filter((s, i, all) => i === 0 || s - all[i - 1]! > 0.004);
  // Below the splinters the rows are level, and above they follow the edge of the bark.
  const climb = (s: number, end: number) => (s <= level * 0.98 ? s : level * 0.98 + ((s - level * 0.98) / (1 - level * 0.98)) * (end - level * 0.98));
  const rings = rows.map((s) => turns.map((turn, c) => outer(climb(s, barks[c]!), turn)));
  const shades = rows.map((s) => turns.map((turn, c) => dark(climb(s, barks[c]!), turn)));
  const tints = new Map(rings.flatMap((ring, r) => ring.map((p, c) => [p, shades[r]![c]!] as const)));
  const isLoose = g.rootsOut > 0.01 || g.fallen > 0.01;
  const foot = isLoose ? [[-0.34, 0.5], [-0.2, 0.86]].map(([down, wide]) => turns.map((turn) => trunk.at((down! * radius) / length, turn + face, wide! * lumps(turn, 0)))) : [];
  const lip = isBroken ? [turns.map((turn, c) => outer(barks[c]! + 0.003 / length, turn, 0.1))] : [turns.map((turn) => trunk.at(1 + (radius * 0.12) / length, turn + face, 0.55)), turns.map((turn) => trunk.at(1 + (radius * 0.2) / length, turn + face, 0.12))];
  bark.loft([...foot, ...rings, ...lip], { crease: 70, ends: [true, !isBroken], tint: (p) => tints.get(p as MATHS.Vector3) ?? [0.9, 0.9, 0.9], shift: [rng.range(0, 1), rng.range(0, 1)] });
  if (isBroken) addBreak({ trunk, turns: turns.map((turn) => turn + face), ends, barks, tear, floor: g.hollow < 0.01 ? level - tear * 0.4 : hole + half * 1.1, shape: (turn, s) => lumps(turn - face, s) }, g, wood, rng.fork("wood"));
  addFlaps(trunk, g, bark, Math.round(g.bared * (1 - g.bared * 0.6) * 22 * share), rng.fork("flaps"));
}

interface Break {
  trunk: Trunk;
  turns: number[];
  ends: number[];
  barks: number[];
  tear: number;
  floor: number;
  shape: (turn: number, s: number) => number;
}

/** Wood that stands out of the bark, torn into splinters, and goes down inside where the heart is rotten. */
function addBreak({ trunk, turns, ends, barks, tear, floor, shape }: Break, g: Genes, wood: Skin, rng: Rng): void {
  const wall = lerp(0.62, 0.8, g.hollow);
  const deep = lerp(tear * 0.55, tear * 1.6 + 0.04, g.hollow);
  const inside = Math.max(Math.min(...ends) - deep, floor);
  const ring = (s: (c: number) => number, factor: number) => turns.map((turn, c) => trunk.at(s(c), turn, factor * shape(turn, s(c))));
  const rings = [
    ring((c) => barks[c]! - tear * 0.12, 0.93), ring((c) => lerp(barks[c]!, ends[c]!, 0.5), 0.925), ring((c) => ends[c]!, 0.87),
    ring((c) => lerp(ends[c]!, inside, 0.35), wall), ring((c) => lerp(ends[c]!, inside, 0.8), wall * 0.92), ring(() => inside, wall * 0.75),
  ];
  const rows = new Map(rings.flatMap((points, r) => points.map((p) => [p, r < 3 ? 1 : 1 - (r - 2) * 0.17] as const)));
  wood.loft(rings, { crease: 80, ends: [false, true], tint: (p) => { const light = rows.get(p as MATHS.Vector3) ?? 0.4; return [light, light, light]; }, shift: [rng.range(0, 1), 0] });
  const count = trunk.top < 0.012 ? 0 : Math.round(lerp(5, 15, g.splinters) * lerp(1, 0.4, g.hollow));
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`shard${i}`);
    const [turn, out] = [i * 2.4, wall * Math.sqrt((i + 0.6) / count) * 0.94];
    const top = 1 - tear * own.range(-0.45, 0.75);
    const base = inside - tear * 0.03;
    const lean = own.range(-0.12, 0.16);
    const path = [0, 0.4, 0.75, 1].map((t) => trunk.at(lerp(base, top, t), turn + t * lean, out + t * t * lean));
    const thick = trunk.top * own.range(0.06, 0.14);
    wood.tube(path, (t) => thick * (1 - 0.8 * t ** 1.5), { sides: 5, shape: (_, angle) => 0.6 + 0.4 * Math.abs(Math.cos(angle)), shift: [own.range(0, 1), own.range(0, 1)], crease: 50 });
  }
}

/** Long pieces of bark that came loose at one end and curl away from the trunk. */
function addFlaps(trunk: Trunk, g: Genes, bark: Skin, count: number, rng: Rng): void {
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`flap${i}`);
    const [turn, isHanging] = [i * 2.4 + own.range(-0.4, 0.4), own.chance(0.7)];
    const long = clamp((trunk.radius * own.range(1.6, 3.6)) / trunk.length, 0.03, 0.22);
    const start = own.range(0.16, 0.8 - g.snap * 0.15);
    const curl = own.range(0.3, 0.95);
    const path = Array.from({ length: 6 }, (_, k) => k / 5).map((t) => trunk.at(start + (isHanging ? -1 : 1) * long * t * (1 - t * curl * 0.35), turn + t * 0.12, 1.0 + curl * 0.75 * t ** 2.2));
    const wide = trunk.radius * own.range(0.28, 0.6);
    const middle = trunk.at(start, turn, 0);
    bark.bar(path, { width: (t) => wide * (1 - 0.55 * t * t), height: Math.min(trunk.radius * 0.05, 0.016), bevel: 0.003, up: path[0]!.clone().sub(middle).normalize(), shift: [own.range(0, 1), own.range(0, 1)] });
  }
}

/** Roots that the soil no longer covers: they carry a standing tree, or stand up as a plate behind a fallen one. */
export function addRoots(dead: Dead, foot: MATHS.Vector3, { g, bark, share }: Work, rng: Rng): void {
  if (g.rootsOut < 0.01) return;
  const { radius, lift, move } = dead;
  const strong = Math.min(g.rootsOut * 3, 1);
  const count = Math.round(lerp(7, 13, g.rootsOut) * Math.max(share, 0.6));
  const grow = (own: Rng, turn: number, size: number, start: MATHS.Vector3 | null) => {
    const reach = radius * lerp(1.3, 3.4, g.rootsOut) * size;
    const drop = lerp(lift + radius * 0.25, radius * own.range(-0.5, 1.5) * size, g.fallen);
    const swing = own.range(-0.5, 0.5);
    const phase = own.range(0, 6.3);
    return Array.from({ length: 8 }, (_, k) => {
      const t = k / 7;
      const way = turn + swing * t + 0.16 * Math.sin(t * 7 + phase);
      const out = start ? reach * t : radius * 0.45 + reach * t ** 0.9;
      const p = new MATHS.Vector3(Math.cos(way) * out, -drop * t ** 1.4 + 0.1 * radius * Math.sin(t * 5 + phase) * t, Math.sin(way) * out);
      return p.add(start ?? foot);
    });
  };
  const add = (path: MATHS.Vector3[], thick: number, sides: number, own: Rng) => {
    const placed = path.map((p) => p.clone().applyMatrix4(move));
    const under = placed.findIndex((p, k) => k > 1 && p.y < -radius * 0.25);
    const seen = under < 0 ? placed : placed.slice(0, under + 1);
    bark.tube(seen, (t) => thick * (1 - t * 0.86) ** 1.1 * (1 + 0.25 * Math.exp(-t * 9)), { sides, shape: (t, angle) => 1 + 0.09 * Math.cos(angle * 2 + t * 6), shift: [own.range(0, 1), own.range(0, 1)] });
    return seen.length === placed.length;
  };
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`root${i}`);
    const turn = (i / count) * Math.PI * 2 + own.range(-0.2, 0.2);
    const thick = radius * own.range(0.17, 0.34) * lerp(0.6, 1, strong);
    const path = grow(own, turn, own.range(0.65, 1.1), null);
    if (!add(path, thick, 8, own) && g.fallen < 0.5) continue;
    for (let k = 0; k < 2; k++) {
      const at = path[3 + k * 2]!;
      const next = grow(own.fork(`side${k}`), turn + (k ? -0.75 : 0.7), own.range(0.25, 0.5), at);
      if (at.clone().applyMatrix4(move).y > 0) add(next, thick * lerp(0.5, 0.32, k), 5, own);
    }
  }
}

const SIDES = [0, 8, 5, 4];
const STEPS = [0, 7, 4, 3];

/** Branches with closed ends. A broken one ends in a slanting splinter. */
export function addLimbs({ limbs, broken }: Dead, { bark, wood, share }: Work, rng: Rng): void {
  for (const limb of limbs) {
    if (limb.order === 0) continue;
    const rank = limb.order < 0 ? 1 : Math.min(limb.order, 3);
    const steps = Math.min(Math.max(Math.round(STEPS[rank]! * share), 2), limb.path.length);
    const picks = Array.from({ length: steps }, (_, k) => Math.round((k / (steps - 1)) * (limb.path.length - 1)));
    const path = picks.map((i) => limb.path[i]!);
    const radii = picks.map((i) => limb.radii[i]!);
    const sides = Math.max(Math.round(SIDES[rank]! * share), 3);
    const at = (t: number) => {
      const i = clamp(t * (steps - 1), 0, steps - 1.0001);
      return lerp(radii[Math.floor(i)]!, radii[Math.floor(i) + 1]!, i % 1);
    };
    bark.tube(path, at, { sides, shift: [rng.range(0, 1), rng.range(0, 1)] });
    if (!broken.has(limb) || radii.at(-1)! < 0.008) continue;
    const [end, thick] = [path.at(-1)!, radii.at(-1)!];
    const along = end.clone().sub(path.at(-2)!).normalize();
    const side = new MATHS.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).multiplyScalar(thick * 0.5);
    wood.tube([end.clone().addScaledVector(along, -thick * 0.5), end.clone().addScaledVector(along, thick * 0.9), end.clone().addScaledVector(along, thick * rng.range(3.5, 6.5)).add(side)], (t) => thick * (0.86 - 0.56 * t), { sides: Math.max(sides, 5) });
  }
}
