/** Rotations, as angles and as quaternions. */
import { turnOf, type Angles, type EulerOrder, type Turn } from "./angles.ts";
import { clamp } from "./numbers.ts";
import { Matrix4 } from "./matrices.ts";
import type { Vector3 } from "./vectors.ts";

const nobody = (): void => undefined;
/** Away from the two places where two of the angles are the same. */
const isFree = (value: number) => Math.abs(value) < 0.9999999;

export class Euler {
  #x: number;
  #y: number;
  #z: number;
  #order: EulerOrder;
  /** An object hears when somebody turns it. */
  changed: () => void = nobody;
  constructor(x = 0, y = 0, z = 0, order: EulerOrder = "XYZ") {
    [this.#x, this.#y, this.#z, this.#order] = [x, y, z, order];
  }
  get x(): number { return this.#x; }
  get y(): number { return this.#y; }
  get z(): number { return this.#z; }
  get order(): EulerOrder { return this.#order; }
  set x(value: number) { this.set(value, this.#y, this.#z); }
  set y(value: number) { this.set(this.#x, value, this.#z); }
  set z(value: number) { this.set(this.#x, this.#y, value); }
  set order(value: EulerOrder) { this.set(this.#x, this.#y, this.#z, value); }
  set(x: number, y: number, z: number, order = this.#order): this {
    this.quietly(x, y, z, order);
    this.changed();
    return this;
  }
  quietly(x: number, y: number, z: number, order: EulerOrder): void {
    [this.#x, this.#y, this.#z, this.#order] = [x, y, z, order];
  }
  clone(): Euler {
    return new Euler(this.#x, this.#y, this.#z, this.#order);
  }
  copy({ x, y, z, order }: Euler): this {
    return this.set(x, y, z, order);
  }
  setFromQuaternion(q: Quaternion, order = this.#order, isQuiet = false): this {
    return this.setFromRotationMatrix(new Matrix4().makeRotationFromQuaternion(q), order, isQuiet);
  }
  setFromRotationMatrix({ elements: e }: Matrix4, order = this.#order, isQuiet = false): this {
    const [m11, m12, m13] = [e[0], e[4], e[8]];
    const [m21, m22, m23] = [e[1], e[5], e[9]];
    const [m31, m32, m33] = [e[2], e[6], e[10]];
    const { atan2, asin } = Math;
    const angles: Record<EulerOrder, () => [number, number, number]> = {
      XYZ: () => [isFree(m13) ? atan2(-m23, m33) : atan2(m32, m22), asin(clamp(m13, -1, 1)), isFree(m13) ? atan2(-m12, m11) : 0],
      YXZ: () => [asin(-clamp(m23, -1, 1)), isFree(m23) ? atan2(m13, m33) : atan2(-m31, m11), isFree(m23) ? atan2(m21, m22) : 0],
      ZXY: () => [asin(clamp(m32, -1, 1)), isFree(m32) ? atan2(-m31, m33) : 0, isFree(m32) ? atan2(-m12, m22) : atan2(m21, m11)],
      ZYX: () => [isFree(m31) ? atan2(m32, m33) : 0, asin(-clamp(m31, -1, 1)), isFree(m31) ? atan2(m21, m11) : atan2(-m12, m22)],
      YZX: () => [isFree(m21) ? atan2(-m23, m22) : 0, isFree(m21) ? atan2(-m31, m11) : atan2(m13, m33), asin(clamp(m21, -1, 1))],
      XZY: () => [isFree(m12) ? atan2(m32, m22) : atan2(-m23, m33), isFree(m12) ? atan2(m13, m11) : 0, asin(-clamp(m12, -1, 1))],
    };
    this.quietly(...angles[order](), order);
    if (!isQuiet) this.changed();
    return this;
  }
}

export class Quaternion {
  #x: number;
  #y: number;
  #z: number;
  #w: number;
  changed: () => void = nobody;
  constructor(x = 0, y = 0, z = 0, w = 1) {
    [this.#x, this.#y, this.#z, this.#w] = [x, y, z, w];
  }
  get x(): number { return this.#x; }
  get y(): number { return this.#y; }
  get z(): number { return this.#z; }
  get w(): number { return this.#w; }
  set x(value: number) { this.set(value, this.#y, this.#z, this.#w); }
  set y(value: number) { this.set(this.#x, value, this.#z, this.#w); }
  set z(value: number) { this.set(this.#x, this.#y, value, this.#w); }
  set w(value: number) { this.set(this.#x, this.#y, this.#z, value); }
  set(x: number, y: number, z: number, w: number): this {
    this.#x = x;
    this.#y = y;
    this.#z = z;
    this.#w = w;
    this.changed();
    return this;
  }
  /** For an object, whose angles are the source this time. */
  quietly(euler: Euler): void {
    const { changed } = this;
    this.changed = nobody;
    this.setFromEuler(euler);
    this.changed = changed;
  }
  clone(): Quaternion {
    return new Quaternion(this.#x, this.#y, this.#z, this.#w);
  }
  copy({ x, y, z, w }: Turn): this {
    return this.set(x, y, z, w);
  }
  identity(): this {
    return this.set(0, 0, 0, 1);
  }
  setFromEuler(euler: Angles): this {
    return this.copy(turnOf(euler));
  }
  setFromAxisAngle({ x, y, z }: Vector3, angle: number): this {
    const s = Math.sin(angle / 2);
    return this.set(x * s, y * s, z * s, Math.cos(angle / 2));
  }
  setFromRotationMatrix({ elements: e }: Matrix4): this {
    const [m11, m12, m13] = [e[0], e[4], e[8]];
    const [m21, m22, m23] = [e[1], e[5], e[9]];
    const [m31, m32, m33] = [e[2], e[6], e[10]];
    const trace = m11 + m22 + m33;
    if (trace > 0) {
      const s = 0.5 / Math.sqrt(trace + 1);
      return this.set((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s);
    }
    if (m11 > m22 && m11 > m33) {
      const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
      return this.set(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s);
    }
    if (m22 > m33) {
      const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
      return this.set((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s);
    }
    const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
    return this.set((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s);
  }
  setFromUnitVectors(from: Vector3, to: Vector3): this {
    const r = from.dot(to) + 1;
    if (r >= 1e-8) this.set(from.y * to.z - from.z * to.y, from.z * to.x - from.x * to.z, from.x * to.y - from.y * to.x, r);
    else if (Math.abs(from.x) > Math.abs(from.z)) this.set(-from.y, from.x, 0, 0);
    else this.set(0, -from.z, from.y, 0);
    return this.normalize();
  }
  dot({ x, y, z, w }: Quaternion): number {
    return this.#x * x + this.#y * y + this.#z * z + this.#w * w;
  }
  angleTo(q: Quaternion): number {
    return 2 * Math.acos(Math.abs(clamp(this.dot(q), -1, 1)));
  }
  conjugate(): this {
    return this.set(-this.#x, -this.#y, -this.#z, this.#w);
  }
  invert(): this {
    return this.set(-this.#x, -this.#y, -this.#z, this.#w);
  }
  length(): number {
    return Math.sqrt(this.dot(this));
  }
  normalize(): this {
    const length = this.length();
    if (length === 0) return this.identity();
    const l = 1 / length;
    return this.set(this.#x * l, this.#y * l, this.#z * l, this.#w * l);
  }
  multiply(q: Quaternion): this {
    return this.multiplyQuaternions(this, q);
  }
  premultiply(q: Quaternion): this {
    return this.multiplyQuaternions(q, this);
  }
  multiplyQuaternions({ x: ax, y: ay, z: az, w: aw }: Quaternion, { x: bx, y: by, z: bz, w: bw }: Quaternion): this {
    return this.set(ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz);
  }
  slerp(q: Quaternion, t: number): this {
    const found = this.dot(q);
    const [side, dot] = found < 0 ? [-1, -found] : [1, found];
    let [s, u] = [1 - t, t];
    if (dot < 0.9995) {
      const theta = Math.acos(dot);
      const sin = Math.sin(theta);
      s = Math.sin(s * theta) / sin;
      u = Math.sin(u * theta) / sin;
    }
    this.set(this.#x * s + side * q.x * u, this.#y * s + side * q.y * u, this.#z * s + side * q.z * u, this.#w * s + side * q.w * u);
    return dot < 0.9995 ? this : this.normalize();
  }
  slerpQuaternions(a: Quaternion, b: Quaternion, t: number): this {
    return this.copy(a).slerp(b, t);
  }
  fromArray(list: ArrayLike<number>, at = 0): this {
    return this.set(list[at]!, list[at + 1]!, list[at + 2]!, list[at + 3]!);
  }
  toArray(): [number, number, number, number];
  toArray<T extends { [k: number]: number }>(list: T, at?: number): T;
  toArray(list: { [k: number]: number } = [], at = 0): unknown {
    for (const [k, value] of [this.#x, this.#y, this.#z, this.#w].entries()) list[at + k] = value;
    return list;
  }
  equals(q: Quaternion): boolean {
    return q.x === this.#x && q.y === this.#y && q.z === this.#z && q.w === this.#w;
  }
}
