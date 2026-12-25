import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, type Limb } from "./growth.ts";

/** A dead tree lies, leans or stands, and has lost some of its limbs. */
export interface Dead {
  /** Order 0 are the trunks. */
  limbs: Limb[];
  /** Limbs that broke off, so their end shows wood. */
  broken: Set<Limb>;
  /** From the place where the tree grew to where it is now. */
  move: MATHS.Matrix4;
  /** How far the foot of the trunk is above the ground, before the tree fell. */
  lift: number;
  radius: number;
}

export const isDead = (g: Genes) => g.snap > 0.01 || g.hollow > 0.01 || g.rootsOut > 0.01 || g.fallen > 0.01 || g.burnt > 0.01 || g.bared > 0.01;

/** The first part of a limb, up to a place between 0 and 1. */
function cutAt({ path, radii, ...rest }: Limb, part: number): Limb {
  const end = clamp(part, 0.02, 1) * (path.length - 1);
  const low = Math.min(Math.floor(end), path.length - 2);
  const t = end - low;
  return { ...rest, path: [...path.slice(0, low + 1), path[low]!.clone().lerp(path[low + 1]!, Math.max(t, 0.15))], radii: [...radii.slice(0, low + 1), lerp(radii[low]!, radii[low + 1]!, t)] };
}

/** Where a limb leaves its parent, from 0 to 1. */
function placeOn(parent: Limb, start: MATHS.Vector3): number {
  let [best, at] = [Infinity, 0];
  parent.path.forEach((p, i) => {
    const away = p.distanceToSquared(start);
    if (away < best) [best, at] = [away, i];
  });
  return at / (parent.path.length - 1);
}

/** Whether a branch still has its place on what is left of its parent. Between the splinters of a trunk nothing can hold it. */
const holds = (parent: Limb, part: number, start: MATHS.Vector3) => placeOn(parent, start) <= part * (parent.order === 0 && part < 0.99 ? 0.72 : 0.94) && part > 0;

/** Each limb as it grew, and what is left of it. */
type Kept = Map<Limb, Limb>;

/** How much of each limb is left. A limb whose parent broke off below it is gone too. */
function breakLimbs(all: readonly Limb[], g: Genes, rng: Rng): { limbs: Kept; broken: Set<Limb> } {
  const kept = new Map<Limb, { part: number; now: Limb }>();
  const broken = new Set<Limb>();
  const trunkPart = lerp(1, 0.16, g.snap ** 0.8);
  for (const limb of all) {
    if (limb.parent && !holds(limb.parent, kept.get(limb.parent)?.part ?? 0, limb.path[0]!)) continue;
    let part = 1;
    if (limb.order === 0) part = trunkPart;
    else if (limb.order > 0) {
      const loss = clamp(g.burnt * 0.55 + g.snap * 0.6, 0, 1);
      if (limb.order > 1 && rng.chance(loss * 0.8)) continue;
      if (rng.chance(loss)) part = rng.range(0.3, 0.75);
    }
    const now = part < 0.99 ? cutAt(limb, part) : limb;
    if (part < 0.99) broken.add(now);
    kept.set(limb, { part, now });
  }
  return { limbs: new Map([...kept].map(([limb, { now }]) => [limb, now])), broken };
}

/** Limbs that would go into the ground are broken there, and what they carried behind that place is gone. */
function layDown(kept: Kept, broken: Set<Limb>, move: MATHS.Matrix4, depth: number): Limb[] {
  const lengths = new Map<Limb, number>();
  const laid: Limb[] = [];
  for (const [grown, limb] of kept) {
    const path = limb.path.map((p) => p.clone().applyMatrix4(move));
    const { parent } = grown;
    if (parent && placeOn(parent, grown.path[0]!) * (parent.path.length - 1) > (lengths.get(parent) ?? -1)) continue;
    const under = path.findIndex((p) => p.y < depth);
    if (under >= 0 && under < 2 && limb.order !== 0) continue;
    const count = under < 0 ? path.length : Math.min(Math.max(under + 1, 4), path.length);
    lengths.set(grown, count - 1);
    const moved = { ...limb, path: path.slice(0, count), radii: limb.radii.slice(0, count) };
    if (broken.has(limb) || (limb.order === 0 && count < path.length)) broken.add(moved);
    laid.push(moved);
  }
  return laid;
}

/** Breaks, burns and throws over a tree that has grown. */
export function wither(grown: readonly Limb[], g: Genes, rng: Rng): Dead {
  const { limbs, broken } = breakLimbs(grown, g, rng.fork("break"));
  const trunks = [...limbs.values()].filter(({ order }) => order === 0);
  const trunk = trunks[0]!;
  const radius = trunk.radii[0]!;
  const lift = g.rootsOut * radius * 1.5 * (1 - g.fallen);
  const length = trunk.path.at(-1)!.distanceTo(trunk.path[0]!);
  // A tree that lies rests on its root plate and on its thin end.
  const high = radius * lerp(0.86, 1.9, g.rootsOut) * g.fallen;
  const tilt = g.fallen * (Math.PI / 2 + Math.atan((high - trunk.radii.at(-1)! * 0.8) / Math.max(length, 0.1)));
  const line = trunk.path.at(-1)!.clone().sub(trunk.path[0]!).setY(0);
  const bend = g.fallen * Math.atan2(line.x, Math.max(trunk.path.at(-1)!.y, 0.01));
  const move = new MATHS.Matrix4().makeTranslation(-Math.sin(tilt) * length * 0.5 * g.fallen, high + lift, 0).multiply(new MATHS.Matrix4().makeRotationZ(-tilt + bend));
  // Of many stems, the lowest one lies on the ground.
  const lowest = Math.min(...trunks.map(({ path }) => path[0]!.clone().applyMatrix4(move).y));
  move.premultiply(new MATHS.Matrix4().makeTranslation(0, Math.max(high + lift - lowest, 0), 0));
  return { limbs: layDown(limbs, broken, move, lift > 0.05 ? -1e3 : -0.03 - radius * 0.1), broken, move, lift, radius };
}
