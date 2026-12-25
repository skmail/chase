/**
 * What grows or lies on a form: moss, lichen, snow, dust. It is a second skin over the triangles of the form, cut exactly along the line where
 * the growth ends, so it lies clearly on the form and only its rim goes a hair into it. Single small crumbs are left out.
 *
 *   const { points, from, triangles } = coverOf({ at, normal, triangles }, { amount, rise: (amount) => 0.02 * amount, rim: 0.001 });
 *
 * `from` says for each point between which two points of the form it lies, for texture coordinates and tints.
 */
export interface Under {
  /** Three numbers for each point. */
  at: ArrayLike<number>;
  /** The mean direction of the surface at each point, of length 1. */
  normal: ArrayLike<number>;
  triangles: ArrayLike<number>;
}
export interface Growing {
  /** For each point of the form. It grows where this is above 0. */
  amount: ArrayLike<number>;
  /** Thickness in metres where it grows. */
  rise: (amount: number, point: number) => number;
  /** How deep the rim lies in the form, in metres. */
  rim: number;
  /** Where it would be thinner than this, in metres, it ends. */
  film?: number;
  /** Patches with fewer triangles are left out. */
  least?: number;
}
export interface Covered {
  points: [number, number, number][];
  from: [a: number, b: number, t: number][];
  triangles: number[];
}

/** So near to a corner the line goes through the corner, or thin splinters appear. */
const NEAR = 0.12;

export function coverOf(under: Under, growing: Growing): Covered {
  const { rim, film = 0, least = 6 } = growing;
  const { amount, rise } = roomy(under, growing);
  const out: Covered = { points: [], from: [], triangles: [] };
  const lifts: number[] = [];
  const known = new Map<number, number>();
  const count = under.at.length / 3;
  const pointAt = (a: number, b: number, t: number, lift: number): number => {
    const key = t === 0 ? a * count + a : Math.min(a, b) * count + Math.max(a, b);
    const old = known.get(key);
    if (old !== undefined) return old;
    known.set(key, out.points.length);
    out.points.push([0, 0, 0]);
    out.from.push([a, b, t]);
    lifts.push(lift);
    return out.points.length - 1;
  };
  const corner = (i: number) => pointAt(i, i, 0, Math.max(rise(amount[i]!, i), rim));
  const border = (inside: number, outside: number) => {
    const t = amount[inside]! / (amount[inside]! - amount[outside]!);
    return pointAt(inside, outside, Math.min(Math.max(t, NEAR), 1 - NEAR), -rim);
  };
  for (let f = 0; f < under.triangles.length; f += 3) {
    const three = [under.triangles[f]!, under.triangles[f + 1]!, under.triangles[f + 2]!] as const;
    const grown = three.filter((i) => amount[i]! > 0).length;
    if (grown === 0) continue;
    if (grown === 3) {
      out.triangles.push(corner(three[0]), corner(three[1]), corner(three[2]));
      continue;
    }
    // Turned so that the corner that differs from the other two comes first.
    const odd = three.findIndex((i) => amount[i]! > 0 === (grown === 1));
    const [a, b, c] = [three[odd]!, three[(odd + 1) % 3]!, three[(odd + 2) % 3]!];
    if (grown === 1) out.triangles.push(corner(a), border(a, b), border(a, c));
    else out.triangles.push(border(b, a), corner(b), corner(c), border(b, a), corner(c), border(c, a));
  }
  dropCrumbs(out, least);
  place(out, under, lifts, rim);
  const { triangles } = out;
  out.triangles = triangles.filter((_, k) => [0, 1, 2].some((i) => lifts[triangles[k - (k % 3) + i]!]! > film));
  return out;
}

/** In a narrow corner of the form there is only little room above a point. The cover is thinner there, and where it would be a film it ends. */
function roomy({ at, normal, triangles }: Under, { amount, rise }: Growing): Pick<Growing, "amount" | "rise"> {
  const room = new Float64Array(at.length / 3).fill(Infinity);
  for (let k = 0; k < triangles.length; k++) {
    const [a, b] = [triangles[k]! * 3, triangles[k % 3 === 2 ? k - 2 : k + 1]! * 3];
    const [x, y, z] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
    const square = x * x + y * y + z * z;
    // The circle that touches the form at one point and goes through the other one.
    for (const [i, sign] of [[a, 1], [b, -1]] as const) {
      const over = sign * (x * normal[i]! + y * normal[i + 1]! + z * normal[i + 2]!);
      if (over > 0) room[i / 3] = Math.min(room[i / 3]!, (square / (2 * over)) * 0.35);
    }
  }
  return {
    amount: Array.from(amount, (value, i) => (value > 0 && room[i]! < rise(value, i) * 0.35 ? -Math.min(value, 0.05) : value)),
    rise: (value, i) => Math.min(rise(value, i), room[i]!),
  };
}

function dropCrumbs(out: Covered, least: number): void {
  const parent = out.points.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const { triangles } = out;
  for (let f = 0; f < triangles.length; f += 3) {
    parent[find(triangles[f + 1]!)] = find(triangles[f]!);
    parent[find(triangles[f + 2]!)] = find(triangles[f]!);
  }
  const sizes = new Map<number, number>();
  for (let f = 0; f < triangles.length; f += 3) sizes.set(find(triangles[f]!), (sizes.get(find(triangles[f]!)) ?? 0) + 1);
  out.triangles = triangles.filter((_, k) => sizes.get(find(triangles[k - (k % 3)]!))! >= least);
}

/** Lifts every point along the direction of the form. In a narrow corner, where the two sides would cross, it lies lower. */
function place(out: Covered, { at, normal }: Under, lifts: number[], rim: number): void {
  const mixed = (from: ArrayLike<number>, i: number, k: number) => {
    const [a, b, t] = out.from[i]!;
    return from[a * 3 + k]! * (1 - t) + from[b * 3 + k]! * t;
  };
  const set = (i: number) => {
    for (const k of [0, 1, 2] as const) out.points[i]![k] = mixed(at, i, k) + mixed(normal, i, k) * lifts[i]!;
  };
  out.points.forEach((_, i) => set(i));
  // No step from one point to the next that is steeper than this, or the cover hangs over.
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < out.triangles.length; k++) {
      const [a, b] = [out.triangles[k]!, out.triangles[k % 3 === 2 ? k - 2 : k + 1]!];
      if (lifts[a]! < 0 || lifts[b]! < 0) continue;
      const [p, q] = [out.points[a]!, out.points[b]!];
      const step = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 0.7;
      if (lifts[a]! > lifts[b]! + step) lifts[a] = lifts[b]! + step;
      else if (lifts[b]! > lifts[a]! + step) lifts[b] = lifts[a]! + step;
    }
  }
  out.points.forEach((_, i) => set(i));
  const facing = (corners: readonly number[]) => {
    const [a, b, c] = corners.map((i) => out.points[i]!) as unknown as [number[], number[], number[]];
    const [u, v] = [[0, 1, 2].map((k) => b[k]! - a[k]!), [0, 1, 2].map((k) => c[k]! - a[k]!)] as [number[], number[]];
    const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    return cross.reduce((sum, value, k) => sum + value * corners.reduce((all, i) => all + mixed(normal, i, k), 0), 0);
  };
  for (let pass = 0; pass < 6; pass++) {
    let folded = 0;
    for (let f = 0; f < out.triangles.length; f += 3) {
      const corners = [out.triangles[f]!, out.triangles[f + 1]!, out.triangles[f + 2]!];
      if (facing(corners) > 0) continue;
      folded++;
      for (const i of corners) {
        // At last also the rim, which then lies just over the form.
        if (lifts[i]! > 0 || pass > 2) lifts[i] = Math.max(lifts[i]! * 0.4, rim * 0.5);
        set(i);
      }
    }
    if (folded === 0) return;
  }
}
