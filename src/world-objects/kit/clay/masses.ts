/** The masses that a clay form is made of. Each one says how far a point is from it: below 0 is inside. */
import type { Vector3 } from "../../maths/index.ts";

type V3 = Readonly<Vector3>;

/** A mass, or the part of one that lies near a place. */
export interface Mass {
  /** Over this distance it flows into what was there before, in metres. */
  readonly melt: number;
  /** Takes away instead of adding. */
  readonly cut: boolean;
  /** Its lowest and highest corner. */
  readonly low: readonly number[];
  readonly high: readonly number[];
  far(x: number, y: number, z: number): number;
  /** The part of it that can be closer than `reach` to a point, or nothing. */
  near(x: number, y: number, z: number, reach: number): Mass | null;
}
export interface Melt {
  melt?: number;
  cut?: boolean;
  /** The end of a long form is as round as it is thick, and its light stays smooth. Without it only thin ends are right: thick ones are pushed away from what they melt with. */
  isEven?: boolean;
}

const outside = (low: readonly number[], high: readonly number[], x: number, y: number, z: number): number =>
  Math.hypot(Math.max(low[0]! - x, x - high[0]!, 0), Math.max(low[1]! - y, y - high[1]!, 0), Math.max(low[2]! - z, z - high[2]!, 0));

/** A ball that is stretched along its three axes. */
export class Ball implements Mass {
  readonly melt: number;
  readonly cut: boolean;
  readonly low: readonly number[];
  readonly high: readonly number[];
  /** Middle, then the three axes, each divided by its half length. */
  private readonly n: Float64Array;
  private readonly inner: number;

  constructor(at: V3, axes: readonly [V3, V3, V3], half: readonly [number, number, number], { melt = 0, cut = false }: Melt) {
    [this.melt, this.cut, this.inner] = [melt, cut, Math.min(...half)];
    this.n = new Float64Array([at.x, at.y, at.z, ...axes.flatMap((axis, i) => [axis.x / half[i]!, axis.y / half[i]!, axis.z / half[i]!]), ...half.map((one) => 1 / (one * one))]);
    const reach = (k: "x" | "y" | "z") => Math.hypot(axes[0][k] * half[0], axes[1][k] * half[1], axes[2][k] * half[2]);
    const [x, y, z] = [reach("x"), reach("y"), reach("z")];
    this.low = [at.x - x, at.y - y, at.z - z];
    this.high = [at.x + x, at.y + y, at.z + z];
  }

  far(px: number, py: number, pz: number): number {
    const { n } = this;
    const x = px - n[0]!;
    const y = py - n[1]!;
    const z = pz - n[2]!;
    const a = x * n[3]! + y * n[4]! + z * n[5]!;
    const b = x * n[6]! + y * n[7]! + z * n[8]!;
    const c = x * n[9]! + y * n[10]! + z * n[11]!;
    const round = Math.sqrt(a * a + b * b + c * c);
    const steep = Math.sqrt(a * a * n[12]! + b * b * n[13]! + c * c * n[14]!);
    if (steep < 1e-9) return -this.inner;
    const far = (round * (round - 1)) / steep;
    if (round <= 1 || this.melt === 0) return far;
    return Math.max(far, 2 * Math.max((Math.abs(a) - 1) / Math.sqrt(n[12]!), (Math.abs(b) - 1) / Math.sqrt(n[13]!), (Math.abs(c) - 1) / Math.sqrt(n[14]!)) - this.melt);
  }

  near(x: number, y: number, z: number, reach: number): Mass | null {
    return outside(this.low, this.high, x, y, z) < reach ? this : null;
  }
}

/** A slice of a long form: an oval with its own height over and under the line, and half width, that may be narrower to its top and bottom. */
export interface Slice {
  at: V3;
  /** Both square to the line. */
  up: V3;
  side: V3;
  over: number;
  under: number;
  half: number;
  /** How much narrower it is at the top and at the bottom, 0 to 1. */
  narrow?: readonly [top: number, bottom: number];
}

/** One slice takes 18 numbers. */
const SLICE = 18;

/** A long form through slices: trunk, neck, leg, tail, lip. Its ends are round. */
export class Run implements Mass {
  readonly melt: number;
  readonly cut: boolean;
  private readonly isEven: boolean;
  private readonly n: Float64Array;
  /** For each piece a ball around it: middle and radius. */
  private readonly balls: Float64Array;
  private readonly pieces: readonly number[];
  private readonly last: number;
  /** Where in `pieces` the nearest one was the last time. The next question is mostly close to it. */
  private hint = 0;

  constructor(n: Float64Array, balls: Float64Array, pieces: readonly number[], { melt, cut, isEven }: Required<Melt>) {
    [this.n, this.balls, this.pieces, this.melt, this.cut, this.isEven, this.last] = [n, balls, pieces, melt, cut, isEven, n.length / SLICE - 2];
  }

  /** The box around it is asked only once, for the whole form. */
  private box(pick: 1 | -1): number[] {
    const { n } = this;
    return [0, 1, 2].map((d) => {
      let most = -Infinity;
      for (let s = 0; s < n.length; s += SLICE) most = Math.max(most, n[s + d]! * pick + Math.max(n[s + 12]!, n[s + 13]!, n[s + 14]!));
      return most * pick;
    });
  }
  get low(): number[] {
    return this.box(-1);
  }
  get high(): number[] {
    return this.box(1);
  }

  static through(slices: readonly Slice[], { melt = 0, cut = false, isEven = false }: Melt): Run {
    const n = new Float64Array(slices.length * SLICE);
    slices.forEach(({ at, up, side, over, under, half, narrow = [0, 0] }, i) => {
      const along = up.clone().cross(side).normalize();
      const [before, after] = [slices[Math.max(i - 1, 0)]!.at, slices[Math.min(i + 1, slices.length - 1)]!.at];
      if (along.dot(after.clone().sub(before)) < 0) along.negate();
      n.set([at.x, at.y, at.z, up.x, up.y, up.z, side.x, side.y, side.z, along.x, along.y, along.z, over, under, half, narrow[0], narrow[1], Math.min(over, under, half)], i * SLICE);
    });
    const balls = new Float64Array((slices.length - 1) * 4);
    for (let i = 0; i + 1 < slices.length; i++) {
      const [a, b] = [i * SLICE, (i + 1) * SLICE];
      const reach = Math.max(n[a + 12]!, n[a + 13]!, n[a + 14]!, n[b + 12]!, n[b + 13]!, n[b + 14]!);
      balls.set([(n[a]! + n[b]!) / 2, (n[a + 1]! + n[b + 1]!) / 2, (n[a + 2]! + n[b + 2]!) / 2, Math.hypot(n[a]! - n[b]!, n[a + 1]! - n[b + 1]!, n[a + 2]! - n[b + 2]!) / 2 + reach], i * 4);
    }
    return new Run(n, balls, slices.slice(1).map((_, i) => i), { melt, cut, isEven });
  }

  far(x: number, y: number, z: number): number {
    const { pieces, balls } = this;
    let best = Infinity;
    const start = this.hint;
    for (let turn = -1; turn < pieces.length; turn++) {
      if (turn === start) continue;
      const k = turn < 0 ? start : turn;
      const i = pieces[k]!;
      const dx = x - balls[i * 4]!;
      const dy = y - balls[i * 4 + 1]!;
      const dz = z - balls[i * 4 + 2]!;
      const away = dx * dx + dy * dy + dz * dz;
      if (best < Infinity) {
        // A piece whose ball is further away than the best one cannot be nearer.
        const most = best + balls[i * 4 + 3]!;
        if (most <= 0 || away > most * most) continue;
      }
      let own = this.piece(i, x, y, z, best);
      if (own >= best) continue;
      // In a sharp bend the slices cross each other, and far behind the crossing a point seems to be inside. It is never nearer than the ball.
      const free = Math.sqrt(away) - balls[i * 4 + 3]!;
      if (free > own) own = free;
      if (own < best) {
        best = own;
        this.hint = k;
      }
    }
    return best;
  }

  /** The slice through the point lies between two others, and so do its numbers. Written out, because it is asked a million times.
   * It may stop early when it is not nearer than `best`. */
  private piece(i: number, x: number, y: number, z: number, best: number): number {
    const { n } = this;
    const a = i * SLICE;
    const b = a + SLICE;
    const ax = x - n[a]!;
    const ay = y - n[a + 1]!;
    const az = z - n[a + 2]!;
    const bx = x - n[b]!;
    const by = y - n[b + 1]!;
    const bz = z - n[b + 2]!;
    const from = ax * n[a + 9]! + ay * n[a + 10]! + az * n[a + 11]!;
    const to = -bx * n[b + 9]! - by * n[b + 10]! - bz * n[b + 11]!;
    // Behind both planes: the inner side of a tight bend, or a point beside the piece.
    const t = from <= 0 ? 0 : to <= 0 ? 1 : from / (from + to);
    const s = 1 - t;
    if (t === 0 ? i !== 0 : t === 1 && i !== this.last) {
      // Past an inner end the form is a cap of half its smallest measure, so it is at least this far away.
      const e = t === 0 ? a : b;
      if (-Math.min(t === 0 ? from : to, 0) - 0.5 * n[e + 17]! >= Math.max(best, 0) && n[e + 15]! <= 0.5 && n[e + 16]! <= 0.5) return Infinity;
    }
    const rx = ax * s + bx * t;
    const ry = ay * s + by * t;
    const rz = az * s + bz * t;
    const high = rx * (n[a + 3]! * s + n[b + 3]! * t) + ry * (n[a + 4]! * s + n[b + 4]! * t) + rz * (n[a + 5]! * s + n[b + 5]! * t);
    const wide = rx * (n[a + 6]! * s + n[b + 6]! * t) + ry * (n[a + 7]! * s + n[b + 7]! * t) + rz * (n[a + 8]! * s + n[b + 8]! * t);
    const isOver = high > 0 ? 0 : 1;
    const tall = n[a + 12 + isOver]! * s + n[b + 12 + isOver]! * t;
    const level = high / tall;
    const narrow = n[a + 15 + isOver]! * s + n[b + 15 + isOver]! * t;
    const size = (n[a + 14]! * s + n[b + 14]! * t) * (narrow === 0 ? 1 : Math.max(1 - narrow * Math.min(Math.abs(level), 1) ** 1.6, 0.05));
    const across = wide / size;
    let end = 0;
    let past = 0;
    let beyond = 0;
    // Past an end the form is round.
    if (t === 0 || t === 1) {
      past = Math.min(t === 0 ? from : to, 0);
      const isEnd = t === 0 ? i === 0 : i === this.last;
      const cap = (n[a + 17]! * s + n[b + 17]! * t) * (isEnd ? 1 : 0.5);
      end = past / cap;
      beyond = this.isEven ? -past - cap : -past * 0.5;
    }
    const round = Math.sqrt(level * level + across * across + end * end);
    if (round < 1e-9) return -n[a + 17]!;
    const p = level / tall;
    const q = across / size;
    const r = past === 0 ? 0 : (end * end) / past;
    const far = (round * (round - 1)) / Math.sqrt(p * p + q * q + r * r);
    if (round <= 1 || this.melt === 0) return far;
    // Beside a flat form that is much too small. It is never closer than along one of its axes, and that counts where it no longer melts.
    return Math.max(far, 2 * Math.max(Math.abs(high) - tall, Math.abs(wide) - size, beyond) - this.melt);
  }

  near(x: number, y: number, z: number, reach: number): Mass | null {
    const { balls, pieces } = this;
    const own: number[] = [];
    for (const i of pieces) {
      const most = reach + balls[i * 4 + 3]!;
      if ((x - balls[i * 4]!) ** 2 + (y - balls[i * 4 + 1]!) ** 2 + (z - balls[i * 4 + 2]!) ** 2 < most * most) own.push(i);
    }
    return own.length === 0 ? null : own.length === pieces.length ? this : new Run(this.n, balls, own, { melt: this.melt, cut: this.cut, isEven: this.isEven });
  }
}
