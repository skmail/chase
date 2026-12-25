/**
 * The head of a predator: a wide skull, a narrow snout that stands out of its front, and two planes between them that look forward and
 * hold the eyes. A section is a line through named points: chin, lower jaw, edge of the upper lip, side, edge of the bridge, crown.
 * The outline from the side stays that of `Species.head`. This gives only what one sees from the front.
 */
import { clamp, curve, type HeadForm, mix, type Section, smooth, type V3 } from "./skin.ts";
import type { HeadRow, SkullShape } from "./species.ts";

/** Where the named points lie on the way from the belly line (0) to the back line (28). Points of the lip lie close, so it has an edge. */
const HALF = 28;
const [CHIN, JAW, LIP, SIDE, EDGE] = [5, 9, 10, 14, 21];
type Point = readonly [half: number, level: number];
interface Knot {
  at: number;
  point: Point;
}

/** A soft line through points at uneven distances. `ends` are the directions at the first and the last one. */
function through(knots: readonly Knot[], ends: readonly [Point, Point], u: number): Point {
  let i = 0;
  while (i < knots.length - 2 && u > knots[i + 1]!.at) i++;
  const slope = (n: number, k: 0 | 1) => (knots[n + 1]!.point[k] - knots[n]!.point[k]) / (knots[n + 1]!.at - knots[n]!.at);
  const way = (n: number, k: 0 | 1) => {
    if (n === 0) return ends[0][k];
    if (n === knots.length - 1) return ends[1][k];
    const [before, after] = [knots[n]!.at - knots[n - 1]!.at, knots[n + 1]!.at - knots[n]!.at];
    return (slope(n - 1, k) * after + slope(n, k) * before) / (before + after);
  };
  const [a, b] = [knots[i]!, knots[i + 1]!];
  const long = b.at - a.at;
  const t = clamp((u - a.at) / long);
  const of = (k: 0 | 1) => {
    const [p, q, m, n] = [a.point[k], b.point[k], way(i, k) * long, way(i + 1, k) * long];
    return p + t * (m + t * (3 * (q - p) - 2 * m - n + t * (2 * (p - q) + m + n)));
  };
  return [of(0), of(1)];
}

/** The socket of one eye, in the space of the animal. */
export interface Socket {
  middle: V3;
  /** Where the eye looks, the way to its outer corner, and up. */
  out: V3;
  along: V3;
  up: V3;
}

export class SkullForm implements HeadForm {
  private readonly shape: SkullShape;
  private readonly poll: number;
  /** Metres for one height of the withers, with the size of the head in them. */
  readonly size: number;
  private readonly sockets: readonly Socket[];

  constructor(shape: SkullShape, rows: readonly HeadRow[], headLength: number, sections: readonly Section[], poll: number, size: number) {
    [this.shape, this.poll, this.size] = [shape, poll, size];
    // The front of the head is one stiff piece. Two known ways on it give its axes.
    const [i, j] = [4, 8];
    const [a, b] = [rows[i]!, rows[j]!];
    const [from, to] = [sections[poll + 1 + i]!, sections[poll + 1 + j]!];
    const [x1, y1, x2, y2] = [(b[0] - a[0]) * headLength, b[1] - a[1], (a[2] - a[0]) * headLength, -a[3] - a[1]];
    const [one, two] = [to.top.clone().sub(from.top), from.bottom.clone().sub(from.top)];
    const det = (x1 * y2 - x2 * y1) * size;
    const ahead = one.clone().multiplyScalar(y2 / det).addScaledVector(two, -y1 / det);
    const over = two.clone().multiplyScalar(x1 / det).addScaledVector(one, -x2 / det);
    const { eye } = shape;
    const zero = from.top.clone().addScaledVector(ahead, -a[0] * headLength * size).addScaledVector(over, -a[1] * size);
    this.sockets = [1, -1].map((left) => {
      const side = from.side.clone().multiplyScalar(left);
      const flat = ahead.clone().multiplyScalar(Math.cos(eye.up)).addScaledVector(over, Math.sin(eye.up));
      const out = flat.clone().multiplyScalar(Math.cos(eye.turn)).addScaledVector(side, Math.sin(eye.turn));
      const level = side.clone().multiplyScalar(Math.cos(eye.turn)).addScaledVector(flat, -Math.sin(eye.turn));
      const straight = over.clone().addScaledVector(out, -over.dot(out)).normalize();
      const middle = zero.clone().addScaledVector(ahead, eye.x * size).addScaledVector(over, eye.y * size).addScaledVector(side, eye.z * size);
      const along = level.clone().multiplyScalar(Math.cos(eye.roll)).addScaledVector(straight, Math.sin(eye.roll));
      return { middle, out, along, up: straight.clone().multiplyScalar(Math.cos(eye.roll)).addScaledVector(level, -Math.sin(eye.roll)) };
    });
  }

  socket(left: number): Socket {
    return this.sockets[left > 0 ? 0 : 1]!;
  }

  /** The named numbers of a section, and between two of them. */
  private row(key: number): number[] {
    const { rows } = this.shape;
    const at = clamp(key - this.poll - 1, 0, rows.length - 1);
    const i = Math.min(Math.floor(at), rows.length - 2);
    const t = at - i;
    const [a, b, c, d] = [rows[Math.max(i - 1, 0)]!, rows[i]!, rows[i + 1]!, rows[Math.min(i + 2, rows.length - 1)]!];
    // Seen from above, the end of the snout is round.
    if (i === rows.length - 2) return b.map((value, k) => mix(value, c[k]!, k % 2 === 0 ? 1 - Math.sqrt(1 - t * t * 0.98) : t));
    return b.map((_, k) => curve(a[k]!, b[k]!, c[k]!, d[k]!, t));
  }

  /** 0 on the neck, 1 on the head. */
  share(key: number): number {
    return smooth(this.poll - 0.2, this.poll + 1.7, key);
  }

  at(key: number, angle: number, { top, bottom, side }: Section): V3 {
    const [wide, wideAt, edge, edgeAt, lip, lipAt, jaw, , chin] = this.row(key) as [number, number, number, number, number, number, number, number, number];
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    const [u, left] = [(Math.abs(turn) / Math.PI) * HALF, Math.sign(turn) || 1];
    const drop = 0.05;
    const step = smooth(0, 0.006, lip - jaw);
    const [lipPoint, jawPoint]: [Point, Point] = [[lip, lipAt], [jaw, lipAt - drop]];
    const free = (a: Point, b: Point, over: number): Point => [(b[0] - a[0]) / over, (b[1] - a[1]) / over];
    const seam = free(jawPoint, lipPoint, LIP - JAW);
    const soft = (own: Point): Point => [mix(seam[0], own[0], Math.max(step, 0.7)), mix(seam[1], own[1], Math.max(step, 0.7))];
    let point: Point;
    if (u >= LIP) {
      const [sidePoint, edgePoint]: [Point, Point] = [[wide, wideAt], [edge, edgeAt]];
      point = through([{ at: LIP, point: lipPoint }, { at: SIDE, point: sidePoint }, { at: EDGE, point: edgePoint }, { at: HALF, point: [0, 1] }], [soft(free(lipPoint, sidePoint, SIDE - LIP)), [(-edge / (HALF - EDGE)) * 1.35, 0]], u);
    } else if (u >= JAW) {
      const t = u - JAW;
      point = [mix(jaw, lip, t), mix(jawPoint[1], lipAt, t)];
    } else {
      const chinPoint: Point = [chin, Math.min(-0.86, (jawPoint[1] - 1) / 2)];
      point = through([{ at: 0, point: [0, -1] }, { at: CHIN, point: chinPoint }, { at: JAW, point: jawPoint }], [[(chin / CHIN) * 1.35, 0], soft(free(chinPoint, jawPoint, JAW - CHIN))], u);
    }
    const [half, level] = point;
    const at = bottom.clone().lerp(top, (level + 1) / 2).addScaledVector(side, left * Math.max(half, 0) * this.size);
    return this.carve(at, left);
  }

  /** Lays the plane of the eye into the head, with the brow bone over it and the cheekbone under it. */
  private carve(at: V3, left: number): V3 {
    const { middle, out, along, up } = this.socket(left);
    const { eye } = this.shape;
    const rel = at.clone().sub(middle).divideScalar(this.size);
    const [x, y, z] = [rel.dot(along), rel.dot(up), rel.dot(out)];
    const [wide, high] = [eye.half * 2.1, eye.half * 1.75];
    const near = Math.exp(-(((x / wide) ** 2 + (y / high) ** 2) ** 1.6));
    const reach = Math.exp(-((z / (eye.half * 4)) ** 4));
    const bone = (px: number, py: number, w: number, h: number) => Math.exp(-(((x - px * eye.half) / (w * eye.half)) ** 2) - ((y - py * eye.half) / (h * eye.half)) ** 2);
    const brow = eye.brow * bone(-0.1, 1.55, 1.5, 0.75);
    const cheek = eye.cheek * bone(1.5, -1.7, 1.5, 1.1);
    // Under the lids the skin makes room for the ball.
    const pit = 0.42 * eye.half * smooth(1.85, 1.35, Math.hypot(x / eye.half, y / (eye.half * 0.85)));
    return at.addScaledVector(out, (-z * near - pit + brow + cheek) * reach * this.size);
  }
}
