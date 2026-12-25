/** Triangles as lists of numbers. */
import earcut from "../libraries/earcut.js";
import { Box3, Sphere } from "./forms.ts";
import { Matrix3, Matrix4 } from "./matrices.ts";
import { Vector3, type Vector2 } from "./vectors.ts";

export type TypedArray = Float32Array | Float64Array | Uint32Array | Uint16Array | Uint8Array | Uint8ClampedArray | Int32Array | Int16Array | Int8Array;

export class BufferAttribute {
  array: TypedArray;
  itemSize: number;
  normalized: boolean;
  needsUpdate = false;
  constructor(array: TypedArray, itemSize: number, normalized = false) {
    [this.array, this.itemSize, this.normalized] = [array, itemSize, normalized];
  }
  get count(): number {
    return this.array.length / this.itemSize;
  }
  /** Bytes stand for 0 to 1 when they are normalized. */
  #scale(): number {
    const { array } = this;
    if (!this.normalized) return 1;
    return array instanceof Uint8Array || array instanceof Uint8ClampedArray ? 255 : array instanceof Uint16Array ? 65535 : array instanceof Int8Array ? 127 : array instanceof Int16Array ? 32767 : 1;
  }
  getComponent(i: number, k: number): number {
    const value = this.array[i * this.itemSize + k]!;
    return this.normalized ? value / this.#scale() : value;
  }
  setComponent(i: number, k: number, value: number): this {
    this.array[i * this.itemSize + k] = this.normalized ? Math.round(value * this.#scale()) : value;
    return this;
  }
  getX(i: number): number { return this.getComponent(i, 0); }
  getY(i: number): number { return this.getComponent(i, 1); }
  getZ(i: number): number { return this.getComponent(i, 2); }
  getW(i: number): number { return this.getComponent(i, 3); }
  setX(i: number, value: number): this { return this.setComponent(i, 0, value); }
  setY(i: number, value: number): this { return this.setComponent(i, 1, value); }
  setZ(i: number, value: number): this { return this.setComponent(i, 2, value); }
  setW(i: number, value: number): this { return this.setComponent(i, 3, value); }
  setXY(i: number, x: number, y: number): this {
    return this.setX(i, x).setY(i, y);
  }
  setXYZ(i: number, x: number, y: number, z: number): this {
    return this.setXY(i, x, y).setZ(i, z);
  }
  setXYZW(i: number, x: number, y: number, z: number, w: number): this {
    return this.setXYZ(i, x, y, z).setW(i, w);
  }
  #each(change: (v: Vector3) => Vector3): this {
    const v = new Vector3();
    for (let i = 0; i < this.count; i++) {
      change(v.fromBufferAttribute(this, i));
      this.setXYZ(i, v.x, v.y, v.z);
    }
    return this;
  }
  applyMatrix4(m: Matrix4): this {
    return this.#each((v) => v.applyMatrix4(m));
  }
  applyNormalMatrix(m: Matrix3): this {
    return this.#each((v) => v.applyNormalMatrix(m));
  }
  applyMatrix3({ elements: e }: Matrix3): this {
    if (this.itemSize === 3) return this.#each((v) => v.applyMatrix3({ elements: e } as Matrix3));
    for (let i = 0; i < this.count; i++) {
      const [x, y] = [this.getX(i), this.getY(i)];
      this.setXY(i, e[0] * x + e[3] * y + e[6], e[1] * x + e[4] * y + e[7]);
    }
    return this;
  }
  clone(): BufferAttribute {
    return new BufferAttribute(this.array.slice(), this.itemSize, this.normalized);
  }
}
export class Float32BufferAttribute extends BufferAttribute {
  constructor(array: ArrayLike<number>, itemSize: number, normalized = false) {
    super(new Float32Array(array), itemSize, normalized);
  }
}
export class Uint32BufferAttribute extends BufferAttribute {
  constructor(array: ArrayLike<number>, itemSize: number, normalized = false) {
    super(new Uint32Array(array), itemSize, normalized);
  }
}
/** Nothing here is woven together. The name is only for the types of the kit. */
export type InterleavedBufferAttribute = BufferAttribute;

let geometries = 0;
export class BufferGeometry {
  readonly id = geometries++;
  name = "";
  index: BufferAttribute | null = null;
  attributes: Record<string, BufferAttribute> = {};
  boundingBox: Box3 | null = null;
  boundingSphere: Sphere | null = null;
  userData: Record<string, unknown> = {};
  getIndex(): BufferAttribute | null {
    return this.index;
  }
  setIndex(index: BufferAttribute | number[] | null): this {
    this.index = Array.isArray(index) ? new BufferAttribute(index.some((i) => i >= 65535) ? new Uint32Array(index) : new Uint16Array(index), 1) : index;
    return this;
  }
  getAttribute(name: string): BufferAttribute {
    return this.attributes[name]!;
  }
  setAttribute(name: string, attribute: BufferAttribute): this {
    this.attributes[name] = attribute;
    return this;
  }
  deleteAttribute(name: string): this {
    delete this.attributes[name];
    return this;
  }
  hasAttribute(name: string): boolean {
    return this.attributes[name] !== undefined;
  }
  setFromPoints(points: readonly (Vector2 | Vector3)[]): this {
    return this.setAttribute("position", new Float32BufferAttribute(points.flatMap((point) => [point.x, point.y, point instanceof Vector3 ? point.z : 0]), 3));
  }
  applyMatrix4(m: Matrix4): this {
    this.attributes.position?.applyMatrix4(m);
    this.attributes.normal?.applyNormalMatrix(new Matrix3().getNormalMatrix(m));
    if (this.boundingBox) this.computeBoundingBox();
    if (this.boundingSphere) this.computeBoundingSphere();
    return this;
  }
  translate(x: number, y: number, z: number): this { return this.applyMatrix4(new Matrix4().makeTranslation(x, y, z)); }
  scale(x: number, y: number, z: number): this { return this.applyMatrix4(new Matrix4().makeScale(x, y, z)); }
  rotateX(angle: number): this { return this.applyMatrix4(new Matrix4().makeRotationX(angle)); }
  rotateY(angle: number): this { return this.applyMatrix4(new Matrix4().makeRotationY(angle)); }
  rotateZ(angle: number): this { return this.applyMatrix4(new Matrix4().makeRotationZ(angle)); }
  computeBoundingBox(): void {
    this.boundingBox = new Box3().setFromBufferAttribute(this.getAttribute("position"));
  }
  computeBoundingSphere(): void {
    const position = this.getAttribute("position");
    const center = new Box3().setFromBufferAttribute(position).getCenter(new Vector3());
    let most = 0;
    for (let i = 0; i < position.count; i++) most = Math.max(most, center.distanceToSquared(new Vector3().fromBufferAttribute(position, i)));
    this.boundingSphere = new Sphere(center, Math.sqrt(most));
  }
  computeVertexNormals(): void {
    const position = this.getAttribute("position");
    const normal = new BufferAttribute(new Float32Array(position.count * 3), 3);
    const cornerAt = (i: number) => this.index?.getX(i) ?? i;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < (this.index?.count ?? position.count); i += 3) {
      const corners = [cornerAt(i), cornerAt(i + 1), cornerAt(i + 2)] as const;
      for (const [k, point] of [a, b, c].entries()) point.fromBufferAttribute(position, corners[k]!);
      c.sub(b).cross(a.sub(b));
      for (const corner of corners) normal.setXYZ(corner, normal.getX(corner) + c.x, normal.getY(corner) + c.y, normal.getZ(corner) + c.z);
    }
    for (let i = 0; i < normal.count; i++) {
      a.fromBufferAttribute(normal, i).normalize();
      normal.setXYZ(i, a.x, a.y, a.z);
    }
    this.setAttribute("normal", normal);
  }
  toNonIndexed(): BufferGeometry {
    const { index } = this;
    if (!index) return this;
    const made = new BufferGeometry();
    for (const [name, { array, itemSize, normalized }] of Object.entries(this.attributes)) {
      const flat = new (array.constructor as new (length: number) => TypedArray)(index.count * itemSize);
      for (let i = 0; i < index.count; i++) for (let k = 0; k < itemSize; k++) flat[i * itemSize + k] = array[index.getX(i) * itemSize + k]!;
      made.setAttribute(name, new BufferAttribute(flat, itemSize, normalized));
    }
    return made;
  }
  clone(): BufferGeometry {
    const made = new BufferGeometry();
    made.name = this.name;
    made.index = this.index?.clone() ?? null;
    for (const [name, attribute] of Object.entries(this.attributes)) made.setAttribute(name, attribute.clone());
    made.boundingBox = this.boundingBox?.clone() ?? null;
    made.userData = this.userData;
    return made;
  }
  dispose(): void {
    // Nothing of it is on a graphics card.
  }
}

/** Several geometries as one. All have the same attributes. */
export function mergeGeometries(geometries: BufferGeometry[]): BufferGeometry {
  const made = new BufferGeometry();
  const [first] = geometries;
  if (!first) return made;
  if (first.index) {
    let from = 0;
    const index: number[] = [];
    for (const one of geometries) {
      for (let i = 0; i < one.index!.count; i++) index.push(one.index!.getX(i) + from);
      from += one.getAttribute("position").count;
    }
    made.setIndex(index);
  }
  for (const [name, { array, itemSize, normalized }] of Object.entries(first.attributes)) {
    const lists = geometries.map((one) => one.getAttribute(name).array);
    const whole = new (array.constructor as new (length: number) => TypedArray)(lists.reduce((sum, list) => sum + list.length, 0));
    let at = 0;
    for (const list of lists) {
      whole.set(list, at);
      at += list.length;
    }
    made.setAttribute(name, new BufferAttribute(whole, itemSize, normalized));
  }
  return made;
}

/** The first and the last point are the same: one is enough. */
function open(points: readonly Vector2[]): readonly Vector2[] {
  return points.length > 2 && points.at(-1)!.equals(points[0]!) ? points.slice(0, -1) : points;
}
export const ShapeUtils = {
  area(contour: readonly { x: number; y: number }[]): number {
    let sum = 0;
    for (let q = 0, p = contour.length - 1; q < contour.length; p = q++) sum += contour[p]!.x * contour[q]!.y - contour[q]!.x * contour[p]!.y;
    return sum * 0.5;
  },
  isClockWise: (contour: readonly { x: number; y: number }[]): boolean => ShapeUtils.area(contour) < 0,
  triangulateShape(contour: Vector2[], holes: Vector2[][]): number[][] {
    const rings = [open(contour), ...holes.map(open)];
    const starts: number[] = [];
    let count = 0;
    for (const ring of rings) {
      if (count > 0) starts.push(count);
      count += ring.length;
    }
    const found: number[] = earcut(rings.flat().flatMap(({ x, y }) => [x, y]), starts);
    return Array.from({ length: found.length / 3 }, (_, i) => found.slice(i * 3, i * 3 + 3));
  },
};
