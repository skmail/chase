import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { addBlade, type Fineness } from "./blade.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, pointAt, wayAt, type Leaf, type V } from "./growth.ts";

const bladesOf = (g: Genes) => g.stems * (g.leaves + g.forks * Math.max(2, Math.round(g.leaves * 0.5))) * (g.frond > 0 ? g.frond * 2 + 1 : 1);

/** Fewer and larger leaves, until the plant fits its budget. The silhouette stays. */
export function thinOut(own: Genes, most: number): Genes {
  const g = { ...own };
  while (bladesOf(g) > most) {
    if (g.frond > 3) g.frond = Math.floor(g.frond * 0.8);
    else if (g.leaves > 7) g.leaves = Math.floor(g.leaves * 0.85);
    else if (g.forks > 1) g.forks--;
    else if (g.stems > 4) g.stems = Math.floor(g.stems * 0.8);
    else if (g.frond > 1) g.frond--;
    else if (g.leaves > 3) g.leaves--;
    else if (g.forks > 0) g.forks--;
    else if (g.stems > 1) g.stems--;
    else break;
  }
  const lost = (own.leaves * own.stems * (1 + own.forks * 0.5)) / (g.leaves * g.stems * (1 + g.forks * 0.5));
  g.leafWidth = Math.min(g.leafWidth * lost ** 0.4, Math.max(own.leafWidth, 1));
  return g;
}

/** How fine every blade can be with this many triangles. */
function finenessOf(g: Genes, blades: number, { triangles, under, fine }: Pick<FoliageOptions, "triangles" | "under" | "fine">): Fineness {
  const each = triangles / Math.max(blades, 1) / (under ? 2 : 1);
  const lobed = g.lobes > 0.04;
  // Lobes make a leaf known, so single leaves keep them as long as there are not too many.
  const known = fine && blades < 130 && g.frond === 0;
  if (lobed && (each >= 14 || known)) {
    const columns = each >= 60 ? 4 : 2;
    const least = known ? Math.min(2, g.fingers) : 1;
    return { columns, rows: 0, fingers: clamp(Math.floor((each / (2 * columns) + 1) / 3), least, g.fingers), under };
  }
  const columns = each >= 48 ? 4 : each >= 9 ? 2 : 1;
  return { columns, rows: clamp(Math.floor(each / (2 * columns)) + 1, 3, 13), fingers: 0, under };
}

/** Yellow with age, brown with thirst and autumn. A tint multiplies the leaf colour. */
function tintOf(g: Genes, years: number, wear: number, rng: Rng): Tint {
  const light = rng.range(0.84, 1.14) + (1 - years) * 0.1;
  const yellow = clamp((g.age * 0.55 + wear * 0.12) * years ** 1.5 * 1.6 + g.season * rng.range(0.2, 1), 0, 1) * 0.8;
  const brown = clamp(g.thirst * rng.range(0.2, 0.7) + (g.age > 0.4 ? years * 0.25 : 0), 0, 0.8);
  const mix = (green: number, gold: number, dry: number) => lerp(lerp(green, gold, yellow * (1 - brown * 0.6)), dry, brown) * light;
  return [mix(1, 1.8, 1.02), mix(1, 1.25, 0.82), mix(1, 0.8, 0.85)];
}

interface FrondLook {
  fineness: Fineness;
  fine: boolean;
  tint: Tint;
  thickness: number;
}

function addFrond({ skin, stem }: { skin: Skin; stem: Skin }, g: Genes, { blade, out, roll }: Leaf, { fineness, fine, tint, thickness }: FrondLook, rng: Rng): void {
  const path = blade.filter((_, i) => i % (fine && g.frond > 4 ? 2 : 4) === 0);
  const length = lengthOf(path);
  const pairs = g.frond;
  const step = (1 - 0.16) / (pairs + 0.6);
  const level = out.clone().cross(new MATHS.Vector3(0, 1, 0)).normalize();
  stem.tube(path, (t) => thickness * (1 - 0.75 * t), { sides: 3, ends: [false, true], up: new MATHS.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)) });
  const widest = Math.min(g.widest, 0.7);
  const bladeOf = (at: V, way: V, face: V, long: number, wide: number, key: number) => {
    const droop = 0.22 + g.thirst * 0.6;
    const walk = [0, 0.25, 0.5, 0.75, 1].map((q) => at.clone().addScaledVector(way, long * q).addScaledVector(face, -long * droop * q * q));
    const flat = new MATHS.Vector3(way.x, 0, way.z);
    const facing = flat.lengthSq() > 0.02 ? flat.normalize() : out;
    const light = rng.range(0.92, 1.08);
    addBlade(skin, { ...g, heart: g.heart * 0.5 }, { path: walk, out: facing, roll: rng.range(-0.2, 0.2), half: wide / 2, tint: [tint[0] * light, tint[1] * light, tint[2] * light], phase: key }, fineness);
  };
  for (let k = 0; k < pairs; k++) {
    for (const hand of [-1, 1]) {
      const t = 0.16 + (k + 0.5 + hand * 0.12) * step;
      const way = wayAt(path, t);
      const face = level.clone().cross(way).normalize();
      const side = level.clone().multiplyScalar(Math.cos(roll)).addScaledVector(face, Math.sin(roll));
      const profile = t < widest ? lerp(0.62, 1, t / widest) : Math.max(1 - ((t - widest) / (1 - widest)) ** 1.5 * 0.86, 0.1);
      const long = length * g.leafWidth * 0.5 * profile * rng.range(0.9, 1.08);
      const forward = lerp(0.35, 0.6, t);
      const heading = side.multiplyScalar(hand).addScaledVector(way, forward).addScaledVector(face, 0.12).normalize();
      bladeOf(pointAt(path, t), heading, face, long, Math.min(length * step * 1.12, long * 0.72), k * 2 + hand);
    }
  }
  const way = wayAt(path, 1);
  const last = length * Math.min(g.leafWidth * 0.55, 0.3) * clamp(3 / pairs, 0.35, 1);
  bladeOf(pointAt(path, 0.97), way, level.clone().cross(way).normalize(), last, last * 0.6, 99);
}

export function lengthOf(path: readonly V[]): number {
  return path.reduce((sum, p, i) => (i === 0 ? 0 : sum + p.distanceTo(path[i - 1]!)), 0);
}

export interface FoliageOptions {
  triangles: number;
  /** With an own sheet for the underside, and with stalks and lobes in full. */
  under: boolean;
  fine: boolean;
  wear: number;
  /** Radius of a leaf stalk in metres. */
  stalk: number;
}

export function addFoliage(leaves: readonly Leaf[], g: Genes, { triangles, under, fine, wear, stalk }: FoliageOptions, rng: Rng, skin: Skin, stem: Skin): void {
  // A stalk is a few millimetres thick: three sides are enough where there are many.
  const crowd = !fine || leaves.length > 14;
  const sides = crowd ? 3 : 5;
  const each = g.frond > 0 ? g.frond * 2 + 1 : 1;
  const stalks = leaves.length * ((g.stalk > 0.01 ? sides * (crowd ? 4 : 8) : 0) + (g.frond > 0 ? (fine ? 16 : 12) : 0));
  const fineness = finenessOf(g, leaves.length * each, { triangles: triangles - stalks, under, fine });
  for (const leaf of leaves) {
    const own = rng.fork(`leaf ${leaf.number}`);
    const tint = tintOf(g, leaf.years, wear, own);
    const length = lengthOf(leaf.blade);
    const thickness = Math.min(stalk, length * 0.05);
    if (leaf.stalk.length > 0) stem.tube(crowd ? leaf.stalk.filter((_, i) => i % 2 === 0) : leaf.stalk, (t) => thickness * (1.25 - 0.4 * t), { sides, ends: [false, true], up: new MATHS.Vector3(own.range(-1, 1), own.range(-1, 1), own.range(-1, 1)), shift: [own.range(0, 0.2), 0] });
    if (g.frond > 0) addFrond({ skin, stem }, g, leaf, { fineness, fine, tint, thickness: thickness * 0.85 }, own);
    else addBlade(skin, g, { path: leaf.blade, out: leaf.out, roll: leaf.roll, half: (length * g.leafWidth * (1 - g.thirst * 0.3) * (1 + g.heart * 0.22)) / 2, tint, phase: own.range(0, 6.3) }, fineness);
  }
}
