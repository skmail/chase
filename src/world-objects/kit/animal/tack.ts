/** Straps on the skin of an animal, and what the themes hang on it. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { mix, smooth, type Spine, vec } from "./skin.ts";
import type { Animal } from "./species.ts";

export const IRON: Tint = [1.15, 1.3, 1.5];

export interface Strap {
  width: number;
  thick: number;
  /** The middle of the strap over the skin, or that from its start (0) to its end (1). */
  lift: number | ((t: number) => number);
  tint?: Tint;
}
const twist = (t: number, angle: number) => 1 + 0.16 * Math.cos(angle * 3 + t * 150);

/** A flat strap through places on the body: section number, angle around it, and how far it stands off. */
export function strap(skin: Skin, spine: Spine, places: readonly (readonly [key: number, angle: number])[], { width, thick, lift, tint = [1, 1, 1] }: Strap): void {
  const closed = places[0]![1] === places.at(-1)![1] && places.length > 9 && places[0]![0] === places.at(-1)![0];
  const points = places.map(([key, angle], i) => spine.at(key, angle, typeof lift === "number" ? lift : lift(i / (places.length - 1))));
  const count = points.length;
  const rings = places.map(([key, angle], i) => {
    const [before, after] = closed ? [points[(i + count - 2) % (count - 1)]!, points[(i + 1) % (count - 1)]!] : [points[Math.max(i - 1, 0)]!, points[Math.min(i + 1, count - 1)]!];
    const along = after.clone().sub(before).normalize();
    const up = spine.normal(key, angle);
    up.addScaledVector(along, -up.dot(along)).normalize();
    const side = up.clone().cross(along);
    const [w, h] = [width / 2, thick / 2];
    return ([[w, -h], [w, h * 0.4], [w * 0.86, h], [-w * 0.86, h], [-w, h * 0.4], [-w, -h]] as const).map(([x, y]) => points[i]!.clone().addScaledVector(side, x).addScaledVector(up, y));
  });
  skin.loft(rings, { crease: 40, ends: [!closed, !closed], tint: () => tint });
}
/** Once round the body. */
export const loop = (key: (turn: number) => number, count: number) => Array.from({ length: count + 1 }, (_, i) => [key((i % count) / count), ((i % count) / count) * Math.PI * 2] as const);
/** From 0 to 1 in equal steps. */
export const steps = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count);

/** A piece of cloth or leather over the back. Its edges sink into the body, so it has a real thickness. */
export interface Drape {
  from: number;
  to: number;
  rows: number;
  columns: number;
  /** First and last angle from the back line. */
  range: (s: number) => readonly [number, number];
  lift: (s: number, q: number) => number;
  /** How deep its hidden side lies in the body. Two pieces over each other need two depths. */
  deep: number;
  shift?: readonly [number, number];
  tint?: Tint;
}
export function drape(skin: Skin, spine: Spine, { from, to, rows, columns, range, lift, deep, shift = [0, 0], tint = [1, 1, 1] }: Drape, scale: number): void {
  const row = (s: number, sunk: boolean) => {
    const [a, b] = range(s);
    const key = mix(from, to, s) + (sunk ? (s - 0.5) * 0.09 : 0);
    const outer = steps(columns).map((q) => spine.at(key, Math.PI - mix(a, b, q), sunk ? -0.6 * deep * scale : lift(s, q)));
    const inner = steps(Math.max(Math.round(columns / 2), 3)).map((q) => spine.at(key, Math.PI - mix(b, a, q), -deep * scale));
    return [...outer, ...inner];
  };
  const middle = steps(rows).map((s) => row(s, false));
  const rings = [row(0, true), ...middle, row(1, true)];
  const area = rings[1]![1]!.clone().sub(rings[1]![0]!).cross(rings[2]![0]!.clone().sub(rings[1]![0]!));
  const out = spine.normal(mix(from, to, 0.5), Math.PI - range(0.5)[0]);
  // The loft wants its points counter-clockwise, seen from its end.
  if (area.dot(out) < 0) rings.reverse();
  skin.loft(rings, { crease: 50, ends: [false, false], shift, tint: () => tint });
}

export interface Amounts {
  machinery: number;
  ornament: number;
  decay: number;
}

/** Themes dress an animal: a collar with instruments, a breast strap with bosses and tassels, or a frayed rope. */
export function addThemeParts(leather: Skin, { spine, scale, keys: { chest }, stands = 0 }: Pick<Animal, "spine" | "scale"> & { keys: { chest: number }; /** How much higher the bosses lie, for a neck that bends sharply under the strap. */ stands?: number }, { machinery, ornament, decay }: Amounts, detail: number, rng: Rng): void {
  const around = Math.max(Math.round(44 * detail), 12);
  const disc = (key: number, angle: number, radius: number, lift: number, tint: Tint) => {
    const [r, h] = [radius * scale, radius * scale * 0.32];
    leather.lathe(spine.at(key, angle, lift * scale), spine.normal(key, angle), [[r, -h], [r, h * 0.6], [r * 0.86, h], [r * 0.74, h * 0.62], [r * 0.3, h * 0.8], [r * 0.08, h * 1.1]], { sides: Math.max(Math.round(22 * detail), 8), tint: () => tint });
  };
  if (machinery > 0.05) {
    strap(leather, spine, loop(() => chest + 1.1, around), { width: 0.05 * scale, thick: 0.014 * scale, lift: 0.009 * scale, tint: [0.8, 0.86, 0.95] });
    for (const left of [1, -1]) {
      disc(chest + 1.1, left * 1.35, 0.03 + machinery * 0.008, 0.02, IRON);
      disc(chest + 1.1, left * 2.05, 0.02, 0.019, IRON);
      const hose = steps(Math.max(Math.round(14 * detail), 5)).map((t) => spine.at(mix(chest + 1.1, chest + 4.6, t), left * mix(1.35, 1.9, t), (0.012 + 0.018 * Math.sin(Math.PI * t)) * scale - t * 0.012 * scale));
      leather.tube(hose, 0.0065 * scale, { sides: Math.max(Math.round(10 * detail), 5), tint: () => [0.55, 0.6, 0.66] });
    }
  }
  if (ornament > 0.05) {
    strap(leather, spine, loop((t) => chest + 2.7 - 0.2 * Math.cos(t * Math.PI * 2), around), { width: 0.026 * scale, thick: 0.007 * scale, lift: 0.0062 * scale });
    const bosses = detail < 0.5 ? 3 : 7;
    for (let i = 0; i < bosses; i++) {
      const angle = ((i / (bosses - 1)) * 2 - 1) * 1.9;
      const key = chest + 2.7 - 0.2 * Math.cos(angle);
      disc(key, angle, 0.013 + ornament * 0.003, 0.009 + stands, [1.5, 1.35, 1]);
      const from = spine.at(key, angle, 0.009 * scale);
      const out = spine.normal(key, angle);
      const long = (0.05 + ornament * 0.02) * scale;
      const path = steps(4).map((t) => from.clone().add(vec(0, -long * t - 0.008 * scale)).addScaledVector(out, (0.004 + 0.012 * t) * scale));
      leather.tube(path, (t) => (0.0035 + 0.006 * smooth(0.2, 0.4, t)) * scale, { sides: Math.max(Math.round(10 * detail), 5), tint: () => [1.25, 0.8, 0.7] });
    }
  }
  if (decay > 0.05) {
    const turns = loop((t) => chest + 3.8 - 0.2 * Math.cos(t * Math.PI * 2 + 0.4), around);
    const rope = turns.map(([key, angle]) => spine.at(key, angle, 0.007 * scale));
    const straw: Tint = [2.1, 1.9, 1.5];
    leather.tube(rope, 0.0085 * scale, { sides: Math.max(Math.round(10 * detail), 5), shape: twist, ends: [false, false], tint: () => straw });
    const knot = spine.at(chest + 2.65, 0.1, 0.006 * scale);
    const long = (0.12 + decay * 0.14 + rng.range(0, 0.05)) * scale;
    const lean = rng.range(-0.03, 0.03);
    leather.tube(steps(Math.max(Math.round(12 * detail), 4)).map((t) => knot.clone().add(vec((0.012 * Math.sin(t * 5) + lean * t) * scale, -long * Math.max(t, 0) + 0.004 * scale, 0.01 * Math.sin(t * 4 + 1) * scale))), (t) => 0.0085 * scale * (1 + 0.5 * smooth(0.85, 1, t)), { sides: Math.max(Math.round(10 * detail), 5), shape: twist, tint: () => straw });
    leather.tube(steps(4).map((t) => knot.clone().add(vec(0.018 * (t - 0.5) * scale, 0.006 * Math.sin(t * 3) * scale, 0.016 * (t - 0.5) * scale))), (t) => 0.0155 * scale * Math.sin(Math.PI * mix(0.12, 0.88, t)), { sides: Math.max(Math.round(12 * detail), 6), tint: () => straw });
  }
}
