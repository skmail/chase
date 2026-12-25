/** The head of a bird: bill in two halves, comb, wattles, ear lobes and a round eye with a ring. */
import { addBall, addRim, around, lit } from "../animal/face.ts";
import { curve, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { addLids, addRaptorFace, type RaptorSkins } from "./raptor.ts";
import type { Bird, BodyRow } from "./species.ts";

export type CombKind = "single" | "rose" | "pea" | "none";
export interface HeadLook {
  comb: CombKind;
  combSize: number;
  /** Against the length in the species. */
  billLength: number;
  /** Points of a single comb. */
  points: number;
  /** The bones of the head, and of the lower half of the bill. */
  holds: { head: Hold; jaw: Hold };
  wattles: number;
  lobes: number;
  flesh: Tint;
  lobe: Tint;
  bill: Tint;
  /** The end of the upper half, for a bird with a nail there. */
  nail?: Tint;
  /** The skin over the root of the bill of a bird of prey. */
  cere?: Tint;
  /** The feathers over the eye, for a brow. */
  brow?: Tint;
  iris: Tint;
  /** The colour around the eye. */
  ring: Tint;
  detail: number;
  tile: number;
}
/** Smooth rows between the traced ones. */
function finer(rows: readonly BodyRow[], times: number): BodyRow[] {
  const at = (i: number) => rows[Math.min(Math.max(i, 0), rows.length - 1)]!;
  return Array.from({ length: (rows.length - 1) * times + 1 }, (_, n) => {
    const [i, t] = [Math.floor(n / times), (n % times) / times];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const xy = (k: 0 | 1) => [curve(a[k][0], b[k][0], c[k][0], d[k][0], t), curve(a[k][1], b[k][1], c[k][1], d[k][1], t)] as const;
    return [xy(0), xy(1), curve(a[2], b[2], c[2], d[2], t)] as const;
  });
}

function addBill(horn: Skin, bird: Bird, { bill, nail, billLength, detail, holds }: HeadLook): void {
  const { upper, lower, nostril } = bird.species.head;
  const root = lower[0]![0];
  const sides = Math.max(Math.round(14 * detail), 6);
  const times = detail === 1 ? 3 : detail > 0.5 ? 2 : 1;
  for (const [n, rows] of [upper, lower].entries()) {
    const tints = new Map<V3, Tint>();
    const list = finer(rows, times);
    const rings = list.map(([top, bottom, half], r) => {
      const t = r / (list.length - 1);
      return Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        // The ridge is narrow, and the edge of the mouth is the widest place.
        const [ridge, edge] = n === 0 ? [top, bottom] : [bottom, top];
        const up = c > 0 ? c ** 0.9 : c * 0.12;
        const wide = half * Math.sign(s) * Math.abs(s) ** (c > 0 ? 0.85 : 0.6) * (1 - 0.25 * Math.max(c, 0));
        const hole = n === 0 ? Math.exp(-(((mix(edge[0], ridge[0], up) - nostril[0]) / (0.0085 * bird.species.head.size)) ** 2 + ((mix(edge[1], ridge[1], up) - nostril[1]) / (0.0042 * bird.species.head.size)) ** 2)) : 0;
        const p = bird.onHead(root[0] + (mix(edge[0], ridge[0], up) - root[0]) * billLength, mix(edge[1], ridge[1], up), wide * (1 - 0.4 * hole) * (n === 0 ? 1 : -1));
        // The line of the mouth is dark, and the horn is darker at its root.
        const by = (0.74 + 0.3 * smooth(0, 0.7, t)) * (1 - 0.8 * smooth(0.3, 0.75, hole)) * (0.3 + 0.7 * smooth(-0.02, n === 0 ? 0.2 : 0.3, c));
        tints.set(p, lit(nail && n === 0 && t > 0.84 && c > -0.1 && Math.abs(s) < 0.8 ? nail : bill, by));
        return p;
      });
    });
    horn.follow = () => (n === 0 ? holds.head : holds.jaw);
    horn.loft(rings, { crease: 60, tint: (p) => tints.get(p as V3) ?? bill });
  }
}

/** A comb through sections along the head. Each says its foot, its height and its half width at a level from 0 to 1. */
function addComb(flesh: Skin, bird: Bird, { comb, combSize, points, flesh: tint, detail }: HeadLook): void {
  if (comb === "none" || combSize < 0.05) return;
  const { comb: { back, front }, size } = bird.species.head;
  const columns = Math.max(Math.round((comb === "single" ? 44 : 24) * detail), 7);
  const levels = Math.max(Math.round(5 * detail), 4);
  const crown = (u: number): [number, number] => [mix(front[0], back[0], u), mix(front[1], back[1], u) + (0.024 * Math.sin(Math.PI * Math.min(u * 1.05, 1)) - 0.012) * size];
  const saw = (u: number) => {
    const at = u * points;
    const t = at - Math.floor(at);
    return Math.max(1 - Math.abs(t - 0.5) * 2, 0) ** 1.15;
  };
  const shapes = {
    single: (u: number) => ({ high: 0.1 * Math.sin(Math.PI * mix(0.1, 0.8, u)) ** 0.8 * (0.56 + 0.44 * saw(u)), half: 0.012 + 0.013 * smooth(0.5, 0, u), lean: 0.2 / Math.max(combSize, 1) ** 1.5 }),
    rose: (u: number) => ({ high: 0.036 * smooth(-0.05, 0.12, u) * (1 - 0.25 * smooth(0.6, 1, u)), half: 0.036 * smooth(-0.1, 0.25, u) * (1 - 0.86 * smooth(0.6, 1, u)), lean: 0.2 }),
    pea: (u: number) => ({ high: 0.03 * Math.sin(Math.PI * mix(0.12, 0.9, u)) ** 0.6 * (0.75 + 0.25 * saw(u)), half: 0.026 * Math.sin(Math.PI * mix(0.12, 0.92, u)) ** 0.7, lean: 0.1 }),
  } as const;
  const tints = new Map<V3, Tint>();
  const rings = Array.from({ length: columns + 1 }, (_, i) => {
    const u = i / columns;
    const [x, y] = crown(u);
    const { high: tallest, half: widest, lean } = shapes[comb](u);
    const [high, half] = [tallest * size, widest * size];
    const ring: V3[] = [];
    for (let j = 0; j <= levels * 2; j++) {
      // Up on one side, over the edge, and down on the other.
      const v = 1 - Math.abs(j / levels - 1);
      const side = j < levels ? 1 : j > levels ? -1 : 0;
      const tall = high * combSize * v;
      const wart = comb === "single" ? 0 : 0.0035 * Math.sin(u * 46 + side) * Math.sin(v * 16 + u * 9);
      const thick = comb === "single" ? half * (1 - 0.78 * v ** 0.6) * Math.sqrt(Math.max(1 - v ** 6, 0.05)) * (0.6 + 0.4 * combSize) : half * combSize * Math.sqrt(Math.max(1 - v ** 3, 0)) * (comb === "pea" ? 0.75 + 0.25 * Math.cos(v * 9) : 1) + wart * side;
      // A large comb falls to one side.
      const tip = comb === "single" ? 0.03 * Math.max(combSize - 1.1, 0) * v * v * smooth(0.2, 0.7, u) * smooth(1, 0.85, u) : 0;
      const p = bird.onHead(x - tall * lean - (comb === "rose" ? 0.05 * smooth(0.7, 1, u) * combSize : 0), y + tall + wart * 0.6, side * thick + tip);
      tints.set(p, lit(tint, 0.84 + 0.2 * v));
      ring.push(p);
    }
    return ring;
  });
  flesh.loft(rings, { crease: 60, tint: (p) => tints.get(p as V3) ?? tint });
}

/** A soft drop of skin that hangs from the head. */
function drop(flesh: Skin, bird: Bird, [x, y]: readonly [number, number], z: number, { long, wide, thick, out, tint, detail }: { long: number; wide: number; thick: number; out: number; tint: Tint; detail: number }): void {
  const { size } = bird.species.head;
  const rows = Math.max(Math.round(7 * detail), 4);
  const sides = Math.max(Math.round(10 * detail), 6);
  const tints = new Map<V3, Tint>();
  const side = Math.sign(z);
  const rings = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    const fat = Math.sin(Math.PI * mix(0.06, 0.985, t) ** 0.8) ** 0.7;
    return Array.from({ length: sides }, (_, j) => {
      const angle = (j / sides) * Math.PI * 2;
      const p = bird.onHead(x + (Math.cos(angle) * wide * fat - 0.012 * t) * size, y - long * t * size, z * size + size * side * out * Math.sin(t * 2.2) + size * Math.sin(angle) * thick * (0.55 + 0.45 * fat) * (0.75 + 0.4 * t) * (0.4 + 0.6 * fat));
      tints.set(p, lit(tint, 0.86 + 0.18 * t));
      return p;
    });
  });
  flesh.loft(rings, { crease: 70, tint: (p) => tints.get(p as V3) ?? tint });
}

export function addHead(skins: RaptorSkins, bird: Bird, look: HeadLook, rng: Rng): void {
  const { species: { head }, spine, scale, build } = bird;
  const { detail, flesh, ring } = look;
  const { cere, brow, tile, billLength, bill, holds } = look;
  const raptor = cere && brow && { cere, brow, ring, tile, billLength, bill, holds, detail };
  if (raptor) addRaptorFace(skins, bird, raptor, rng);
  else addBill(skins.smooth, bird, look);
  skins.smooth.follow = () => look.holds.head;
  skins.flesh.follow = () => look.holds.head;
  addComb(skins.flesh, bird, look);
  if (look.wattles > 0.05) {
    const w = look.wattles;
    for (const side of [1, -1]) drop(skins.flesh, bird, [head.wattle[0], head.wattle[1] + 0.008 * head.size], side * 0.028, { long: 0.03 + 0.075 * w, wide: 0.018 + 0.036 * w, thick: 0.011 + 0.002 * w, out: 0.012, tint: flesh, detail });
  }
  if (look.lobes > 0.05) for (const side of [1, -1]) drop(skins.flesh, bird, [head.lobe[0], head.lobe[1] + 0.02 * look.lobes], side * 0.074, { long: 0.02 + 0.045 * look.lobes, wide: 0.012 + 0.022 * look.lobes, thick: 0.009, out: 0.006, tint: look.lobe, detail });
  const big = head.eye.size * build.headSize * scale;
  const { top, bottom } = spine.section(head.eye.key);
  const up = top.clone().sub(bottom);
  const level = (2 * bird.onHead(...head.eye.at).sub(bottom).dot(up)) / up.lengthSq() - 1;
  const sides = Math.max(Math.round(16 * detail), 8);
  for (const left of [1, -1]) {
    const angle = Math.PI - left * Math.acos(level);
    const on = around({ spine }, head.eye.key, angle, left, true);
    const out = spine.normal(head.eye.key, angle);
    addBall(skins.smooth, on, out, { long: big, high: big * 0.94, pupil: [0.46, 0.48], iris: look.iris }, sides, left);
    if (raptor) {
      addLids(skins.flesh, on, big, raptor, sides, left);
      continue;
    }
    const u = big * 0.1;
    addRim(skins.flesh, on, (c, s) => [c * big * 0.98, s * big * 0.9], [
      { size: 1.75, high: -0.6 * u, low: -0.6 * u, tint: ring },
      { size: 1.5, high: 0.9 * u, low: 0.7 * u, tint: ring },
      { size: 1.28, high: 1.9 * u, low: 1.5 * u, tint: lit(ring, 0.95) },
      { size: 1.12, high: 2.7 * u, low: 2.1 * u, tint: lit(ring, 0.72) },
      { size: 1.0, high: 2.6 * u, low: 1.9 * u, tint: lit(ring, 0.3) },
      { size: 0.93, high: 0.6 * u, low: 0.3 * u, tint: lit(ring, 0.12) },
    ], sides, left);
  }
}
