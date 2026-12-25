import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Runner } from "./grow.ts";
import type { Mass } from "./mass.ts";
import { axesAt, clamp, mix, place, roomAt, type Site, type Spot } from "./place.ts";

/** The form of one leaf. `half` is half its width for a length of 1. */
export interface LeafForm {
  half: number;
  lobes: number;
  heart: number;
}
export function leafForm(long: number, lobes: number, heart: number): LeafForm {
  return { half: mix(0.56, 0.17, long), lobes: lobes * (1 - long * 0.7), heart };
}
/** One half of the outline from the stalk to the tip, [across, along]. */
export function halfOutline({ half, lobes, heart }: LeafForm): [number, number][] {
  return [
    [half * mix(0.45, 0.62, heart), mix(0.1, -0.17, heart)],
    [half, mix(0.36, 0.3, heart) + lobes * 0.08],
    [half * mix(0.72, 0.36, lobes), mix(0.68, 0.56, lobes)],
  ];
}

export interface LeafLook {
  form: LeafForm;
  /** Length that the texture was drawn for. */
  drawn: number;
  /** Three points on each side instead of two. */
  full: boolean;
}

export interface LeafPlace {
  base: MATHS.Vector3;
  /** Points to the tip. */
  along: MATHS.Vector3;
  facing: MATHS.Vector3;
  length: number;
  fold: number;
  tint: Tint;
}

/** A leaf with a fold along its middle and a tip that hangs. `along` points to the tip, `facing` to the light. */
export function addLeaf(skin: Skin, { base, along, facing, length, fold, tint }: LeafPlace, { form, full, ...look }: LeafLook): void {
  const drawn = clamp(look.drawn, length * 0.68, length * 1.45);
  const y = along.clone().normalize();
  const z = facing.clone().addScaledVector(y, -facing.dot(y)).normalize();
  const x = y.clone().cross(z);
  const point = (a: number, b: number, c: number) => base.clone().addScaledVector(x, a * length).addScaledVector(y, b * length).addScaledVector(z, c * length);
  const outline = halfOutline(form);
  const sides = full ? outline : [[outline[1]![0], outline[1]![1] * 0.75] as [number, number], outline[2]!];
  const [foot, tip] = [point(0, 0, 0), point(0, 1, -0.14)];
  const normal = (a: number, b: number) => z.clone().addScaledVector(x, a * 0.8 - Math.sign(a) * fold * 0.8).addScaledVector(y, (b - 0.4) * 0.35).normalize();
  const dark: Tint = [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8];
  for (const side of [1, -1]) {
    const rim = sides.map(([a, b]) => ({ at: point(a * side, b, (a / form.half) * fold * form.half - b * b * 0.1), normal: normal(a * side, b), uv: [a * side * drawn, b * drawn] as const, tint }));
    const line = [{ at: foot, normal: normal(0.001 * side, 0), uv: [0, 0] as const, tint: dark }, ...rim, { at: tip, normal: normal(0.001 * side, 1), uv: [0, drawn] as const, tint }];
    for (let k = 1; k < line.length - 1; k++) {
      const face = side > 0 ? [line[0]!, line[k]!, line[k + 1]!] : [line[0]!, line[k + 1]!, line[k]!];
      const [a, b, c] = face as [typeof line[0], typeof line[0], typeof line[0]];
      skin.triangle([a.at, b.at, c.at], [a.uv, b.uv, c.uv], { normals: [a.normal, b.normal, c.normal], tints: [a.tint, b.tint, c.tint] });
    }
  }
}

/** A thin stalk, wide enough to be seen and as cheap as a leaf half. */
export function addStalk(skin: Skin, from: MATHS.Vector3, to: MATHS.Vector3, radius: number, tint: Tint, turn: number): void {
  if (from.distanceTo(to) < 0.004) return;
  skin.tube([from, to], (t) => radius * (1.35 - 0.7 * t), { sides: 3, ends: [false, false], up: new MATHS.Vector3(Math.cos(turn), Math.sin(turn * 1.7), Math.sin(turn)), tint: () => tint });
}

export interface LeafOptions {
  count: number;
  length: number;
  look: LeafLook;
  bare: number;
  mass: Mass;
  /** Colour of a leaf: `young` is 1 at the end of a runner. */
  tint(young: number, s: number, h: number, rng: Rng): Tint;
  stalk: Tint;
  fat: number;
}

interface Chosen {
  runner: Runner;
  /** The place on the runner that the leaf grows from. */
  stem: Spot;
  s: number;
  h: number;
  loose: boolean;
  young: number;
  away: { s: number; h: number };
}

/** Picks places on and beside the runners. A long runner gets more of them. */
function chooserFor(runners: readonly Runner[], { length, bare }: LeafOptions, rng: Rng): (() => Chosen) | null {
  const homes: { runner: Runner; k: number; until: number }[] = [];
  let total = 0;
  for (const runner of runners) {
    const share = runner.kind === "free" ? 1.8 : 1;
    for (let k = 0; k < runner.points.length - 1; k++) {
      const [a, b] = [runner.points[k]!, runner.points[k + 1]!];
      if (a.h < bare * 0.8 && runner.kind !== "free") continue;
      total += Math.hypot(a.s - b.s, a.h - b.h, a.out - b.out) * share;
      homes.push({ runner, k, until: total });
    }
  }
  if (homes.length === 0) return null;
  return () => {
    const goal = rng.range(0, total);
    let [low, high] = [0, homes.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (homes[middle]!.until < goal) low = middle + 1; else high = middle;
    }
    const { runner, k } = homes[low]!;
    const [a, b, t] = [runner.points[k]!, runner.points[k + 1]!, rng.range(0, 1)];
    const stem = { s: mix(a.s, b.s, t), h: mix(a.h, b.h, t), out: mix(a.out, b.out, t) };
    const loose = runner.kind === "free" || runner.cover < length * 0.7;
    const reach = loose ? length * 0.5 : runner.cover * 1.08;
    const angle = rng.range(0, Math.PI * 2);
    const far = Math.sqrt(rng.range(0.05, 1)) * reach;
    const away = { s: Math.cos(angle), h: Math.sin(angle) };
    return { runner, stem, s: stem.s + away.s * far, h: stem.h + away.h * far * 0.9, loose, young: ((k + t) / (runner.points.length - 1)) ** 2, away };
  };
}

/** Remembers where leaves are, to find the emptiest place. */
class Crowd {
  private readonly cells = new Map<string, [number, number][]>();
  private readonly size: number;
  constructor(size: number) {
    this.size = size;
  }

  add(s: number, h: number): void {
    const key = `${Math.floor(s / this.size)} ${Math.floor(h / this.size)}`;
    this.cells.set(key, [...(this.cells.get(key) ?? []), [s, h]]);
  }

  nearest(s: number, h: number): number {
    const [c, r] = [Math.floor(s / this.size), Math.floor(h / this.size)];
    let best = this.size;
    for (let x = c - 1; x <= c + 1; x++) for (let y = r - 1; y <= r + 1; y++) for (const [a, b] of this.cells.get(`${x} ${y}`) ?? []) best = Math.min(best, Math.hypot(a - s, b - h));
    return best;
  }
}

/** Leaves go where the fewest are, so they cover evenly and still follow the runners. */
export function addLeaves(site: Site, runners: readonly Runner[], options: LeafOptions, rng: Rng, skin: Skin, bark: Skin): void {
  const { length, mass } = options;
  const choose = chooserFor(runners, options, rng);
  if (!choose) return;
  const crowd = new Crowd(length);
  const allowed = ({ s, h }: Chosen) => roomAt(site, s, h) > length * 0.75 && h > length * 0.85 && h < site.top - 0.01 && s > site.left - 0.02 && s < site.right + 0.02;
  for (let i = 0; i < options.count; i++) {
    let best: Chosen | null = null;
    let score = -1;
    for (let j = 0; j < 4; j++) {
      const next = choose();
      if (!allowed(next)) continue;
      const found = next.runner.kind === "free" ? length * rng.range(0.2, 0.9) : crowd.nearest(next.s, next.h) * (mass.inside(next.s, next.h) < 0.03 ? 2 : 1);
      if (found > score) [best, score] = [next, found];
    }
    if (!best) continue;
    crowd.add(best.s, best.h);
    placeLeaf(site, best, options, rng, skin, bark);
  }
}

function placeLeaf(site: Site, { runner, stem, s, h, loose, young, away }: Chosen, options: LeafOptions, rng: Rng, skin: Skin, bark: Skin): void {
  const { length, mass } = options;
  const inside = mass.inside(s, h);
  const free = runner.kind === "free";
  const under = free || inside < 0.004 ? stem.out : mass.depth(s, h) * 0.92;
  const raised = under + rng.range(0.004, 0.022) + length * (inside < 0.02 ? 0.12 : 0.04);
  const held = loose || inside < 0.004;
  // Round an edge the mass is thin, so a leaf starts inside it.
  const bent = h > site.height || (site.corner > 0 && s > site.width / 2);
  const out = held ? raised : bent ? under * 0.94 : Math.min(raised, mass.deepest - 0.003);
  const { at, away: outwards, up, side } = axesAt(site, { s, h, out });
  const edge = clamp(1 - inside / 0.08, 0, 1);
  const flat = h > site.height && site.over > 0;
  const drop = h < length * 1.6 ? 0.1 : 1;
  const along = up.clone().multiplyScalar(-(flat ? rng.range(-1, 1) : drop * rng.range(0.65, 1.1)) + edge * away.h * 0.6)
    .addScaledVector(side, rng.range(-0.75, 0.75) + away.s * (0.25 + edge * 0.75))
    .addScaledVector(outwards, rng.range(0.12, 0.6));
  const facing = outwards.clone().addScaledVector(up, rng.range(0.15, 0.75)).addScaledVector(side, rng.range(-0.45, 0.45));
  const size = length * rng.range(0.72, 1.2) * (free ? mix(0.95, 0.5, young) : 1 - 0.25 * young);
  const tint = options.tint(clamp(young * 0.75 + edge * 0.35 + (free ? 0.3 : 0), 0, 1), s, h, rng);
  addLeaf(skin, { base: at, along, facing, length: size, fold: rng.range(0.12, 0.5), tint }, { ...options.look, full: options.look.full && (edge > 0.3 || rng.chance(0.3)) });
  if (held) addStalk(bark, place(site, stem), at, clamp(length * 0.016, 0.0008, 0.002) * (1 + options.fat), options.stalk, rng.range(0, 6.3));
}
