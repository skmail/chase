/** Smooth lines through points. */
import { clamp } from "./numbers.ts";
import { Matrix4 } from "./matrices.ts";
import { Vector2, Vector3 } from "./vectors.ts";

/** How finely a length is measured. */
const DIVISIONS = 200;

export abstract class Curve<Point extends Vector2 | Vector3> {
  #lengths: number[] | null = null;
  arcLengthDivisions = DIVISIONS;
  abstract getPoint(t: number, target?: Point): Point;

  getPoints(divisions = 5): Point[] {
    return Array.from({ length: divisions + 1 }, (_, i) => this.getPoint(i / divisions));
  }
  getSpacedPoints(divisions = 5): Point[] {
    return Array.from({ length: divisions + 1 }, (_, i) => this.getPointAt(i / divisions));
  }
  getPointAt(share: number, target?: Point): Point {
    return this.getPoint(this.getUtoTmapping(share), target);
  }
  getLength(): number {
    return this.getLengths().at(-1)!;
  }
  getLengths(): number[] {
    const divisions = this.arcLengthDivisions;
    if (this.#lengths?.length === divisions + 1) return this.#lengths;
    const lengths = [0];
    let last = this.getPoint(0);
    let sum = 0;
    for (let i = 1; i <= divisions; i++) {
      const now = this.getPoint(i / divisions);
      sum += (now as Vector3).distanceTo(last as Vector3);
      lengths.push(sum);
      last = now;
    }
    this.#lengths = lengths;
    return lengths;
  }
  updateArcLengths(): void {
    this.#lengths = null;
  }
  /** The place on the curve that lies this share of its length away from the start. */
  getUtoTmapping(share: number): number {
    const lengths = this.getLengths();
    const last = lengths.length - 1;
    const wanted = share * lengths[last]!;
    let [low, high] = [0, last];
    while (low <= high) {
      const i = Math.floor(low + (high - low) / 2);
      const off = lengths[i]! - wanted;
      if (off < 0) low = i + 1;
      else if (off > 0) high = i - 1;
      else {
        high = i;
        break;
      }
    }
    if (lengths[high] === wanted) return high / last;
    const before = lengths[high]!;
    return (high + (wanted - before) / (lengths[high + 1]! - before)) / last;
  }
  getTangent(t: number, target?: Point): Point {
    const [from, to] = [this.getPoint(Math.max(t - 0.0001, 0)), this.getPoint(Math.min(t + 0.0001, 1))] as [Vector3, Vector3];
    const tangent = (target ?? (from instanceof Vector3 ? new Vector3() : new Vector2())) as Vector3;
    return tangent.copy(to).sub(from).normalize() as Point;
  }
  getTangentAt(share: number, target?: Point): Point {
    return this.getTangent(this.getUtoTmapping(share), target);
  }
  /** Directions along the curve that turn as little as they can. */
  computeFrenetFrames(segments: number, closed = false): { tangents: Vector3[]; normals: Vector3[]; binormals: Vector3[] } {
    const tangents = Array.from({ length: segments + 1 }, (_, i) => this.getTangentAt(i / segments, new Vector3() as Point) as Vector3);
    const first = tangents[0]!;
    const [tx, ty, tz] = [Math.abs(first.x), Math.abs(first.y), Math.abs(first.z)];
    const least = Math.min(tx, ty);
    const side = tz <= least ? new Vector3(0, 0, 1) : ty <= tx ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    const vec = first.clone().cross(side).normalize();
    const normals = [first.clone().cross(vec)];
    const binormals = [first.clone().cross(normals[0]!)];
    const turn = new Matrix4();
    for (let i = 1; i <= segments; i++) {
      const normal = normals[i - 1]!.clone();
      vec.crossVectors(tangents[i - 1]!, tangents[i]!);
      if (vec.length() > Number.EPSILON) {
        vec.normalize();
        normal.applyMatrix4(turn.makeRotationAxis(vec, Math.acos(clamp(tangents[i - 1]!.dot(tangents[i]!), -1, 1))));
      }
      normals.push(normal);
      binormals.push(tangents[i]!.clone().cross(normal));
    }
    if (closed) {
      const all = Math.acos(clamp(normals[0]!.dot(normals[segments]!), -1, 1)) / segments;
      const theta = first.dot(vec.crossVectors(normals[0]!, normals[segments]!)) > 0 ? -all : all;
      for (let i = 1; i <= segments; i++) {
        normals[i]!.applyMatrix4(turn.makeRotationAxis(tangents[i]!, theta * i));
        binormals[i]!.crossVectors(tangents[i]!, normals[i]!);
      }
    }
    return { tangents, normals, binormals };
  }
}

type Axis = "x" | "y" | "z";
/** A cubic between two values with the given slopes at both ends. */
function cubic(from: number, to: number, start: number, end: number, t: number): number {
  const t2 = t * t;
  return from + start * t + (-3 * from + 3 * to - 2 * start - end) * t2 + (2 * from - 2 * to + start + end) * (t2 * t);
}

export class CatmullRomCurve3 extends Curve<Vector3> {
  points: Vector3[];
  closed: boolean;
  curveType: "centripetal" | "chordal" | "catmullrom";
  tension: number;
  constructor(points: Vector3[] = [], closed = false, curveType: CatmullRomCurve3["curveType"] = "centripetal", tension = 0.5) {
    super();
    [this.points, this.closed, this.curveType, this.tension] = [points, closed, curveType, tension];
  }
  getPoint(t: number, target = new Vector3()): Vector3 {
    const { points, closed } = this;
    const l = points.length;
    const p = (l - (closed ? 0 : 1)) * t;
    let i = Math.floor(p);
    let weight = p - i;
    if (closed) i += i > 0 ? 0 : (Math.floor(Math.abs(i) / l) + 1) * l;
    else if (weight === 0 && i === l - 1) [i, weight] = [l - 2, 1];
    const [p1, p2] = [points[i % l]!, points[(i + 1) % l]!];
    const p0 = closed || i > 0 ? points[(i - 1) % l]! : points[0]!.clone().sub(points[1]!).add(points[0]!);
    const p3 = closed || i + 2 < l ? points[(i + 2) % l]! : points[l - 1]!.clone().sub(points[l - 2]!).add(points[l - 1]!);
    if (this.curveType === "catmullrom") {
      const along = (k: Axis) => cubic(p1[k], p2[k], this.tension * (p2[k] - p0[k]), this.tension * (p3[k] - p1[k]), weight);
      return target.set(along("x"), along("y"), along("z"));
    }
    const power = this.curveType === "chordal" ? 0.5 : 0.25;
    const apart = (a: Vector3, b: Vector3) => Math.pow(a.distanceToSquared(b), power);
    let [d0, d1, d2] = [apart(p0, p1), apart(p1, p2), apart(p2, p3)];
    if (d1 < 1e-4) d1 = 1;
    if (d0 < 1e-4) d0 = d1;
    if (d2 < 1e-4) d2 = d1;
    const along = (k: Axis) => {
      const [x0, x1, x2, x3] = [p0[k], p1[k], p2[k], p3[k]];
      const start = ((x1 - x0) / d0 - (x2 - x0) / (d0 + d1) + (x2 - x1) / d1) * d1;
      const end = ((x2 - x1) / d1 - (x3 - x1) / (d1 + d2) + (x3 - x2) / d2) * d1;
      return cubic(x1, x2, start, end, weight);
    };
    return target.set(along("x"), along("y"), along("z"));
  }
}

export class LineCurve3 extends Curve<Vector3> {
  v1: Vector3;
  v2: Vector3;
  constructor(v1 = new Vector3(), v2 = new Vector3()) {
    super();
    [this.v1, this.v2] = [v1, v2];
  }
  getPoint(t: number, target = new Vector3()): Vector3 {
    return t === 1 ? target.copy(this.v2) : target.copy(this.v2).sub(this.v1).multiplyScalar(t).add(this.v1);
  }
  override getPointAt(share: number, target?: Vector3): Vector3 {
    return this.getPoint(share, target);
  }
  override getTangent(_t: number, target = new Vector3()): Vector3 {
    return target.subVectors(this.v2, this.v1).normalize();
  }
}

export class QuadraticBezierCurve3 extends Curve<Vector3> {
  v0: Vector3;
  v1: Vector3;
  v2: Vector3;
  constructor(v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3()) {
    super();
    [this.v0, this.v1, this.v2] = [v0, v1, v2];
  }
  getPoint(t: number, target = new Vector3()): Vector3 {
    const k = 1 - t;
    const along = (axis: Axis) => k * k * this.v0[axis] + 2 * k * t * this.v1[axis] + t * t * this.v2[axis];
    return target.set(along("x"), along("y"), along("z"));
  }
}

export class CubicBezierCurve3 extends Curve<Vector3> {
  v0: Vector3;
  v1: Vector3;
  v2: Vector3;
  v3: Vector3;
  constructor(v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3()) {
    super();
    [this.v0, this.v1, this.v2, this.v3] = [v0, v1, v2, v3];
  }
  getPoint(t: number, target = new Vector3()): Vector3 {
    const k = 1 - t;
    const along = (axis: Axis) => k * k * k * this.v0[axis] + 3 * k * k * t * this.v1[axis] + 3 * k * t * t * this.v2[axis] + t * t * t * this.v3[axis];
    return target.set(along("x"), along("y"), along("z"));
  }
}

export class SplineCurve extends Curve<Vector2> {
  points: Vector2[];
  constructor(points: Vector2[] = []) {
    super();
    this.points = points;
  }
  getPoint(t: number, target = new Vector2()): Vector2 {
    const { points } = this;
    const p = (points.length - 1) * t;
    const i = Math.floor(p);
    const w = p - i;
    const last = points.length - 1;
    const [p0, p1, p2, p3] = [points[i === 0 ? i : i - 1]!, points[i]!, points[i > last - 1 ? last : i + 1]!, points[i > last - 2 ? last : i + 2]!];
    const along = (k: "x" | "y") => {
      const [v0, v1] = [(p2[k] - p0[k]) * 0.5, (p3[k] - p1[k]) * 0.5];
      const w2 = w * w;
      return (2 * p1[k] - 2 * p2[k] + v0 + v1) * (w * w2) + (-3 * p1[k] + 3 * p2[k] - 2 * v0 - v1) * w2 + v0 * w + p1[k];
    };
    return target.set(along("x"), along("y"));
  }
}

/** Curves one after the other. */
export class CurvePath<Point extends Vector2 | Vector3> extends Curve<Point> {
  curves: Curve<Point>[] = [];
  #ends: number[] | null = null;
  add(curve: Curve<Point>): void {
    this.curves.push(curve);
  }
  getCurveLengths(): number[] {
    if (this.#ends?.length === this.curves.length) return this.#ends;
    let sum = 0;
    this.#ends = this.curves.map((curve) => (sum += curve.getLength()));
    return this.#ends;
  }
  override getLength(): number {
    return this.getCurveLengths().at(-1)!;
  }
  getPoint(t: number, target?: Point): Point {
    const way = t * this.getLength();
    const ends = this.getCurveLengths();
    const i = ends.findIndex((end) => end >= way);
    const curve = this.curves[i]!;
    const long = curve.getLength();
    return curve.getPointAt(long === 0 ? 0 : 1 - (ends[i]! - way) / long, target);
  }
  override getSpacedPoints(divisions = 40): Point[] {
    return this.getPoints(divisions);
  }
  override getPoints(divisions = 12): Point[] {
    return Array.from({ length: divisions + 1 }, (_, i) => this.getPoint(i / divisions));
  }
}
