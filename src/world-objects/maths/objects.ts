/** Things that hold other things, and nothing that draws them. */
import { BufferGeometry } from "./geometry.ts";
import { Matrix4 } from "./matrices.ts";
import { Euler, Quaternion } from "./turns.ts";
import { Vector3 } from "./vectors.ts";
import { Ray } from "./forms.ts";

export const [FrontSide, BackSide, DoubleSide] = [0, 1, 2] as const;

let materials = 0;
export class Material {
  readonly id = materials++;
  transparent = false;
  name = "";
  side: number = FrontSide;
  userData: Record<string, unknown> = {};
  dispose(): void {
    // Nothing of it is on a graphics card.
  }
}

export class Object3D {
  declare readonly isObject3D: true;
  name = "";
  type = "Object3D";
  parent: Object3D | null = null;
  children: Object3D[] = [];
  up = new Vector3(0, 1, 0);
  readonly position = new Vector3();
  readonly rotation = new Euler();
  readonly quaternion = new Quaternion();
  readonly scale = new Vector3(1, 1, 1);
  matrix = new Matrix4();
  matrixWorld = new Matrix4();
  matrixAutoUpdate = true;
  /** Everything is calculated again each time, so nobody has to ask for it. */
  matrixWorldNeedsUpdate = false;
  visible = true;
  castShadow = false;
  receiveShadow = false;
  userData: Record<string, unknown> = {};
  constructor() {
    this.rotation.changed = () => this.quaternion.quietly(this.rotation);
    this.quaternion.changed = () => void this.rotation.setFromQuaternion(this.quaternion, undefined, true);
  }
  add(...objects: Object3D[]): this {
    for (const object of objects) {
      object.removeFromParent();
      object.parent = this;
      this.children.push(object);
    }
    return this;
  }
  remove(...objects: Object3D[]): this {
    for (const object of objects) {
      const i = this.children.indexOf(object);
      if (i < 0) continue;
      this.children.splice(i, 1);
      object.parent = null;
    }
    return this;
  }
  clear(): this {
    return this.remove(...this.children);
  }
  removeFromParent(): this {
    this.parent?.remove(this);
    return this;
  }
  updateMatrix(): void {
    this.matrix.compose(this.position, this.quaternion, this.scale);
  }
  /** The kit builds small trees once, so they are simply calculated again. */
  updateWorldMatrix(withParents: boolean, withChildren: boolean): void {
    if (withParents) this.parent?.updateWorldMatrix(true, false);
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    else this.matrixWorld.copy(this.matrix);
    if (withChildren) for (const child of this.children) child.updateWorldMatrix(false, true);
  }
  updateMatrixWorld(_isForced?: boolean): void {
    this.updateWorldMatrix(false, true);
  }
  applyMatrix4(matrix: Matrix4): this {
    if (this.matrixAutoUpdate) this.updateMatrix();
    this.matrix.premultiply(matrix).decompose(this.position, this.quaternion, this.scale);
    return this;
  }
  applyQuaternion(q: Quaternion): this {
    this.quaternion.premultiply(q);
    return this;
  }
  rotateX(angle: number): this { return this.#turn(new Vector3(1, 0, 0), angle); }
  rotateY(angle: number): this { return this.#turn(new Vector3(0, 1, 0), angle); }
  rotateZ(angle: number): this { return this.#turn(new Vector3(0, 0, 1), angle); }
  #turn(axis: Vector3, angle: number): this {
    this.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, angle));
    return this;
  }
  setRotationFromMatrix(m: Matrix4): void {
    this.quaternion.setFromRotationMatrix(m);
  }
  lookAt(target: Vector3): void {
    this.updateWorldMatrix(true, false);
    const turn = new Matrix4().lookAt(target, new Vector3().setFromMatrixPosition(this.matrixWorld), this.up);
    this.quaternion.setFromRotationMatrix(turn);
    if (this.parent) this.quaternion.premultiply(new Quaternion().setFromRotationMatrix(turn.extractRotation(this.parent.matrixWorld)).invert());
  }
  traverse(visit: (object: Object3D) => void): void {
    visit(this);
    for (const child of this.children) child.traverse(visit);
  }
  getObjectByName(name: string): Object3D | undefined {
    if (this.name === name) return this;
    for (const child of this.children) {
      const found = child.getObjectByName(name);
      if (found) return found;
    }
    return undefined;
  }
  getObjectsByProperty(name: string, value: unknown, found: Object3D[] = []): Object3D[] {
    this.traverse((node) => { if ((node as unknown as Record<string, unknown>)[name] === value) found.push(node); });
    return found;
  }
  protected bare(): Object3D {
    return new (this.constructor as new () => Object3D)();
  }
  clone(isDeep = true): this {
    const made = this.bare();
    made.name = this.name;
    made.up.copy(this.up);
    made.position.copy(this.position);
    made.rotation.order = this.rotation.order;
    made.quaternion.copy(this.quaternion);
    made.scale.copy(this.scale);
    made.matrix.copy(this.matrix);
    made.matrixWorld.copy(this.matrixWorld);
    Object.assign(made, { matrixAutoUpdate: this.matrixAutoUpdate, visible: this.visible, castShadow: this.castShadow, receiveShadow: this.receiveShadow });
    made.userData = JSON.parse(JSON.stringify(this.userData)) as Record<string, unknown>;
    if (isDeep) for (const child of this.children) made.add(child.clone());
    return made as this;
  }
}
Object.assign(Object3D.prototype, { isObject3D: true });

export class Group extends Object3D {}
export class Bone extends Object3D {}

export class Mesh<G extends BufferGeometry = BufferGeometry, M extends Material | Material[] = Material | Material[]> extends Object3D {
  declare readonly isMesh: true;
  geometry: G;
  material: M;
  constructor(geometry = new BufferGeometry() as G, material = new Material() as M) {
    super();
    [this.geometry, this.material] = [geometry, material];
  }
  protected override bare(): Object3D {
    return new Mesh(this.geometry, this.material);
  }
}
Object.assign(Mesh.prototype, { isMesh: true });

/** Generators must not make these, and the kit looks for them to say so. */
export class InstancedMesh extends Mesh {}
export class SkinnedMesh extends Mesh {}
export class Line extends Object3D {}
export class Points extends Object3D {}

export interface Intersection {
  distance: number;
  point: Vector3;
  object: Object3D;
}
export class Raycaster {
  ray = new Ray();
  near = 0;
  far = Infinity;
  set(origin: Vector3, direction: Vector3): void {
    this.ray.origin.copy(origin);
    this.ray.direction.copy(direction);
  }
  /** Where the ray meets the triangles, the nearest first. */
  intersectObject(object: Object3D, isDeep = true): Intersection[] {
    const found: Intersection[] = [];
    if (object instanceof Mesh) this.#meet(object as Mesh, found);
    if (isDeep) for (const child of object.children) found.push(...this.intersectObject(child));
    return found.toSorted((a, b) => a.distance - b.distance);
  }
  #meet(mesh: Mesh, found: Intersection[]): void {
    const { geometry, material, matrixWorld } = mesh;
    const back = matrixWorld.clone().invert();
    const ray = new Ray(this.ray.origin.clone().applyMatrix4(back), this.ray.direction.clone().transformDirection(back));
    const position = geometry.getAttribute("position");
    const cornerAt = (i: number) => new Vector3().fromBufferAttribute(position, geometry.index?.getX(i) ?? i);
    const isOneSided = (Array.isArray(material) ? material[0]! : material).side !== DoubleSide;
    for (let i = 0; i < (geometry.index?.count ?? position.count); i += 3) {
      const point = ray.intersectTriangle(cornerAt(i), cornerAt(i + 1), cornerAt(i + 2), isOneSided, new Vector3());
      if (!point) continue;
      const distance = this.ray.origin.distanceTo(point.applyMatrix4(matrixWorld));
      if (distance >= this.near && distance <= this.far) found.push({ distance, point, object: mesh });
    }
  }
}
