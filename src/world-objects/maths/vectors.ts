/** Points and directions. Every result has the same digits as in the viewer, or an object would come out as another one. */
import { turnOf, type Angles, type Turn } from "./angles.ts";
import { clamp, type Nine, type Sixteen } from "./numbers.ts";

/** Every matrix is one of these. */
export interface Matrix3Like {
  elements: Nine;
}
export interface Matrix4Like {
  elements: Sixteen;
}

/** Numbers behind each other, several for each corner. */
export interface Numbers {
  count: number;
  getX(i: number): number;
  getY(i: number): number;
  getZ(i: number): number;
}

export class Vector2 {
  declare readonly isVector2: true;
  x: number;
  y: number;
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
  set(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  clone(): Vector2 {
    return new Vector2(this.x, this.y);
  }
  copy({ x, y }: { x: number; y: number }): this {
    return this.set(x, y);
  }
  add(v: Vector2): this {
    return this.set(this.x + v.x, this.y + v.y);
  }
  sub(v: Vector2): this {
    return this.set(this.x - v.x, this.y - v.y);
  }
  subVectors(a: Vector2, b: Vector2): this {
    return this.set(a.x - b.x, a.y - b.y);
  }
  addVectors(a: Vector2, b: Vector2): this {
    return this.set(a.x + b.x, a.y + b.y);
  }
  addScaledVector(v: Vector2, s: number): this {
    return this.set(this.x + v.x * s, this.y + v.y * s);
  }
  multiply(v: Vector2): this {
    return this.set(this.x * v.x, this.y * v.y);
  }
  multiplyScalar(s: number): this {
    return this.set(this.x * s, this.y * s);
  }
  divideScalar(s: number): this {
    return this.multiplyScalar(1 / s);
  }
  negate(): this {
    return this.set(-this.x, -this.y);
  }
  dot(v: Vector2): number {
    return this.x * v.x + this.y * v.y;
  }
  cross(v: Vector2): number {
    return this.x * v.y - this.y * v.x;
  }
  lengthSq(): number {
    return this.x * this.x + this.y * this.y;
  }
  length(): number {
    return Math.sqrt(this.lengthSq());
  }
  normalize(): this {
    return this.divideScalar(this.length() || 1);
  }
  setLength(length: number): this {
    return this.normalize().multiplyScalar(length);
  }
  angle(): number {
    return Math.atan2(-this.y, -this.x) + Math.PI;
  }
  angleTo(v: Vector2): number {
    const denominator = Math.sqrt(this.lengthSq() * v.lengthSq());
    return denominator === 0 ? Math.PI / 2 : Math.acos(clamp(this.dot(v) / denominator, -1, 1));
  }
  distanceToSquared(v: Vector2): number {
    const [dx, dy] = [this.x - v.x, this.y - v.y];
    return dx * dx + dy * dy;
  }
  distanceTo(v: Vector2): number {
    return Math.sqrt(this.distanceToSquared(v));
  }
  lerp(v: Vector2, t: number): this {
    return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t);
  }
  lerpVectors(a: Vector2, b: Vector2, t: number): this {
    return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  }
  rotateAround({ x: cx, y: cy }: Vector2, angle: number): this {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const [x, y] = [this.x - cx, this.y - cy];
    return this.set(x * c - y * s + cx, x * s + y * c + cy);
  }
  equals(v: Vector2): boolean {
    return v.x === this.x && v.y === this.y;
  }
  toArray(): [number, number] {
    return [this.x, this.y];
  }
  *[Symbol.iterator](): Generator<number> {
    yield this.x;
    yield this.y;
  }
}

export class Vector3 {
  declare readonly isVector3: true;
  x: number;
  y: number;
  z: number;
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  setScalar(value: number): this {
    return this.set(value, value, value);
  }
  setX(x: number): this {
    this.x = x;
    return this;
  }
  setY(y: number): this {
    this.y = y;
    return this;
  }
  setZ(z: number): this {
    this.z = z;
    return this;
  }
  setComponent(k: number, value: number): this {
    if (k === 0) this.x = value;
    else if (k === 1) this.y = value;
    else this.z = value;
    return this;
  }
  getComponent(k: number): number {
    return k === 0 ? this.x : k === 1 ? this.y : this.z;
  }
  clone(): Vector3 {
    return new Vector3(this.x, this.y, this.z);
  }
  copy({ x, y, z }: { x: number; y: number; z: number }): this {
    return this.set(x, y, z);
  }
  add(v: Vector3): this {
    return this.set(this.x + v.x, this.y + v.y, this.z + v.z);
  }
  addScalar(s: number): this {
    return this.set(this.x + s, this.y + s, this.z + s);
  }
  addVectors(a: Vector3, b: Vector3): this {
    return this.set(a.x + b.x, a.y + b.y, a.z + b.z);
  }
  addScaledVector(v: Vector3, s: number): this {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }
  sub(v: Vector3): this {
    return this.set(this.x - v.x, this.y - v.y, this.z - v.z);
  }
  subScalar(s: number): this {
    return this.set(this.x - s, this.y - s, this.z - s);
  }
  subVectors(a: Vector3, b: Vector3): this {
    return this.set(a.x - b.x, a.y - b.y, a.z - b.z);
  }
  multiply(v: Vector3): this {
    return this.set(this.x * v.x, this.y * v.y, this.z * v.z);
  }
  multiplyScalar(s: number): this {
    return this.set(this.x * s, this.y * s, this.z * s);
  }
  multiplyVectors(a: Vector3, b: Vector3): this {
    return this.set(a.x * b.x, a.y * b.y, a.z * b.z);
  }
  divide(v: Vector3): this {
    return this.set(this.x / v.x, this.y / v.y, this.z / v.z);
  }
  divideScalar(s: number): this {
    return this.multiplyScalar(1 / s);
  }
  negate(): this {
    return this.set(-this.x, -this.y, -this.z);
  }
  min(v: Vector3): this {
    return this.set(Math.min(this.x, v.x), Math.min(this.y, v.y), Math.min(this.z, v.z));
  }
  max(v: Vector3): this {
    return this.set(Math.max(this.x, v.x), Math.max(this.y, v.y), Math.max(this.z, v.z));
  }
  clamp(low: Vector3, high: Vector3): this {
    return this.set(clamp(this.x, low.x, high.x), clamp(this.y, low.y, high.y), clamp(this.z, low.z, high.z));
  }
  round(): this {
    return this.set(Math.round(this.x), Math.round(this.y), Math.round(this.z));
  }
  dot(v: Vector3): number {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }
  cross(v: Vector3): this {
    return this.crossVectors(this, v);
  }
  crossVectors(a: Vector3, b: Vector3): this {
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  }
  lengthSq(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  length(): number {
    return Math.sqrt(this.lengthSq());
  }
  normalize(): this {
    return this.divideScalar(this.length() || 1);
  }
  setLength(length: number): this {
    return this.normalize().multiplyScalar(length);
  }
  clampLength(low: number, high: number): this {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(clamp(length, low, high));
  }
  lerp(v: Vector3, t: number): this {
    return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t);
  }
  lerpVectors(a: Vector3, b: Vector3, t: number): this {
    return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  }
  projectOnVector(v: Vector3): this {
    const denominator = v.lengthSq();
    if (denominator === 0) return this.set(0, 0, 0);
    const scalar = v.dot(this) / denominator;
    return this.copy(v).multiplyScalar(scalar);
  }
  projectOnPlane(normal: Vector3): this {
    return this.sub(this.clone().projectOnVector(normal));
  }
  reflect(normal: Vector3): this {
    return this.sub(normal.clone().multiplyScalar(2 * this.dot(normal)));
  }
  angleTo(v: Vector3): number {
    const denominator = Math.sqrt(this.lengthSq() * v.lengthSq());
    return denominator === 0 ? Math.PI / 2 : Math.acos(clamp(this.dot(v) / denominator, -1, 1));
  }
  distanceToSquared(v: Vector3): number {
    const [dx, dy, dz] = [this.x - v.x, this.y - v.y, this.z - v.z];
    return dx * dx + dy * dy + dz * dz;
  }
  distanceTo(v: Vector3): number {
    return Math.sqrt(this.distanceToSquared(v));
  }
  applyMatrix3({ elements: e }: Matrix3Like): this {
    const { x, y, z } = this;
    return this.set(e[0] * x + e[3] * y + e[6] * z, e[1] * x + e[4] * y + e[7] * z, e[2] * x + e[5] * y + e[8] * z);
  }
  applyNormalMatrix(m: Matrix3Like): this {
    return this.applyMatrix3(m).normalize();
  }
  applyMatrix4({ elements: e }: Matrix4Like): this {
    const { x, y, z } = this;
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    return this.set((e[0] * x + e[4] * y + e[8] * z + e[12]) * w, (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, (e[2] * x + e[6] * y + e[10] * z + e[14]) * w);
  }
  transformDirection({ elements: e }: Matrix4Like): this {
    const { x, y, z } = this;
    return this.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).normalize();
  }
  applyQuaternion({ x: qx, y: qy, z: qz, w: qw }: Turn): this {
    const { x: vx, y: vy, z: vz } = this;
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);
    return this.set(vx + qw * tx + qy * tz - qz * ty, vy + qw * ty + qz * tx - qx * tz, vz + qw * tz + qx * ty - qy * tx);
  }
  applyAxisAngle(axis: Vector3, angle: number): this {
    const s = Math.sin(angle / 2);
    return this.applyQuaternion({ x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) });
  }
  applyEuler(euler: Angles): this {
    return this.applyQuaternion(turnOf(euler));
  }
  setFromMatrixPosition({ elements: e }: Matrix4Like): this {
    return this.set(e[12], e[13], e[14]);
  }
  setFromMatrixColumn({ elements }: Matrix4Like, column: number): this {
    return this.fromArray(elements, column * 4);
  }
  setFromMatrixScale(m: Matrix4Like): this {
    const [x, y, z] = [0, 1, 2].map((k) => this.setFromMatrixColumn(m, k).length()) as [number, number, number];
    return this.set(x, y, z);
  }
  setFromSphericalCoords(radius: number, phi: number, theta: number): this {
    const flat = Math.sin(phi) * radius;
    return this.set(flat * Math.sin(theta), Math.cos(phi) * radius, flat * Math.cos(theta));
  }
  fromArray(list: ArrayLike<number>, at = 0): this {
    return this.set(list[at]!, list[at + 1]!, list[at + 2]!);
  }
  fromBufferAttribute(list: Numbers, i: number): this {
    return this.set(list.getX(i), list.getY(i), list.getZ(i));
  }
  toArray(): [number, number, number];
  toArray<T extends { [k: number]: number }>(list: T, at?: number): T;
  toArray(list: { [k: number]: number } = [], at = 0): unknown {
    list[at] = this.x;
    list[at + 1] = this.y;
    list[at + 2] = this.z;
    return list;
  }
  equals(v: Vector3): boolean {
    return v.x === this.x && v.y === this.y && v.z === this.z;
  }
  *[Symbol.iterator](): Generator<number> {
    yield this.x;
    yield this.y;
    yield this.z;
  }
}
Object.assign(Vector2.prototype, { isVector2: true });
Object.assign(Vector3.prototype, { isVector3: true });
