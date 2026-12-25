import type { Shell } from "./mesher.ts";

/** A smaller piece than this share of the rock is a chip. A larger one behind a narrow place belongs to it. */
const CHIP = 0.02;

const nameOf = (...corners: number[]) => corners.toSorted((a, b) => a - b).join(" ");
const after = (i: number) => (i % 3 === 2 ? i - 2 : i + 1);

/** The triangles at each edge, and the edges of rings of three without a face: these go round a neck. */
function edgesOf(index: Uint32Array, edge: (a: number, b: number) => number) {
  const faces = new Set<string>();
  const uses = new Map<number, number[]>();
  const beside = new Map<number, Set<number>>();
  for (let i = 0; i < index.length; i++) {
    const [a, b] = [index[i]!, index[after(i)]!];
    if (i % 3 === 0) faces.add(nameOf(a, b, index[i + 2]!));
    uses.set(edge(a, b), [...(uses.get(edge(a, b)) ?? []), Math.floor(i / 3)]);
    for (const [from, to] of [[a, b], [b, a]] as const) beside.set(from, (beside.get(from) ?? new Set()).add(to));
  }
  const cut = new Set<number>();
  for (const [a, all] of beside) {
    for (const b of all) {
      for (const c of beside.get(b)!) if (a < b && b < c && all.has(c) && !faces.has(nameOf(a, b, c))) for (const one of [edge(a, b), edge(b, c), edge(a, c)]) cut.add(one);
    }
  }
  return { uses, cut };
}

/** For each triangle, whether it hangs on the rock by more than a neck. */
function heldOf(count: number, uses: Map<number, number[]>, cut: Set<number>): (triangle: number) => boolean {
  const root = Int32Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => {
    let at = i;
    while (root[at] !== at) at = root[at] = root[root[at]!]!;
    return at;
  };
  for (const [key, all] of uses) if (!cut.has(key)) for (const other of all) root[find(other)] = find(all[0]!);
  const sizes = new Map<number, number>();
  for (const t of root.keys()) sizes.set(find(t), (sizes.get(find(t)) ?? 0) + 1);
  const least = Math.max(...sizes.values()) * CHIP;
  return (triangle) => sizes.get(find(triangle))! > least;
}

/** Closes open borders ring by ring. `next` has the ways on from each corner. */
function closed(next: Map<number, number[]>): number[] {
  const made: number[] = [];
  for (const [start, ways] of next) {
    while (ways.length > 0) {
      const ring = [start];
      for (let at = ways.pop()!; at !== start; at = next.get(at)?.pop() ?? start) ring.push(at);
      for (let k = 1; k + 1 < ring.length; k++) made.push(start, ring[k]!, ring[k + 1]!);
    }
  }
  return made;
}

/** Two faces between the same three corners that look apart enclose nothing, so both go. Of what is left there, one is enough. */
function withoutPairs(index: readonly number[]): Uint32Array {
  const left = new Map<string, { way: number; corners: readonly [number, number, number] }>();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    const way = Math.sign((b - a) * (c - b) * (a - c));
    const name = nameOf(a, b, c);
    const before = left.get(name);
    if (!before) left.set(name, { way, corners: [a, b, c] });
    else if (before.way === -way) left.delete(name);
  }
  return Uint32Array.from([...left.values()].flatMap(({ corners }) => corners));
}

/** With fewer triangles a neck of rock can shrink to three edges or to one point. What it held looks like a chip in the air, so it goes, and the place where it was is closed. With `keepsEnds` nothing changes where the rock touches an end. */
export function withoutChips({ points, index, fixed }: Shell, keepsEnds = false): Shell {
  const edge = (a: number, b: number) => Math.min(a, b) * fixed.length + Math.max(a, b);
  const { uses, cut } = edgesOf(index, edge);
  const held = heldOf(index.length / 3, uses, cut);
  const stays = (t: number) => held(t) || (keepsEnds && [0, 1, 2].some((k) => fixed[index[t * 3 + k]!] === 1));
  // The border of what goes, in the direction in which it runs now.
  const next = new Map<number, number[]>();
  const kept: number[] = [];
  for (const [i, a] of index.entries()) {
    const b = index[after(i)]!;
    if (stays(Math.floor(i / 3))) kept.push(a);
    else if (uses.get(edge(a, b))!.some(stays)) next.set(a, [...(next.get(a) ?? []), b]);
  }
  return { points, index: withoutPairs([...kept, ...closed(next)]), fixed };
}
