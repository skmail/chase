/** The ends of a piece: what the light and the picture do there comes from the outline of the end alone, so the next piece has the same. */
import { ShapeUtils, Vector2 } from "../../../maths/index.ts";
import type { Shell } from "./mesher.ts";
import type { Triple } from "./skin.ts";

export interface Seam {
  /** Triangles that close an end. The next piece covers them. */
  isCap(triangle: number): boolean;
  /** The way out of the rock at the edge that a triangle has on an end, and the middle of that edge, or null. */
  edgeOf(triangle: number): SeamEdge | null;
  /** The normal of a corner on an end, or null when the triangle has its own. */
  normalAt(triangle: number, vertex: number, own: Triple, crease: number): Triple | null;
}
interface SeamEdge {
  out: Triple;
  middle: Triple;
}
/** Edges of the outline that turn more than the first angle stay sharp, and those that turn less than the second one are round. */
const SHARP = Math.cos((62 * Math.PI) / 180);
const ROUND = Math.cos((38 * Math.PI) / 180);
const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const after = (i: number) => (i % 3 === 2 ? i - 2 : i + 1);

/** The triangles in the plane of an end, and their edges. */
function capsOf({ points, index }: Shell, side: (vertex: number) => number): { caps: Uint8Array; capEdges: Set<string> } {
  const count = index.length / 3;
  const caps = new Uint8Array(count);
  const capEdges = new Set<string>();
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!];
    // Points inside a cap are not on its outline, but they lie in the same plane.
    const [x, y, z] = [points[a * 3]!, points[b * 3]!, points[c * 3]!];
    if (Math.abs(x - y) > 1e-6 || Math.abs(x - z) > 1e-6 || (side(a) || side(b) || side(c)) === 0) continue;
    caps[t] = 1;
    for (const [from, to] of [[a, b], [b, c], [c, a]] as const) capEdges.add(`${from} ${to}`);
  }
  return { caps, capEdges };
}

interface Border {
  out: Triple;
  long: number;
}
/** The normal at a point for each of the two edges that meet there. The sharper the corner, the less one takes from the other. */
function cornerOf(all: readonly Border[]): { out: Triple; normal: Triple }[] {
  return all.map(({ out, long }) => {
    const sum = [0, out[1] * long, out[2] * long];
    for (const other of all) {
      const share = other.out === out ? 0 : Math.min(Math.max((dot(out, other.out) - SHARP) / (ROUND - SHARP), 0), 1) * other.long;
      for (const k of [1, 2] as const) sum[k]! += other.out[k] * share;
    }
    const size = Math.hypot(sum[1]!, sum[2]!) || 1;
    return { out, normal: [0, sum[1]! / size, sum[2]! / size] };
  });
}

export function seamOf(shell: Shell): Seam {
  const { points, index, fixed } = shell;
  const side = (vertex: number) => (fixed[vertex] ? Math.sign(points[vertex * 3]!) : 0);
  const { caps, capEdges } = capsOf(shell, side);
  const edges = new Map<number, SeamEdge>();
  const around = new Map<number, Border[]>();
  for (let i = 0; i < index.length; i++) {
    const t = Math.floor(i / 3);
    const [a, b] = [index[i]!, index[after(i)]!];
    if (caps[t] || side(a) === 0 || side(a) !== side(b) || !capEdges.has(`${b} ${a}`)) continue;
    const [ey, ez] = [points[b * 3 + 1]! - points[a * 3 + 1]!, points[b * 3 + 2]! - points[a * 3 + 2]!];
    const long = Math.hypot(ey, ez) || 1;
    const out: Triple = [0, (-ez * side(a)) / long, (ey * side(a)) / long];
    edges.set(t, { out, middle: [points[a * 3]!, (points[a * 3 + 1]! + points[b * 3 + 1]!) / 2, (points[a * 3 + 2]! + points[b * 3 + 2]!) / 2] });
    for (const vertex of [a, b]) around.set(vertex, [...(around.get(vertex) ?? []), { out, long }]);
  }

  const normals = new Map([...around].map(([vertex, all]) => [vertex, cornerOf(all)]));
  return {
    isCap: (t) => caps[t] === 1,
    edgeOf: (t) => edges.get(t) ?? null,
    normalAt: (t, vertex, own, crease) => {
      const found = caps[t] ? undefined : normals.get(vertex);
      if (!found) return null;
      const like = edges.get(t)?.out;
      const { out, normal } = found.reduce((a, b) => (dot(b.out, like ?? own) > dot(a.out, like ?? own) ? b : a));
      return like || dot(out, own) > crease ? normal : null;
    },
  };
}

/** Two points of an outline are never further apart, and what lies between them is not further off than this. */
const LONGEST = 1.1;
const OFF = 0.012;

const like = (value: number) => Math.round(value * 1e4);
/** The outline from its lowest point on, always the same way round, because the ends of two neighbours run against each other. */
function ordered(ring: readonly number[], points: Float32Array): number[] {
  const at = (i: number) => [points[ring[i]! * 3 + 1]!, points[ring[i]! * 3 + 2]!] as const;
  const first = ring.reduce((best, _, i) => (like(at(i)[0]) - like(at(best)[0]) || like(at(i)[1]) - like(at(best)[1])) < 0 ? i : best, 0);
  const turned = [...ring.slice(first), ...ring.slice(0, first)];
  const area = ring.reduce((sum, _, i) => {
    const [[ay, az], [by, bz]] = [at(i), at((i + 1) % ring.length)];
    return sum + ay * bz - by * az;
  }, 0);
  return area > 0 ? turned : [turned[0]!, ...turned.slice(1).toReversed()];
}

/** Which points of an outline are enough. */
function enough(ring: readonly number[], points: Float32Array): Set<number> {
  const at = (i: number) => [points[ring[i % ring.length]! * 3 + 1]!, points[ring[i % ring.length]! * 3 + 2]!] as const;
  const middle = Math.floor(ring.length / 2);
  const keep = new Set([0, middle]);
  const split = (from: number, to: number) => {
    if (to - from < 2) return;
    const [[ay, az], [by, bz]] = [at(from), at(to)];
    const long = Math.hypot(by - ay, bz - az) || 1e-9;
    let [far, best] = [-1, from + 1];
    for (let i = from + 1; i < to; i++) {
      const [y, z] = at(i);
      const share = Math.min(Math.max(((y - ay) * (by - ay) + (z - az) * (bz - az)) / long ** 2, 0), 1);
      const off = Math.hypot(y - ay - (by - ay) * share, z - az - (bz - az) * share);
      if (off > far + 1e-6) [far, best] = [off, i];
    }
    if (far < OFF && long < LONGEST) return;
    if (far < OFF) best = Math.floor((from + to) / 2);
    keep.add(best % ring.length);
    split(from, best);
    split(best, to);
  };
  split(0, middle);
  split(middle, ring.length);
  return keep;
}

/** The closed outlines among edges, each given by the point after a point. */
function ringsOf(next: ReadonlyMap<number, number>): number[][] {
  const seen = new Set<number>();
  const rings: number[][] = [];
  for (const start of next.keys()) {
    const ring: number[] = [];
    for (let at: number | undefined = start; at !== undefined && !seen.has(at); at = next.get(at)) {
      seen.add(at);
      ring.push(at);
    }
    if (ring.length > 2 && next.get(ring.at(-1)!) === start) rings.push(ring);
  }
  return rings;
}

/** Both outlines, ring by ring. */
function outlines(shell: Shell): number[][] {
  const { points, index, fixed } = shell;
  const side = (vertex: number) => (fixed[vertex] ? Math.sign(points[vertex * 3]!) : 0);
  const { caps, capEdges } = capsOf(shell, side);
  const next = new Map<number, number>();
  for (let i = 0; i < index.length; i++) {
    const [a, b] = [index[i]!, index[after(i)]!];
    if (!caps[Math.floor(i / 3)] && side(a) !== 0 && side(a) === side(b) && capEdges.has(`${b} ${a}`)) next.set(a, b);
  }
  return ringsOf(next);
}

const inside = (p: Vector2, line: readonly Vector2[]) => line.reduce((is, a, i) => {
  const b = line[(i + 1) % line.length]!;
  return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !is : is;
}, false);

/** Closes both ends with as few triangles as their outlines need. */
function closed(rings: readonly number[][], points: Float32Array): number[] {
  const flat = (ring: readonly number[]) => ring.map((i) => new Vector2(points[i * 3 + 2]!, points[i * 3 + 1]!));
  const sided = rings.map((ring) => ({ ring, way: Math.sign(points[ring[0]! * 3]!), line: flat(ring) }));
  // The rock lies on the same side of each ring. A hole therefore runs the other way round.
  const isHole = ({ way, line }: (typeof sided)[number]) => ShapeUtils.area(line) * way < 0;
  const made: number[] = [];
  for (const outer of sided) {
    if (isHole(outer)) continue;
    const holes = sided.filter((one) => one.way === outer.way && isHole(one) && inside(one.line[0]!, outer.line));
    const corners = [outer.ring, ...holes.map(({ ring }) => ring)].flat();
    for (const face of ShapeUtils.triangulateShape(outer.line, holes.map(({ line }) => line))) {
      const [a, b, c] = face.map((i) => corners[i]!) as [number, number, number];
      const area = (points[b * 3 + 1]! - points[a * 3 + 1]!) * (points[c * 3 + 2]! - points[a * 3 + 2]!) - (points[b * 3 + 2]! - points[a * 3 + 2]!) * (points[c * 3 + 1]! - points[a * 3 + 1]!);
      made.push(...(area * outer.way > 0 ? [a, b, c] : [a, c, b]));
    }
  }
  return made;
}

/** Leaves out the points of both outlines that lie on a line with their neighbours, as both pieces at a seam do, and closes the ends anew. */
export function trimmed(shell: Shell): Shell {
  const { points, index, fixed } = shell;
  const { caps } = capsOf(shell, (vertex) => (fixed[vertex] ? Math.sign(points[vertex * 3]!) : 0));
  const rings = outlines(shell);
  const goes = Uint32Array.from(fixed, (_, i) => i);
  for (const ring of rings.map((one) => ordered(one, points))) {
    const kept = [...enough(ring, points)].toSorted((a, b) => a - b);
    kept.forEach((from, k) => {
      const to = kept[k + 1] ?? kept[0]! + ring.length;
      for (let i = from + 1; i < to; i++) goes[ring[i % ring.length]!] = ring[(i - from < to - i ? from : to) % ring.length]!;
    });
  }
  const left = closed(rings.map((ring) => ring.filter((vertex) => goes[vertex] === vertex)), points);
  for (let i = 0; i < index.length; i += 3) {
    if (caps[i / 3]) continue;
    const [a, b, c] = [goes[index[i]!]!, goes[index[i + 1]!]!, goes[index[i + 2]!]!];
    if (a !== b && b !== c && a !== c) left.push(a, b, c);
  }
  return { points, fixed, index: Uint32Array.from(left) };
}

/** The triangles in the plane of an end, those that touch an end, and all others. Only the last ones may change freely. */
export function parted(shell: Shell): { caps: Uint32Array; strip: Uint32Array; rest: Uint32Array } {
  const { points, index, fixed } = shell;
  const { caps } = capsOf(shell, (vertex) => (fixed[vertex] ? Math.sign(points[vertex * 3]!) : 0));
  const kindOf = (t: number) => (caps[t] ? 0 : fixed[index[t * 3]!] || fixed[index[t * 3 + 1]!] || fixed[index[t * 3 + 2]!] ? 1 : 2);
  const [first, second, third] = [0, 1, 2].map((kind) => index.filter((_, i) => kindOf(Math.floor(i / 3)) === kind));
  return { caps: first!, strip: second!, rest: third! };
}

/** Cuts the triangles along level lines, so that a change of colour is a clean line. `at` is the height of a point over the layers. */
export function cutAt({ points, index, fixed }: Shell, at: (s: number, y: number, z: number) => number, line: number): Shell {
  const high = Float32Array.from(fixed, (_, i) => {
    const far = at(points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!) - line;
    return Math.abs(far) < 0.03 ? 0 : far;
  });
  const [moved, held] = [Array.from(points), Array.from(fixed)];
  const made = new Map<string, number>();
  const between = (a: number, b: number): number => {
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    const known = made.get(key);
    if (known !== undefined) return known;
    // Always from the lower number, so both triangles get the same point.
    const [p, q] = a < b ? [a, b] : [b, a];
    const share = high[p]! / (high[p]! - high[q]!);
    for (let k = 0; k < 3; k++) moved.push(points[p * 3 + k]! + (points[q * 3 + k]! - points[p * 3 + k]!) * share);
    held.push(fixed[p] && fixed[q] && points[p * 3] === points[q * 3] ? 1 : 0);
    made.set(key, held.length - 1);
    return held.length - 1;
  };
  const out: number[] = [];
  const add = (ring: readonly number[]) => {
    for (let k = 1; k + 1 < ring.length; k++) out.push(ring[0]!, ring[k]!, ring[k + 1]!);
  };
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
    const [over, under]: [number[], number[]] = [[], []];
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % 3]!;
      if (high[a]! >= 0) over.push(a);
      if (high[a]! <= 0) under.push(a);
      if (high[a]! * high[b]! < 0) {
        const middle = between(a, b);
        over.push(middle);
        under.push(middle);
      }
    });
    if (corners.every((a) => high[a]! >= 0)) add(corners);
    else {
      if (corners.some((a) => high[a]! > 0)) add(over);
      add(under);
    }
  }
  return { points: Float32Array.from(moved), index: Uint32Array.from(out), fixed: Uint8Array.from(held) };
}
