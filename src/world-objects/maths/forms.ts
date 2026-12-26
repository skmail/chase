/** Boxes, balls, planes, triangles, lines and rays. */
import { clamp } from "./numbers.ts";
import type { Matrix4 } from "./matrices.ts";
import { Vector2, Vector3, type Numbers } from "./vectors.ts";

/** An object with everything that stands on it. */
export interface Placed {
  matrixWorld: Matrix4;
  children: Placed[];
  geometry?: { boundingBox: Box3 | null; computeBoundingBox(): void; getAttribute(name: string): Numbers };
  updateWorldMatrix(withParents: boolean, withChildren: boolean): void;
}

export class Box2 {
  min: Vector2;
  max: Vector2;
  constructor(min = new Vector2(Infinity, Infinity), max = new Vector2(-Infinity, -Infinity)) {
    [this.min, this.max] = [min, max];
  }
  expandByPoint({ x, y }: Vector2): this {
    this.min.set(Math.min(this.min.x, x), Math.min(this.min.y, y));
    this.max.set(Math.max(this.max.x, x), Math.max(this.max.y, y));
    return this;
  }
  setFromPoints(points: readonly Vector2[]): this {
    this.min.set(Infinity, Infinity);
    this.max.set(-Infinity, -Infinity);
    for (const point of points) this.expandByPoint(point);
    return this;
  }
  isEmpty(): boolean {
    return this.max.x < this.min.x || this.max.y < this.min.y;
  }
  getSize(target: Vector2): Vector2 {
    return this.isEmpty() ? target.set(0, 0) : target.subVectors(this.max, this.min);
  }
  getCenter(target: Vector2): Vector2 {
    return this.isEmpty() ? target.set(0, 0) : target.addVectors(this.min, this.max).multiplyScalar(0.5);
  }
  containsPoint({ x, y }: Vector2): boolean {
    return x >= this.min.x && x <= this.max.x && y >= this.min.y && y <= this.max.y;
  }
}

export class Box3 {
  min: Vector3;
  max: Vector3;
  constructor(min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)) {
    [this.min, this.max] = [min, max];
  }
  makeEmpty(): this {
    this.min.setScalar(Infinity);
    this.max.setScalar(-Infinity);
    return this;
  }
  isEmpty(): boolean {
    return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z;
  }
  set(min: Vector3, max: Vector3): this {
    this.min.copy(min);
    this.max.copy(max);
    return this;
  }
  clone(): Box3 {
    return new Box3(this.min.clone(), this.max.clone());
  }
  copy({ min, max }: Box3): this {
    return this.set(min, max);
  }
  setFromPoints(points: Iterable<Vector3>): this {
    this.makeEmpty();
    for (const point of points) this.expandByPoint(point);
    return this;
  }
  setFromArray(list: ArrayLike<number>): this {
    this.makeEmpty();
    const point = new Vector3();
    for (let i = 0; i < list.length; i += 3) this.expandByPoint(point.fromArray(list, i));
    return this;
  }
  setFromBufferAttribute(list: Numbers): this {
    this.makeEmpty();
    const point = new Vector3();
    for (let i = 0; i < list.count; i++) this.expandByPoint(point.fromBufferAttribute(list, i));
    return this;
  }
  setFromCenterAndSize(center: Vector3, size: Vector3): this {
    const half = size.clone().multiplyScalar(0.5);
    this.min.copy(center).sub(half);
    this.max.copy(center).add(half);
    return this;
  }
  /** `precise` looks at every corner, and otherwise at the box around each turned box. */
  setFromObject(object: Placed, precise = false): this {
    return this.makeEmpty().expandByObject(object, precise);
  }
  expandByObject(object: Placed, precise = false): this {
    object.updateWorldMatrix(false, false);
    const { geometry } = object;
    if (geometry && precise) {
      const position = geometry.getAttribute("position");
      for (let i = 0; i < position.count; i++) this.expandByPoint(new Vector3().fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld));
    } else if (geometry) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      this.union(geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld));
    }
    for (const child of object.children) this.expandByObject(child, precise);
    return this;
  }
  expandByPoint(point: Vector3): this {
    this.min.min(point);
    this.max.max(point);
    return this;
  }
  expandByVector(v: Vector3): this {
    this.min.sub(v);
    this.max.add(v);
    return this;
  }
  expandByScalar(s: number): this {
    this.min.addScalar(-s);
    this.max.addScalar(s);
    return this;
  }
  union({ min, max }: Box3): this {
    this.min.min(min);
    this.max.max(max);
    return this;
  }
  intersect({ min, max }: Box3): this {
    this.min.max(min);
    this.max.min(max);
    return this.isEmpty() ? this.makeEmpty() : this;
  }
  translate(by: Vector3): this {
    this.min.add(by);
    this.max.add(by);
    return this;
  }
  applyMatrix4(matrix: Matrix4): this {
    if (this.isEmpty()) return this;
    const { min, max } = this;
    const corners = Array.from({ length: 8 }, (_, i) => new Vector3(i & 4 ? max.x : min.x, i & 2 ? max.y : min.y, i & 1 ? max.z : min.z).applyMatrix4(matrix));
    return this.setFromPoints(corners);
  }
  getSize(target: Vector3): Vector3 {
    return this.isEmpty() ? target.set(0, 0, 0) : target.subVectors(this.max, this.min);
  }
  getCenter(target: Vector3): Vector3 {
    return this.isEmpty() ? target.set(0, 0, 0) : target.addVectors(this.min, this.max).multiplyScalar(0.5);
  }
  getBoundingSphere(target: Sphere): Sphere {
    if (this.isEmpty()) return target.set(new Vector3(), -1);
    this.getCenter(target.center);
    target.radius = this.getSize(new Vector3()).length() * 0.5;
    return target;
  }
  clampPoint(point: Vector3, target: Vector3): Vector3 {
    return target.copy(point).clamp(this.min, this.max);
  }
  distanceToPoint(point: Vector3): number {
    return this.clampPoint(point, new Vector3()).distanceTo(point);
  }
  containsPoint({ x, y, z }: Vector3): boolean {
    const { min, max } = this;
    return x >= min.x && x <= max.x && y >= min.y && y <= max.y && z >= min.z && z <= max.z;
  }
  containsBox({ min, max }: Box3): boolean {
    return this.containsPoint(min) && this.containsPoint(max);
  }
  intersectsBox({ min, max }: Box3): boolean {
    return max.x >= this.min.x && min.x <= this.max.x && max.y >= this.min.y && min.y <= this.max.y && max.z >= this.min.z && min.z <= this.max.z;
  }
}

export class Sphere {
  center: Vector3;
  radius: number;
  constructor(center = new Vector3(), radius = -1) {
    [this.center, this.radius] = [center, radius];
  }
  set(center: Vector3, radius: number): this {
    this.center.copy(center);
    this.radius = radius;
    return this;
  }
}

export class Plane {
  normal: Vector3;
  constant: number;
  constructor(normal = new Vector3(1, 0, 0), constant = 0) {
    [this.normal, this.constant] = [normal, constant];
  }
  setFromNormalAndCoplanarPoint(normal: Vector3, point: Vector3): this {
    this.normal.copy(normal);
    this.constant = -point.dot(this.normal);
    return this;
  }
  setFromCoplanarPoints(a: Vector3, b: Vector3, c: Vector3): this {
    return this.setFromNormalAndCoplanarPoint(c.clone().sub(b).cross(a.clone().sub(b)).normalize(), a);
  }
  distanceToPoint(point: Vector3): number {
    return this.normal.dot(point) + this.constant;
  }
}

export class Line3 {
  start: Vector3;
  end: Vector3;
  constructor(start = new Vector3(), end = new Vector3()) {
    [this.start, this.end] = [start, end];
  }
  set(start: Vector3, end: Vector3): this {
    this.start.copy(start);
    this.end.copy(end);
    return this;
  }
  closestPointToPoint(point: Vector3, clampToLine: boolean, target: Vector3): Vector3 {
    const way = this.end.clone().sub(this.start);
    const long = way.dot(way);
    const free = long === 0 ? 0 : way.dot(point.clone().sub(this.start)) / long;
    return target.copy(way).multiplyScalar(clampToLine ? clamp(free, 0, 1) : free).add(this.start);
  }
}

export class Triangle {
  a: Vector3;
  b: Vector3;
  c: Vector3;
  constructor(a = new Vector3(), b = new Vector3(), c = new Vector3()) {
    [this.a, this.b, this.c] = [a, b, c];
  }
  getArea(): number {
    return this.c.clone().sub(this.b).cross(this.a.clone().sub(this.b)).length() * 0.5;
  }
  getNormal(target: Vector3): Vector3 {
    target.subVectors(this.c, this.b).cross(this.a.clone().sub(this.b));
    const long = target.lengthSq();
    return long > 0 ? target.multiplyScalar(1 / Math.sqrt(long)) : target.set(0, 0, 0);
  }
  getMidpoint(target: Vector3): Vector3 {
    return target.addVectors(this.a, this.b).add(this.c).multiplyScalar(1 / 3);
  }
  getPlane(target: Plane): Plane {
    return target.setFromCoplanarPoints(this.a, this.b, this.c);
  }
}

export class Ray {
  origin: Vector3;
  direction: Vector3;
  constructor(origin = new Vector3(), direction = new Vector3(0, 0, -1)) {
    [this.origin, this.direction] = [origin, direction];
  }
  set(origin: Vector3, direction: Vector3): this {
    this.origin.copy(origin);
    this.direction.copy(direction);
    return this;
  }
  at(t: number, target: Vector3): Vector3 {
    return target.copy(this.origin).addScaledVector(this.direction, t);
  }
  intersectPlane({ normal, constant }: Plane, target: Vector3): Vector3 | null {
    const slope = normal.dot(this.direction);
    const away = this.origin.dot(normal) + constant;
    if (slope === 0) return away === 0 ? target.copy(this.origin) : null;
    const t = -away / slope;
    return t >= 0 ? this.at(t, target) : null;
  }
  intersectTriangle(a: Vector3, b: Vector3, c: Vector3, isOneSided: boolean, target: Vector3): Vector3 | null {
    const [from, way] = [this.origin.toArray(), this.direction.toArray()];
    const long = way.map(Math.abs) as [number, number, number];
    // The longest direction becomes z, and the two others turn around with its sign.
    const kz = long[0] >= long[1] && long[0] >= long[2] ? 0 : long[1] >= long[2] ? 1 : 2;
    const [kx, ky] = way[kz]! >= 0 ? [(kz + 1) % 3, (kz + 2) % 3] : [(kz + 2) % 3, (kz + 1) % 3];
    if (way[kz] === 0) return null;
    const [sx, sy, sz] = [way[kx]! / way[kz]!, way[ky]! / way[kz]!, 1 / way[kz]!];
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [a, b, c].map((corner) => {
      const at = corner.toArray().map((value, k) => value - from[k]!) as [number, number, number];
      return [at[kx]! - sx * at[kz]!, at[ky]! - sy * at[kz]!, at[kz]!];
    }) as [[number, number, number], [number, number, number], [number, number, number]];
    const u = cx * by - cy * bx;
    const v = ax * cy - ay * cx;
    const w = bx * ay - by * ax;
    const isBehind = u < 0 || v < 0 || w < 0;
    if (isBehind && (isOneSided || u > 0 || v > 0 || w > 0)) return null;
    const det = u + v + w;
    if (det === 0) return null;
    const scaled = sz * (u * az + v * bz + w * cz);
    return (det > 0 ? scaled < 0 : scaled > 0) ? null : this.at(scaled / det, target);
  }
}
