import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { framesOf, type Skin } from "../../../kit/shape.ts";
import { evenly, knotPath } from "./settle.ts";

type V = MATHS.Vector3;
export interface RopeForm {
  radius: number;
  /** Length of one full turn of the strands. */
  turn: number;
  budget: number;
  fine: boolean;
}

/** Outline of three strands that press on each other. */
function strandShape(angle: number): number {
  const third = (Math.PI * 2) / 3;
  const off = Math.abs((((angle % third) + third) % third) - third / 2);
  const round = 0.5359 * Math.cos(off) + Math.sqrt(Math.max(0.4641 ** 2 - (0.5359 * Math.sin(off)) ** 2, 0));
  return round * 0.72 + 0.27;
}

/** Three strands that turn about each other. The mesh follows the strands, so grooves and fibres run with them. */
export function addRope(skin: Skin, path: readonly V[], { radius, turn, budget }: RopeForm, rng: Rng): void {
  const long = path.slice(1).reduce((sum, point, i) => sum + point.distanceTo(path[i]!), 0);
  let lay = turn;
  const sides = [24, 18, 12, 6].find((n) => budget / (2 * n) / (long / lay) >= (n > 12 ? 9 : 6)) ?? 6;
  const rows = Math.max(Math.min(budget / (2 * sides), (long / lay) * 14), 12);
  lay = Math.max(lay, (long / rows) * 5);
  const frames = framesOf(evenly(path, long / rows));
  const start = rng.range(0, 6);
  const angles = Array.from({ length: sides }, (_, i) => (i / sides) * Math.PI * 2);
  const reach = angles.map((angle) => radius * strandShape(angle));
  const rings = frames.map(({ at, side, up, t }) => angles.map((angle, i) => {
    const a = angle + start + ((t * long) / lay) * Math.PI * 2;
    return at.clone().addScaledVector(side, Math.cos(a) * reach[i]!).addScaledVector(up, Math.sin(a) * reach[i]!);
  }));
  skin.loft(rings, { crease: 180, shift: [rng.range(0, 1), rng.range(0, 1)] });
}

/** Thin twine that is wound round and round. `second` is the way to another rope that it holds too. */
export function addWhipping(skin: Skin, at: V, along: V, { radius, long, twine, second, sides: most }: { radius: number; long: number; twine: number; second?: V; sides: number }): void {
  const sides = most > 14 ? (second ? 20 : 15) : most;
  const turns = Math.min(Math.max(Math.round(long / (twine * 2)), 2), sides > 14 ? 18 : 4);
  const steps = 2;
  const [frame] = framesOf([at, at.clone().add(along)], second ?? new MATHS.Vector3(along.y, along.z, along.x));
  const { side, up } = frame!;
  const apart = second ? second.length() : 0;
  const rings = Array.from({ length: turns * steps + 1 }, (_, i) => {
    const y = (i / steps) * (long / turns) - long / 2;
    const out = radius + twine * 1.5 * Math.abs(Math.sin((i / steps) * Math.PI)) ** 0.6 + (i === 0 || i === turns * steps ? -radius * 0.3 : 0);
    return Array.from({ length: sides }, (_, k) => {
      const angle = (k / sides) * Math.PI * 2;
      const rise = Math.sin(angle) * out;
      return at.clone().addScaledVector(along, y).addScaledVector(side, Math.cos(angle) * out).addScaledVector(up, rise + apart * (0.5 + 0.5 * Math.tanh(Math.sin(angle) * 4)));
    });
  });
  skin.loft(rings, { crease: 80 });
}

/** The strands come apart behind the end of a rope, and their yarns behind them. */
export function addFray(skin: Skin, end: V, along: V, { radius, amount, fine, lowest }: { radius: number; amount: number; fine: boolean; lowest: number }, rng: Rng): void {
  const [frame] = framesOf([end, end.clone().add(along)], new MATHS.Vector3(along.y, along.z, along.x + 0.2));
  const { side, up } = frame!;
  const long = radius * (2 + amount * 9);
  const strand = (from: V, way: V, out: V, [reach, thick, sides]: readonly [number, number, number], own: Rng) => {
    const curl = own.range(0.4, 1) * reach * (thick > radius * 0.2 ? 0.3 : 0.5);
    const steps = fine ? 5 : 3;
    const path = Array.from({ length: steps }, (_, k) => {
      const t = k / (steps - 1);
      const point = from.clone().addScaledVector(way, t * reach).addScaledVector(out, curl * t * t + Math.sin(t * 5 + thick) * thick * 0.6);
      point.y -= t * t * reach * 0.12;
      point.y = Math.max(point.y, lowest + thick * (1 - t * 0.5));
      return point;
    });
    skin.tube(path, (t) => thick * (1 - 0.72 * t ** 1.6), { sides, shift: [own.range(0, 1), own.range(0, 1)] });
    return path;
  };
  for (let k = 0; k < 3; k++) {
    const own = rng.fork(`strand ${k}`);
    const angle = (k / 3) * Math.PI * 2 + own.range(-0.3, 0.3);
    const out = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
    const path = strand(end.clone().addScaledVector(out, radius * 0.48).addScaledVector(along, -radius * 1.2), along, out, [long * own.range(0.5, 0.62), radius * 0.42, fine ? 6 : 4], own);
    for (let n = 0; n < (fine ? 9 : 0); n++) {
      const yarn = own.fork(`yarn ${n}`);
      const from = path[yarn.int(1, 4)]!;
      const away = new MATHS.Vector3(yarn.range(-1, 1), yarn.range(-1, 1), yarn.range(-1, 1)).normalize();
      strand(from, along.clone().addScaledVector(out, 0.4).normalize(), away, [long * yarn.range(0.3, 0.62), radius * yarn.range(0.07, 0.13), 3], yarn);
    }
  }
}

/** The line with tight overhand knots in it, at these distances from its start. */
export function tied(path: readonly V[], places: readonly number[], radius: number): V[] {
  const knot = knotPath();
  const half = knot.at(-1)!.y * radius;
  const result: V[] = [];
  const open = places.toSorted((a, b) => a - b);
  let far = 0;
  path.forEach((point, i) => {
    if (i > 0) far += point.distanceTo(path[i - 1]!);
    const place = open[0];
    if (place === undefined || far < place - half) return void result.push(point.clone());
    if (far < place + half && i < path.length - 1) return;
    // The knot goes from the last point that is left to this one.
    const from = result.at(-1) ?? path[0]!;
    const way = point.clone().sub(from);
    const middle = from.clone().addScaledVector(way, 0.5);
    const turn = new MATHS.Quaternion().setFromUnitVectors(new MATHS.Vector3(0, 1, 0), way.normalize());
    for (const spot of knot) result.push(spot.clone().multiplyScalar(radius).applyQuaternion(turn).add(middle));
    result.push(point.clone());
    open.shift();
  });
  return result;
}

/** A rope goes round a bar at `at` and is bound to itself. `along` leads away from the bar. The first point is the short end. */
export function eyeSplice(at: V, along: V, side: V, bar: number, radius: number): { path: V[]; bind: V; second: V } {
  const round = bar + radius * 1.02;
  const spot = (y: number, x: number) => at.clone().addScaledVector(along, y).addScaledVector(side, x);
  const neck = round + radius * 3.4;
  const top = Array.from({ length: 9 }, (_, k) => {
    const angle = (k / 8) * Math.PI;
    return spot(-Math.sin(angle) * round, Math.cos(angle) * round);
  });
  const path = [spot(neck + radius * 5, radius * 2), spot(neck + radius * 2.5, radius * 2.02), spot(neck, radius * 2.02), spot(round * 0.7 + radius, Math.max(round, radius * 1.9)), ...top, spot(round * 0.7 + radius, -round * 0.8), spot(neck, 0), spot(neck + radius * 2.5, 0), spot(neck + radius * 6, 0)];
  return { path, bind: spot(neck + radius * 2, 0), second: side.clone().multiplyScalar(radius * 2) };
}
