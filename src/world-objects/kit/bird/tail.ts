/** The tail: a fan of bent feathers in two halves, flat like a plate or upright like a roof, with coverts over its root. */
import { mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather } from "./feathers.ts";
import type { Bird } from "./species.ts";

export interface TailLook {
  /** Against the length in the species. */
  length: number;
  /** 0 is closed, 1 is wide. */
  spread: number;
  /** 0 lies flat, 1 stands like a roof. */
  upright: number;
  /** Long bent feathers over the others, 0 for none. */
  sickles: number;
  /** Radians over the angle in the species. */
  raise: number;
  tint: Tint;
  /** The colour over the end of the feathers. */
  band?: Tint;
  coverts: Tint;
  detail: number;
  tile: number;
}

/** The length of a tail feather against the longest, from the middle (0) out to the side (1). */
const shareAt = ({ graded = 0.27 }: Bird["species"]["tail"], far: number): number => 1 - graded * far ** 1.3;

export function addTail(skin: Skin, bird: Bird, hold: Hold, look: TailLook, rng: Rng): void {
  const { species: { tail, wing }, scale } = bird;
  const { detail, tile, upright, spread } = look;
  const top = tail.angle + look.raise;
  skin.follow = () => hold;
  let turn = 0;
  const one = (kind: "tail" | "contour", across: number, { long, width, layer, bow }: { long: number; width: number; layer: number; bow: number }) => {
    const tint = kind === "tail" ? look.tint : ([look.coverts[0] * 0.88, look.coverts[1] * 0.88, look.coverts[2] * 0.88] as const);
    const side = Math.sign(across) || 1;
    const far = Math.abs(across);
    const fan = far * mix(0.3, 1.15, spread);
    // The middle feathers are the highest. The outer ones lie lower when the tail is a roof, and to the side when it is flat.
    const angle = top - fan * upright;
    const out = fan * (1 - upright * 0.82) * side;
    const way = vec(-Math.cos(angle) * Math.cos(out), Math.sin(angle), Math.sin(out)).normalize();
    const flat = vec(Math.sin(angle), Math.cos(angle), 0);
    const normal = flat.multiplyScalar(1 - upright * 0.86).add(vec(0, 0, side * (0.12 + upright))).normalize();
    normal.addScaledVector(way, -normal.dot(way)).normalize();
    const root = bird.onTrunk(tail.at[0], tail.at[1]).add(vec(0.05, -far * 0.09 * upright, side * (0.012 + far * (tail.wide ?? 0.03) + layer * 0.02)).multiplyScalar(scale));
    const bends = Math.max(Math.round((kind === "tail" ? 6 : 3) * (wing.flies && !look.band ? 0.7 : 1) * detail), 3);
    const [path, normals]: [V3[], V3[]] = [[], []];
    const stands = layer + rng.range(-0.1, 0.1) + (turn++ % 5) * 0.6;
    const down = vec(-Math.sin(angle) * -1, -Math.cos(angle), 0);
    for (let i = 0; i <= bends; i++) {
      const t = i / bends;
      path.push(root.clone().addScaledVector(way, long * t * scale).addScaledVector(normal, (stands * (detail < 1 ? 0.0165 : 0.012) - 0.05 * t * t * long) * scale).addScaledVector(down, -bow * t * t * long * scale));
      normals.push(normal);
    }
    const shade = rng.range(0.94, 1.06);
    feather(skin, path, normals, { kind, width: width * scale, arch: 0.08, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, sky: 0.62 * upright, ...(kind === "tail" && look.band && { ends: { tint: look.band, from: 0.7, to: 0.94 } }) }, rng);
  };
  const pairs = detail < 0.5 ? (look.sickles > 0.03 ? 1 : 2) : 7;
  const long = tail.length * look.length;
  for (let i = pairs - 1; i >= 0; i--) {
    for (const side of [1, -1]) one("tail", (side * (i + 0.35)) / pairs, { long: long * shareAt(tail, i / pairs) * rng.range(0.96, 1.03), width: tail.width * (detail < 0.5 ? 1.5 : 1), layer: 1 - i / pairs, bow: -0.04 + rng.range(-0.02, 0.02) });
  }
  // Coverts hide the quills. They are shorter towards the back of the bird.
  const covers = detail < 0.5 ? 1 : 3;
  for (let r = 0; r < covers; r++) {
    const count = detail < 0.5 ? 2 : 8;
    for (let i = count - 1; i >= 0; i--) for (const side of [1, -1]) one("contour", (side * (i + 0.3 + rng.range(0, 0.3))) / count * 0.92, { long: (0.36 - r * 0.075) * (detail < 1 ? 1 : (tail.coverts ?? 1)) * mix(0.75, 1, Math.min(look.length, 1.2)) * rng.range(0.9, 1.1), width: 0.1, layer: 1.5 + r * (detail < 1 ? 1.25 : 0.9), bow: -0.06 });
  }
  if (look.sickles > 0.03) addSickles(skin, bird, look, top, rng);
}

/** The long feathers of a rooster. Each rises from the root of the tail, turns over in a high arch and hangs down with its end. */
function addSickles(skin: Skin, bird: Bird, { sickles, length, tint, detail, tile, spread }: TailLook, top: number, rng: Rng): void {
  const { species: { tail }, scale } = bird;
  const pairs = detail < 0.5 ? 1 : detail < 1 ? 4 : 10;
  const hangs = Math.max(sickles - 1, 0) * 1.3;
  const bends = Math.max(Math.round(14 * detail), detail < 0.5 ? 2 : 3);
  for (let i = pairs - 1; i >= 0; i--) {
    // The first two are the longest. The others lie lower and further out, like a fountain.
    const low = i / Math.max(pairs - 1, 1);
    for (const side of [1, -1]) {
      const long = tail.length * length * mix(1.05 + 1.05 * sickles + hangs, 0.75 + 0.35 * sickles + hangs * 0.8, low ** 0.7) * rng.range(0.92, 1.06);
      const from = top + mix(0.62, -0.05, low) + rng.range(-0.06, 0.06);
      const turn = mix(1.7 + 1.1 * Math.min(sickles, 1), 1.75, low) * rng.range(0.92, 1.06);
      // Long ones turn over early, and the rest of them hangs down.
      const early = mix(1, 0.8, smooth(0.8, 1.4, sickles));
      const out = mix(0.05, 0.42, low) * mix(0.7, 1.3, spread);
      const point = bird.onTrunk(tail.at[0], tail.at[1]).add(vec(detail < 1 ? 0.02 : 0.05, (detail < 1 ? 0.055 : 0.02) - low * 0.12, side * (detail < 1 ? 0.026 + 0.075 * low : 0.012 + 0.045 * low)).multiplyScalar(scale));
      const [path, normals]: [V3[], V3[]] = [[], []];
      for (let k = 0; k <= bends; k++) {
        const t = k / bends;
        const angle = from - turn * Math.min(t / early, 1) ** 0.85;
        const over = vec(Math.sin(angle), Math.cos(angle), 0);
        path.push(point.clone().setY(Math.max(point.y, (0.03 + 0.03 * low + 0.13 * smooth(0.8, 1.1, sickles)) * scale)));
        normals.push(vec(0, 0, side).addScaledVector(over, 0.5).normalize());
        point.add(vec(-Math.cos(angle), Math.sin(angle), side * out * (0.35 + t)).normalize().multiplyScalar((long * scale) / bends));
      }
      const shade = rng.range(0.9, 1.12);
      feather(skin, path, normals, { kind: "tail", width: tail.width * mix(0.85, 0.75, low) * (1 - 0.4 * hangs) * scale * (detail < 0.5 ? 1.5 : 1), arch: 0.12, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, sky: 0.4, shaft: detail === 1 }, rng);
    }
  }
}
