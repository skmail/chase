/** Opens the finished skin of an animal along a line, as a mouth: closed it looks as before, and one side can go away from the other. */
import { type Hold, strongest } from "../rig.ts";
import { mix, type V3 } from "./skin.ts";

export interface Slit {
  /** How high a place lies over the line, in metres, and how far along it. Where there is no slit, it is null. */
  over(at: Readonly<V3>): { high: number; along: number } | null;
  /** The bone of the lower side. */
  bone: number;
  /** How much a place goes with that bone. `side` is 1 over the line, -1 under it, and 0 behind its ends. */
  share(at: Readonly<V3>, side: -1 | 0 | 1): number;
  /** Moves a corner of the lower side: its edge may go back under the upper one, where nobody sees it. */
  settle(corner: Corner): void;
}
/** One place of the opened line. */
export interface RimPoint {
  at: V3;
  /** The same place on the lower side. */
  low: V3;
  normal: V3;
  along: number;
}
export interface Opened {
  faces: readonly number[];
  rim: readonly RimPoint[];
}
export interface Corner {
  at: V3;
  normal: V3;
}

/** Adds one bone to the bones that a corner follows. */
export function joined(held: Hold, bone: number, share: number): Hold {
  if (share < 0.004) return held;
  const all = new Map(held.map(([own, weight]) => [own, weight * (1 - share)]));
  all.set(bone, (all.get(bone) ?? 0) + share);
  return strongest(Array.from({ length: Math.max(...all.keys()) + 1 }, (_, own) => all.get(own) ?? 0));
}

/** Each side is one piece. A fold of the upper lip that hangs under the line still belongs to the upper lip. */
function wholeSides(faces: readonly number[], sides: number[]): void {
  const first = sides.map((_, i) => i);
  const rootOf = (i: number): number => {
    let own = i;
    while (first[own] !== own) own = first[own] = first[first[own]!]!;
    return own;
  };
  for (let f = 0; f < faces.length; f += 3) {
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) {
      const [a, b] = [faces[f + i]!, faces[f + j]!];
      if (sides[a] !== 0 && sides[a] === sides[b]) first[rootOf(a)] = rootOf(b);
    }
  }
  const sizes = new Map<number, number>();
  for (const [i, side] of sides.entries()) if (side !== 0) sizes.set(rootOf(i), (sizes.get(rootOf(i)) ?? 0) + 1);
  const most = { "1": 0, "-1": 0 };
  for (const [root, size] of sizes) most[`${sides[root] as 1 | -1}`] = Math.max(most[`${sides[root] as 1 | -1}`], size);
  const turns = sides.map((side, i) => side !== 0 && sizes.get(rootOf(i))! < most[`${side as 1 | -1}`]);
  turns.forEach((isLoose, i) => { if (isLoose) sides[i] = -sides[i]!; });
}

const keyOf = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`);
/** The edges that the line crosses, and in how many faces it goes on from them. */
function crossingsOf(faces: readonly number[], sides: readonly number[]): Map<string, number> {
  const goesOn = new Map<string, number>();
  for (let f = 0; f < faces.length; f += 3) {
    const ids = [faces[f]!, faces[f + 1]!, faces[f + 2]!] as const;
    const crossed = ([[0, 1], [1, 2], [2, 0]] as const).filter(([i, j]) => sides[ids[i]]! * sides[ids[j]]! < 0);
    for (const [i, j] of crossed) {
      const key = keyOf(ids[i], ids[j]);
      goesOn.set(key, (goesOn.get(key) ?? 0) + (crossed.length === 2 ? 1 : 0));
    }
  }
  return goesOn;
}

/** The points in the order of the cut, from one end to the other. A loose piece in a fold is left out. */
function chainOf(rim: readonly RimPoint[], links: readonly (readonly [number, number])[]): RimPoint[] {
  const beside = rim.map((): number[] => []);
  for (const [a, b] of links) {
    beside[a]!.push(b);
    beside[b]!.push(a);
  }
  // The shortest way from one corner to the other: in a fold the line can have a small loop.
  let best: number[] = [];
  for (const [first, near] of beside.entries()) {
    if (near.length !== 1) continue;
    const from = new Map([[first, -1]]);
    let last = first;
    // What is added while it goes on is visited too.
    for (const id of from.keys()) {
      if (beside[id]!.length === 1) last = id;
      for (const next of beside[id]!) if (!from.has(next)) from.set(next, id);
    }
    const chain: number[] = [];
    for (let id = last; id >= 0; id = from.get(id)!) chain.push(id);
    if (chain.length > best.length) best = chain;
  }
  if (best.length > 0 && rim[best[0]!]!.along > rim[best.at(-1)!]!.along) best.reverse();
  return best.map((id) => rim[id]!);
}

/** Divides the faces on the line. `add` makes a new corner between two others and says its number. The holds change in their place. */
export function cutOpen<T extends Corner>(faces: readonly number[], spots: readonly T[], holds: Hold[], slit: Slit, add: (a: number, b: number, t: number) => number): Opened {
  const places = spots.map(({ at }) => slit.over(at));
  const sides = places.map((place) => (place ? (place.high >= 0 ? 1 : -1) : 0));
  wholeSides(faces, sides);
  const old = spots.length;
  const goesOn = crossingsOf(faces, sides);
  const made = new Map<string, { up: number; down: number; id: number }>();
  const rim: RimPoint[] = [];
  const crossing = (a: number, b: number) => {
    const key = keyOf(a, b);
    const known = made.get(key);
    if (known) return known;
    const [p, q] = [places[a]!, places[b]!];
    // Not too close to a corner, or a face would be as thin as a hair.
    const t = p.high * q.high < 0 ? Math.min(Math.max(p.high / (p.high - q.high), 0.06), 0.94) : 0.5;
    const up = add(a, b, t);
    // At both ends the sides hold together.
    const isEnd = goesOn.get(key)! < 2;
    const down = isEnd ? up : add(a, b, t);
    const { at, normal } = spots[up]!;
    holds[up] = joined(holds[up]!, slit.bone, slit.share(at, isEnd ? 0 : 1));
    if (!isEnd) {
      holds[down] = joined(holds[down]!, slit.bone, slit.share(at, -1));
      slit.settle(spots[down]!);
    }
    const own = { up, down, id: rim.push({ at, low: spots[down]!.at, normal, along: mix(p.along, q.along, t) }) - 1 };
    made.set(key, own);
    return own;
  };
  const next: number[] = [];
  const links: (readonly [number, number])[] = [];
  for (let f = 0; f < faces.length; f += 3) {
    let [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
    const crosses = (i: number, j: number) => sides[i]! * sides[j]! < 0;
    const count = Number(crosses(a, b)) + Number(crosses(b, c)) + Number(crosses(c, a));
    if (count === 0) {
      next.push(a, b, c);
      continue;
    }
    // Turned until the line goes through the first edge, and with two through the last one as well: `a` is alone on its side.
    const isFirst = () => crosses(a, b) && (count === 1 || crosses(c, a));
    for (let k = 0; k < 2 && !isFirst(); k++) [a, b, c] = [b, c, a];
    const [first, isUp] = [crossing(a, b), sides[a]! > 0];
    if (count === 1) next.push(a, first.up, c, first.up, b, c);
    else {
      const last = crossing(c, a);
      links.push([first.id, last.id]);
      const [own, other] = isUp ? (["up", "down"] as const) : (["down", "up"] as const);
      next.push(a, first[own], last[own], first[other], b, c, first[other], c, last[other]);
    }
  }
  for (let i = 0; i < old; i++) if (sides[i]! < 0) slit.settle(spots[i]!);
  for (let i = 0; i < old; i++) holds[i] = joined(holds[i]!, slit.bone, slit.share(spots[i]!.at, sides[i] as -1 | 0 | 1));
  return { faces: next, rim: chainOf(rim, links) };
}
