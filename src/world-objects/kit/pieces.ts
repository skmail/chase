/** Finds the pieces of an object that move as one, from its corners in some stances. moves.ts makes bones from them. */
import type { Part } from "./mesh.ts";
import { HOLDS } from "./rig.ts";

/** Largest distance of a corner to its place, in metres, for a piece that is whole, and for one that goes with a bone that is there already. */
const WHOLE = 0.0004;
const SAME = 0.0001;
/** The same for a corner of a piece that bends, such as a spring or a strap. */
const BENT = 0.0025;
/** What moves less than this stands still. */
export const STILL = 0.00002;
/** A graphics card gets the number of a bone in one byte. */
const MOST_BONES = 250;

/** A turn (x, y, z, w) and the shift after it. */
export type Stance = readonly [x: number, y: number, z: number, w: number, a: number, b: number, c: number];
export const AT_REST: Stance = [0, 0, 0, 1, 0, 0, 0];

export function carry([x, y, z, w, a, b, c]: Stance, px: number, py: number, pz: number, out: number[]): void {
  const [tx, ty, tz] = [2 * (y * pz - z * py), 2 * (z * px - x * pz), 2 * (x * py - y * px)];
  out[0] = px + w * tx + y * tz - z * ty + a;
  out[1] = py + w * ty + z * tx - x * tz + b;
  out[2] = pz + w * tz + x * ty - y * tx + c;
}

/** The turn and shift that bring these corners from `from` to `to` best (Horn). */
export function fit(from: Float32Array, to: Float32Array, corners: readonly number[]): Stance {
  const [a, b] = [[0, 0, 0], [0, 0, 0]];
  for (const i of corners) for (let k = 0; k < 3; k++) {
    a[k]! += from[i * 3 + k]! / corners.length;
    b[k]! += to[i * 3 + k]! / corners.length;
  }
  const s = new Float64Array(9);
  let size = 0;
  for (const i of corners) for (let r = 0; r < 3; r++) {
    const x = from[i * 3 + r]! - a[r]!;
    size += x * x;
    for (let c = 0; c < 3; c++) s[r * 3 + c]! += x * (to[i * 3 + c]! - b[c]!);
  }
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = s as unknown as [number, number, number, number, number, number, number, number, number];
  // The strongest direction of this matrix is the turn. Its squares bring it out fast.
  const more = size * 1.8 + 1e-15;
  let m = [xx + yy + zz + more, yz - zy, zx - xz, xy - yx, yz - zy, xx - yy - zz + more, xy + yx, zx + xz, zx - xz, xy + yx, yy - xx - zz + more, yz + zy, xy - yx, zx + xz, yz + zy, zz - xx - yy + more];
  for (let n = 0; n < 26; n++) {
    const big = Math.max(...m.map(Math.abs)) || 1;
    const p = m.map((v) => v / big);
    m = p.map((_, i) => { const [r, c] = [i & 12, i & 3]; return p[r]! * p[c]! + p[r + 1]! * p[c + 4]! + p[r + 2]! * p[c + 8]! + p[r + 3]! * p[c + 12]!; });
  }
  const row = [0, 1, 2, 3].reduce((best, r) => (m[r * 5]! > m[best * 5]! ? r : best), 0) * 4;
  const long = Math.hypot(m[row]!, m[row + 1]!, m[row + 2]!, m[row + 3]!) || 1;
  const turn = [m[row + 1]! / long, m[row + 2]! / long, m[row + 3]! / long, m[row]! / long] as const;
  const middle: number[] = [];
  carry([...turn, 0, 0, 0], a[0]!, a[1]!, a[2]!, middle);
  return [...turn, b[0]! - middle[0]!, b[1]! - middle[1]!, b[2]! - middle[2]!];
}

/** Every corner of a piece that bends has two bones, so everybody sees that it bends. */
const LITTLE = 0.002;

/** One part in all stances. The first one is at rest. */
type Seen = Float32Array[];
/** Whether these corners go with a bone, in every stance. It stops at the first one that does not. */
function goesWith(seen: Seen, corners: readonly number[], bone: readonly Stance[], most: number): boolean {
  const out: number[] = [];
  const rest = seen[0]!;
  for (let k = 1; k < seen.length; k++) {
    const there = seen[k]!;
    for (const i of corners) {
      carry(bone[k]!, rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!, out);
      if (Math.abs(out[0]! - there[i * 3]!) > most || Math.abs(out[1]! - there[i * 3 + 1]!) > most || Math.abs(out[2]! - there[i * 3 + 2]!) > most) return false;
    }
  }
  return true;
}

/** Corners that are at one place in every stance belong together, and so do the corners of a triangle. Gives lists of corners, the largest first. */
function piecesOf(seen: Seen, some?: readonly number[]): number[][] {
  const count = seen[0]!.length / 3;
  const parent = new Int32Array(count).map((_, i) => i);
  const top = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const known = new Map<number, number>();
  const all = some ?? Array.from({ length: count }, (_, i) => i);
  for (const i of all) {
    let [low, high] = [17, 31];
    for (const position of seen) for (let k = 0; k < 3; k++) {
      const value = Math.round(position[i * 3 + k]! * 1e5);
      low = Math.imul(low ^ value, 0x9e3779b1) ^ (low >>> 13);
      high = Math.imul(high + value, 0x85ebca6b) ^ (high >>> 15);
    }
    const key = (low >>> 0) * 2 ** 21 + (high >>> 11);
    const other = known.get(key);
    if (other === undefined) known.set(key, i);
    else parent[top(i)] = top(other);
    if (i % 3) parent[top(i)] = top(i - (i % 3));
  }
  const groups = new Map<number, number[]>();
  for (const i of all) {
    const own = groups.get(top(i));
    if (own) own.push(i);
    else groups.set(top(i), [i]);
  }
  return [...groups.values()].toSorted((a, b) => b.length - a.length);
}

/** Between two bones: how much each corner follows the first one. Null when a corner goes another way. */
function between(seen: Seen, corners: readonly number[], a: readonly Stance[], b: readonly Stance[]): number[] | null {
  const [p, q]: [number[], number[]] = [[], []];
  const rest = seen[0]!;
  const shares: number[] = [];
  for (const i of corners) {
    let [along, long] = [0, 0];
    const gaps: number[] = [];
    for (let k = 1; k < seen.length; k++) {
      carry(a[k]!, rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!, p);
      carry(b[k]!, rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!, q);
      for (let d = 0; d < 3; d++) {
        const [way, own] = [p[d]! - q[d]!, seen[k]![i * 3 + d]! - q[d]!];
        along += way * own;
        long += way * way;
        gaps.push(way, own);
      }
    }
    const share = long > 0 ? Math.min(Math.max(along / long, LITTLE), 1 - LITTLE) : LITTLE;
    for (let n = 0; n < gaps.length; n += 2) if (Math.abs(gaps[n + 1]! - share * gaps[n]!) > BENT) return null;
    shares.push(share);
  }
  return shares;
}

export interface Body {
  /** One for each stance. */
  stances: Stance[];
  /** Some of its corners, to measure with: the part and the corner. */
  corners: [part: number, corner: number][];
}
const KEPT = 60;
/** For a strap: the most stiff ends, the triangles that show them, and the fewest corners of one. */
const MOST_ENDS = 12;
const SEEDS = 60;
const LEAST_END = 9;
/** Something that stretches does that between one of the first bodies, which are the largest, and any other one. */
const MOST_PAIRED = 14;

/** The corners of all triangles that move. */
function movingIn(seen: Seen): number[] {
  const rest = seen[0]!;
  const moving: number[] = [];
  const moves = (there: Float32Array, i: number) => {
    for (let k = i; k < i + 9; k++) if (Math.abs(there[k]! - rest[k]!) > STILL) return true;
    return false;
  };
  for (let i = 0; i < rest.length; i += 9) if (seen.some((there) => moves(there, i))) moving.push(i / 3, i / 3 + 1, i / 3 + 2);
  return moving;
}

/** Finds the bodies that move as one, and gives each corner its body. */
class Holder {
  readonly bodies: Body[];
  readonly holds: { bones: Uint16Array; weights: Float32Array }[];
  private readonly seenIn: Seen[];

  constructor(seenIn: Seen[]) {
    this.seenIn = seenIn;
    this.bodies = [{ stances: seenIn[0]!.map(() => AT_REST), corners: [] }];
    this.holds = seenIn.map(([rest]) => {
      const count = (rest!.length / 3) * HOLDS;
      return { bones: new Uint16Array(count), weights: new Float32Array(count).map((_, i) => (i % HOLDS === 0 ? 1 : 0)) };
    });
  }

  private give(part: number, corners: readonly number[], body: number): void {
    for (const i of corners) this.holds[part]!.bones[i * HOLDS] = body;
    const { corners: kept } = this.bodies[body]!;
    const step = Math.max(Math.floor(corners.length / KEPT), 1);
    for (let i = 0; i < corners.length && kept.length < KEPT * 4; i += step) kept.push([part, corners[i]!]);
  }
  /** With a body that is there already. */
  join(part: number, corners: readonly number[]): boolean {
    const found = this.bodies.findIndex(({ stances }) => goesWith(this.seenIn[part]!, corners, stances, SAME));
    if (found >= 0) this.give(part, corners, found);
    return found >= 0;
  }
  /** As a body of its own. */
  begin(part: number, corners: readonly number[]): boolean {
    const stances = this.stancesOf(part, corners);
    if (!goesWith(this.seenIn[part]!, corners, stances, WHOLE)) return false;
    this.add(part, stances, corners);
    return true;
  }
  private add(part: number, stances: Stance[], corners: readonly number[]): void {
    this.bodies.push({ stances, corners: [] });
    this.give(part, corners, this.bodies.length - 1);
  }
  private stancesOf(part: number, corners: readonly number[]): Stance[] {
    const seen = this.seenIn[part]!;
    return seen.map((there, k) => (k === 0 ? AT_REST : fit(seen[0]!, there, corners)));
  }
  /** Between two bodies, as a spring between a plate and the ground. */
  stretch(part: number, corners: readonly number[]): boolean {
    const { bodies } = this;
    const { bones, weights } = this.holds[part]!;
    for (let a = 1; a < bodies.length; a++) for (let b = 0; b < Math.min(a, MOST_PAIRED); b++) {
      const shares = between(this.seenIn[part]!, corners, bodies[a]!.stances, bodies[b]!.stances);
      if (!shares) continue;
      shares.forEach((share, n) => {
        bones.set([a, b], corners[n]! * HOLDS);
        weights.set([share, 1 - share], corners[n]! * HOLDS);
      });
      return true;
    }
    return false;
  }
  /** The largest group of these corners that goes as one, shown by a triangle of the piece. */
  private stiffIn(part: number, piece: readonly number[], open: readonly number[]): { stances: Stance[]; corners: number[] } | null {
    const seen = this.seenIn[part]!;
    const step = Math.max(Math.floor(piece.length / 3 / SEEDS), 1);
    let best: { stances: Stance[]; corners: number[] } | null = null;
    for (let n = 0; n < piece.length; n += step * 3) {
      const three = piece.slice(n, n + 3);
      if (!three.some((i) => open.includes(i))) continue;
      const stances = this.stancesOf(part, three);
      const corners = goesWith(seen, three, stances, WHOLE) ? open.filter((i) => goesWith(seen, [i], stances, WHOLE)) : [];
      if (corners.length > (best?.corners.length ?? LEAST_END - 1)) best = { stances, corners };
    }
    return best;
  }
  /** A strap with stiff ends: some of its triangles show how each end goes, and what is between them stretches. Gives what is left. */
  bend(part: number, piece: readonly number[]): number[] {
    let open = piece.filter((i) => !this.join(part, [i]));
    for (let n = 0; n < MOST_ENDS && open.length > 0; n++) {
      const end = this.stiffIn(part, piece, open);
      if (!end) break;
      this.add(part, end.stances, end.corners);
      const taken = new Set(end.corners);
      open = open.filter((i) => !taken.has(i));
    }
    return open.filter((i) => !this.stretch(part, [i]));
  }
}

/** Finds the bodies that move as one, and holds each corner of the parts at rest. Says why when it cannot. */
export function hold(rest: Part[], seenIn: Seen[]): Body[] | string {
  const holder = new Holder(seenIn);
  const pieces = seenIn.flatMap((seen, part) => piecesOf(seen, movingIn(seen)).map((corners): [number, number[]] => [part, corners])).toSorted((a, b) => b[1].length - a[1].length);
  const left: typeof pieces = [];
  for (const [part, corners] of pieces) {
    if (!holder.join(part, corners) && !holder.begin(part, corners)) left.push([part, corners]);
    if (holder.bodies.length > MOST_BONES) return `more than ${MOST_BONES} pieces move, each in its own way`;
  }
  for (const [part, corners] of left) {
    // Two bodies that touch in a point look like one piece. Their triangles part them.
    const bent: number[] = [];
    for (let n = 0; n < corners.length; n += 3) if (!holder.join(part, corners.slice(n, n + 3))) bent.push(...corners.slice(n, n + 3));
    if (bent.length === 0 || holder.stretch(part, bent)) continue;
    const [lost] = holder.bend(part, bent);
    if (lost === undefined) continue;
    const { position, material } = rest[part]!;
    return `a piece of "${material.name}" with ${bent.length / 3} triangles changes its form, at ${[0, 1, 2].map((k) => position[lost * 3 + k]!.toFixed(3)).join()}`;
  }
  rest.forEach((part, i) => Object.assign(part, holder.holds[i]));
  return holder.bodies;
}
