/** Matrices, column by column, as WebGPU takes them. */
import type { Angles, Turn } from "./angles.ts";
import type { Nine, Sixteen } from "./numbers.ts";
import { Vector3 } from "./vectors.ts";

/** A quaternion takes the turn of a matrix. */
interface Turning {
  identity(): unknown;
  setFromRotationMatrix(m: Matrix4): unknown;
}

export class Matrix3 {
  elements: Nine = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  /** Row by row, as one writes it. */
  set(...[a, b, c, d, e, f, g, h, i]: Nine): this {
    this.elements = [a, d, g, b, e, h, c, f, i];
    return this;
  }
  clone(): Matrix3 {
    return new Matrix3().copy(this);
  }
  copy({ elements }: Matrix3): this {
    this.elements = [...elements];
    return this;
  }
  setFromMatrix4({ elements: e }: Matrix4): this {
    this.elements = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
    return this;
  }
  makeTranslation(x: number, y: number): this {
    return this.set(1, 0, x, 0, 1, y, 0, 0, 1);
  }
  determinant(): number {
    const [a, b, c, d, e, f, g, h, i] = this.elements;
    return a * e * i - a * f * h - b * d * i + b * f * g + c * d * h - c * e * g;
  }
  invert(): this {
    const [n11, n21, n31, n12, n22, n32, n13, n23, n33] = this.elements;
    const t11 = n33 * n22 - n32 * n23;
    const t12 = n32 * n13 - n33 * n12;
    const t13 = n23 * n12 - n22 * n13;
    const det = n11 * t11 + n21 * t12 + n31 * t13;
    if (det === 0) {
      this.elements.fill(0);
      return this;
    }
    const s = 1 / det;
    this.elements = [
      t11 * s, (n31 * n23 - n33 * n21) * s, (n32 * n21 - n31 * n22) * s,
      t12 * s, (n33 * n11 - n31 * n13) * s, (n31 * n12 - n32 * n11) * s,
      t13 * s, (n21 * n13 - n23 * n11) * s, (n22 * n11 - n21 * n12) * s,
    ];
    return this;
  }
  transpose(): this {
    const [a, b, c, d, e, f, g, h, i] = this.elements;
    this.elements = [a, d, g, b, e, h, c, f, i];
    return this;
  }
  getNormalMatrix(m: Matrix4): this {
    return this.setFromMatrix4(m).invert().transpose();
  }
}

export class Matrix4 {
  elements: Sixteen = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  constructor(...rows: Sixteen | []) {
    if (rows.length > 0) this.set(...(rows as Sixteen));
  }
  /** Row by row, as one writes it. */
  set(...[a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p]: Sixteen): this {
    this.elements = [a, e, i, m, b, f, j, n, c, g, k, o, d, h, l, p];
    return this;
  }
  identity(): this {
    return this.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  }
  clone(): Matrix4 {
    return new Matrix4().copy(this);
  }
  copy({ elements }: Matrix4): this {
    this.elements = [...elements];
    return this;
  }
  fromArray(list: ArrayLike<number>, at = 0): this {
    this.elements = Array.from({ length: 16 }, (_, i) => list[at + i]!) as Sixteen;
    return this;
  }
  toArray(): number[];
  toArray<T extends { [k: number]: number }>(list: T, at?: number): T;
  toArray(list: { [k: number]: number } = [], at = 0): unknown {
    for (let i = 0; i < 16; i++) list[at + i] = this.elements[i]!;
    return list;
  }
  setPosition(x: number | Vector3, y = 0, z = 0): this {
    [this.elements[12], this.elements[13], this.elements[14]] = typeof x === "number" ? [x, y, z] : [x.x, x.y, x.z];
    return this;
  }
  copyPosition({ elements: e }: Matrix4): this {
    return this.setPosition(e[12], e[13], e[14]);
  }
  setFromMatrix3({ elements: e }: Matrix3): this {
    return this.set(e[0], e[3], e[6], 0, e[1], e[4], e[7], 0, e[2], e[5], e[8], 0, 0, 0, 0, 1);
  }
  makeBasis(x: Vector3, y: Vector3, z: Vector3): this {
    return this.set(x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, 0, 0, 0, 1);
  }
  extractBasis(x: Vector3, y: Vector3, z: Vector3): this {
    if (this.affine() === 0) {
      x.set(1, 0, 0);
      y.set(0, 1, 0);
      z.set(0, 0, 1);
      return this;
    }
    for (const [k, axis] of [x, y, z].entries()) axis.setFromMatrixColumn(this, k);
    return this;
  }
  extractRotation(m: Matrix4): this {
    if (m.affine() === 0) return this.identity();
    const [x, y, z] = [0, 1, 2].map((k) => {
      const axis = new Vector3().setFromMatrixColumn(m, k);
      return axis.multiplyScalar(1 / axis.length());
    }) as [Vector3, Vector3, Vector3];
    return this.makeBasis(x, y, z);
  }
  makeTranslation(x: number | Vector3, y = 0, z = 0): this {
    return this.identity().setPosition(x, y, z);
  }
  makeScale(x: number, y: number, z: number): this {
    return this.set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1);
  }
  makeShear(xy: number, xz: number, yx: number, yz: number, zx: number, zy: number): this {
    return this.set(1, yx, zx, 0, xy, 1, zy, 0, xz, yz, 1, 0, 0, 0, 0, 1);
  }
  makeRotationX(angle: number): this {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return this.set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1);
  }
  makeRotationY(angle: number): this {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return this.set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1);
  }
  makeRotationZ(angle: number): this {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return this.set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  }
  makeRotationAxis({ x, y, z }: Vector3, angle: number): this {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const t = 1 - c;
    const [tx, ty] = [t * x, t * y];
    return this.set(tx * x + c, tx * y - s * z, tx * z + s * y, 0, tx * y + s * z, ty * y + c, ty * z - s * x, 0, tx * z - s * y, ty * z + s * x, t * z * z + c, 0, 0, 0, 0, 1);
  }
  makeRotationFromEuler({ x, y, z, order }: Angles): this {
    const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
    if (order === "XYZ") {
      const [ae, af, be, bf] = [a * e, a * f, b * e, b * f];
      return this.set(c * e, -c * f, d, 0, af + be * d, ae - bf * d, -b * c, 0, bf - ae * d, be + af * d, a * c, 0, 0, 0, 0, 1);
    }
    if (order === "YXZ") {
      const [ce, cf, de, df] = [c * e, c * f, d * e, d * f];
      return this.set(ce + df * b, de * b - cf, a * d, 0, a * f, a * e, -b, 0, cf * b - de, df + ce * b, a * c, 0, 0, 0, 0, 1);
    }
    if (order === "ZXY") {
      const [ce, cf, de, df] = [c * e, c * f, d * e, d * f];
      return this.set(ce - df * b, -a * f, de + cf * b, 0, cf + de * b, a * e, df - ce * b, 0, -a * d, b, a * c, 0, 0, 0, 0, 1);
    }
    if (order === "ZYX") {
      const [ae, af, be, bf] = [a * e, a * f, b * e, b * f];
      return this.set(c * e, be * d - af, ae * d + bf, 0, c * f, bf * d + ae, af * d - be, 0, -d, b * c, a * c, 0, 0, 0, 0, 1);
    }
    const [ac, ad, bc, bd] = [a * c, a * d, b * c, b * d];
    if (order === "YZX") return this.set(c * e, bd - ac * f, bc * f + ad, 0, f, a * e, -b * e, 0, -d * e, ad * f + bc, ac - bd * f, 0, 0, 0, 0, 1);
    return this.set(c * e, -f, d * e, 0, ac * f + bd, a * e, ad * f - bc, 0, bc * f - ad, b * e, bd * f + ac, 0, 0, 0, 0, 1);
  }
  makeRotationFromQuaternion(q: Turn): this {
    return this.compose(new Vector3(), q, new Vector3(1, 1, 1));
  }
  lookAt(eye: Vector3, target: Vector3, up: Vector3): this {
    const z = eye.clone().sub(target);
    if (z.lengthSq() === 0) z.z = 1;
    z.normalize();
    const x = up.clone().cross(z);
    if (x.lengthSq() === 0) {
      if (Math.abs(up.z) === 1) z.x += 0.0001;
      else z.z += 0.0001;
      z.normalize();
      x.crossVectors(up, z);
    }
    x.normalize();
    const y = z.clone().cross(x);
    const e = this.elements;
    for (const [k, axis] of [x, y, z].entries()) [e[k * 4], e[k * 4 + 1], e[k * 4 + 2]] = [axis.x, axis.y, axis.z];
    return this;
  }
  multiply(m: Matrix4): this {
    return this.multiplyMatrices(this, m);
  }
  premultiply(m: Matrix4): this {
    return this.multiplyMatrices(m, this);
  }
  multiplyMatrices({ elements: a }: Matrix4, { elements: b }: Matrix4): this {
    const made = Array.from({ length: 16 }, () => 0) as Sixteen;
    for (let column = 0; column < 16; column += 4) {
      for (let row = 0; row < 4; row++) made[column + row] = a[row]! * b[column]! + a[row + 4]! * b[column + 1]! + a[row + 8]! * b[column + 2]! + a[row + 12]! * b[column + 3]!;
    }
    this.elements = made;
    return this;
  }
  multiplyScalar(s: number): this {
    this.elements = this.elements.map((value) => value * s) as Sixteen;
    return this;
  }
  /** The determinant without the last row, which is 0 0 0 1 in all that we make. */
  affine(): number {
    const e = this.elements;
    const [n11, n12, n13, n21, n22, n23, n31, n32, n33] = [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
    const t11 = n22 * n33 - n23 * n32;
    const t12 = n21 * n33 - n23 * n31;
    const t13 = n21 * n32 - n22 * n31;
    return n11 * t11 - n12 * t12 + n13 * t13;
  }
  determinant(): number {
    const [n11, n21, n31, n41, n12, n22, n32, n42, n13, n23, n33, n43, n14, n24, n34, n44] = this.elements;
    const t11 = n23 * n34 - n24 * n33;
    const t12 = n22 * n34 - n24 * n32;
    const t13 = n22 * n33 - n23 * n32;
    const t21 = n21 * n34 - n24 * n31;
    const t22 = n21 * n33 - n23 * n31;
    const t23 = n21 * n32 - n22 * n31;
    return n11 * (n42 * t11 - n43 * t12 + n44 * t13) - n12 * (n41 * t11 - n43 * t21 + n44 * t22) + n13 * (n41 * t12 - n42 * t21 + n44 * t23) - n14 * (n41 * t13 - n42 * t22 + n43 * t23);
  }
  invert(): this {
    const [n11, n21, n31, n41, n12, n22, n32, n42, n13, n23, n33, n43, n14, n24, n34, n44] = this.elements;
    const t1 = n11 * n22 - n21 * n12;
    const t2 = n11 * n32 - n31 * n12;
    const t3 = n11 * n42 - n41 * n12;
    const t4 = n21 * n32 - n31 * n22;
    const t5 = n21 * n42 - n41 * n22;
    const t6 = n31 * n42 - n41 * n32;
    const t7 = n13 * n24 - n23 * n14;
    const t8 = n13 * n34 - n33 * n14;
    const t9 = n13 * n44 - n43 * n14;
    const t10 = n23 * n34 - n33 * n24;
    const t11 = n23 * n44 - n43 * n24;
    const t12 = n33 * n44 - n43 * n34;
    const det = t1 * t12 - t2 * t11 + t3 * t10 + t4 * t9 - t5 * t8 + t6 * t7;
    if (det === 0) {
      this.elements.fill(0);
      return this;
    }
    const s = 1 / det;
    this.elements = [
      (n22 * t12 - n32 * t11 + n42 * t10) * s, (n31 * t11 - n21 * t12 - n41 * t10) * s, (n24 * t6 - n34 * t5 + n44 * t4) * s, (n33 * t5 - n23 * t6 - n43 * t4) * s,
      (n32 * t9 - n12 * t12 - n42 * t8) * s, (n11 * t12 - n31 * t9 + n41 * t8) * s, (n34 * t3 - n14 * t6 - n44 * t2) * s, (n13 * t6 - n33 * t3 + n43 * t2) * s,
      (n12 * t11 - n22 * t9 + n42 * t7) * s, (n21 * t9 - n11 * t11 - n41 * t7) * s, (n14 * t5 - n24 * t3 + n44 * t1) * s, (n23 * t3 - n13 * t5 - n43 * t1) * s,
      (n22 * t8 - n12 * t10 - n32 * t7) * s, (n11 * t10 - n21 * t8 + n31 * t7) * s, (n24 * t2 - n14 * t4 - n34 * t1) * s, (n13 * t4 - n23 * t2 + n33 * t1) * s,
    ];
    return this;
  }
  transpose(): this {
    return this.set(...this.elements);
  }
  scale({ x, y, z }: Vector3): this {
    this.elements = this.elements.map((value, i) => (i < 4 ? value * x : i < 8 ? value * y : i < 12 ? value * z : value)) as Sixteen;
    return this;
  }
  getMaxScaleOnAxis(): number {
    const e = this.elements;
    return Math.sqrt(Math.max(...[0, 4, 8].map((k) => e[k]! * e[k]! + e[k + 1]! * e[k + 1]! + e[k + 2]! * e[k + 2]!)));
  }
  compose({ x: px, y: py, z: pz }: Vector3, { x, y, z, w }: Turn, { x: sx, y: sy, z: sz }: Vector3): this {
    const [x2, y2, z2] = [x + x, y + y, z + z];
    const [xx, xy, xz, yy, yz, zz] = [x * x2, x * y2, x * z2, y * y2, y * z2, z * z2];
    const [wx, wy, wz] = [w * x2, w * y2, w * z2];
    this.elements = [
      (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
      (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
      (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
      px, py, pz, 1,
    ];
    return this;
  }
  decompose(position: Vector3, turn: Turning, scale: Vector3): this {
    position.setFromMatrixPosition(this);
    const det = this.affine();
    if (det === 0) {
      scale.set(1, 1, 1);
      turn.identity();
      return this;
    }
    const lengths = [0, 1, 2].map((k) => new Vector3().setFromMatrixColumn(this, k).length()) as [number, number, number];
    if (det < 0) lengths[0] = -lengths[0];
    const bare = this.clone();
    bare.elements = bare.elements.map((value, i) => (i < 12 && i % 4 < 3 ? value * (1 / lengths[i >> 2]!) : value)) as Sixteen;
    turn.setFromRotationMatrix(bare);
    scale.set(...lengths);
    return this;
  }
  equals({ elements }: Matrix4): boolean {
    return this.elements.every((value, i) => value === elements[i]);
  }
}
