import * as MATHS from "../maths/index.ts";
import type { Area, Mark, Marks } from "./areas.ts";
import type { Patches } from "./patches.ts";
import { boneOf, type Hold, HOLDS, rigOf } from "./rig.ts";

/** One material's share of an object as a plain triangle list in object space. */
export interface Part {
  material: MATHS.Material;
  /** It comes from another object, see `use` in contract.ts. That object has its own limits. */
  used: boolean;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  color: Float32Array;
  /** Four bones and their weights for each corner. Only in an object with a rig. */
  bones?: Uint16Array;
  weights?: Float32Array;
  /** The place of each corner on a building, four numbers each, see laid/place.ts. Only with walls and roofs that have it. */
  run?: Float32Array;
  place?: Float32Array;
  /** The pattern of a finer mesh, see patches.ts. */
  patches?: Patches;
  /** What its areas are for the styles, see areas.ts. */
  marks?: Marks;
  areas?: Area[];
}

/** What a corner without a place has: an endless wall high over the ground, with nothing above. */
const NO_PLACE = { run: [-1e4, 1e4, 0, 0], place: [50, 50, -1, 0] } as const;

/** A mesh on its place in the object. `matrix` is null when it stands there already, and `bone` when it has weights of its own. */
interface Piece {
  geometry: MATHS.BufferGeometry;
  matrix: MATHS.Matrix4 | null;
  bone: number | null;
}
const lengthOf = ({ geometry }: Piece) => geometry.index?.count ?? geometry.getAttribute("position").count;
const totalOf = (pieces: readonly Piece[]) => pieces.reduce((sum, piece) => sum + lengthOf(piece), 0);

/** One attribute of all pieces behind each other, one entry for each corner of each triangle. */
function join<T extends Float32Array | Uint16Array>(out: T, pieces: readonly Piece[], name: string, size: number, fallback: readonly number[]): T {
  let at = 0;
  for (const piece of pieces) {
    const { geometry } = piece;
    const [count, attribute, index] = [lengthOf(piece), geometry.getAttribute(name), geometry.index?.array];
    if (!attribute) {
      for (let i = 0; i < count * size; i++) out[at + i] = fallback[i % size]!;
    } else if (attribute instanceof MATHS.BufferAttribute && !attribute.normalized && attribute.itemSize === size) {
      const { array } = attribute;
      if (index) for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) out[at + i * size + c] = array[index[i]! * size + c]!;
      else out.set(array, at);
    } else {
      for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) out[at + i * size + c] = attribute.getComponent(index ? index[i]! : i, c);
    }
    at += count * size;
  }
  return out;
}

/** Moves the points to their places. */
function movePoints(out: Float32Array, pieces: readonly Piece[]): Float32Array {
  let at = 0;
  for (const piece of pieces) {
    const end = at + lengthOf(piece) * 3;
    if (piece.matrix) {
      const m = piece.matrix.elements;
      for (let i = at; i < end; i += 3) {
        const [x, y, z] = [out[i]!, out[i + 1]!, out[i + 2]!];
        out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
        out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
    }
    at = end;
  }
  return out;
}

/** Turns the normals with their pieces. */
function turnNormals(out: Float32Array, pieces: readonly Piece[]): Float32Array {
  const turn = new MATHS.Matrix3();
  let at = 0;
  for (const piece of pieces) {
    const end = at + lengthOf(piece) * 3;
    if (piece.matrix) {
      const m = turn.getNormalMatrix(piece.matrix).elements;
      for (let i = at; i < end; i += 3) {
        const [nx, ny, nz] = [out[i]!, out[i + 1]!, out[i + 2]!];
        const x = m[0] * nx + m[3] * ny + m[6] * nz;
        const y = m[1] * nx + m[4] * ny + m[7] * nz;
        const z = m[2] * nx + m[5] * ny + m[8] * nz;
        const long = Math.sqrt(x * x + y * y + z * z) || 1;
        out[i] = x / long;
        out[i + 1] = y / long;
        out[i + 2] = z / long;
      }
    }
    at = end;
  }
  return out;
}

function joinPlaces(pieces: readonly Piece[]): Pick<Part, "run" | "place"> {
  if (!pieces.some(({ geometry }) => geometry.getAttribute("place"))) return {};
  const total = totalOf(pieces) * 4;
  return { run: join(new Float32Array(total), pieces, "run", 4, NO_PLACE.run), place: join(new Float32Array(total), pieces, "place", 4, NO_PLACE.place) };
}

/** The marks of all pieces, one number for each triangle. */
function joinMarks(pieces: readonly Piece[]): Pick<Part, "marks"> {
  if (!pieces.some(({ geometry }) => geometry.userData.marks)) return {};
  const list: Mark[] = [];
  const of = new Uint16Array(totalOf(pieces) / 3);
  let at = 0;
  for (const piece of pieces) {
    const own = piece.geometry.userData.marks as Marks | undefined;
    own?.of.forEach((n, i) => (of[at + i] = n && list.length + n));
    if (own) list.push(...own.list);
    at += lengthOf(piece) / 3;
  }
  // A number has one byte. Copies of one geometry have the same marks.
  const known = [...new Map(list.map((one) => [JSON.stringify(one), one])).entries()];
  const places = list.map((one) => known.findIndex(([key]) => key === JSON.stringify(one)) + 1);
  return { marks: { list: known.map(([, one]) => one), of: Uint8Array.from(of, (n) => n && places[n - 1]!) } };
}

function fail(node: MATHS.Object3D, problem: string): never {
  throw new Error(`${problem} (mesh "${node.name || node.type}")`);
}

/** The bones of another object are not the bones of this one. What has no weights, or those of another object, follows one bone. */
const isHeld = ({ userData, geometry }: MATHS.Mesh) => (userData.used && !userData.bends) || !geometry.getAttribute("skinIndex");

/** Marks everything in an object as the work of another generator. */
export function markUsed(object: MATHS.Object3D): MATHS.Object3D {
  object.traverse((node) => (node.userData.used = true));
  return object;
}

/** How a used object gives way: `form` moves a point, `hold` tells the bones of the moved point, and `shade` makes it darker. */
export interface Bend {
  form(point: MATHS.Vector3): void;
  hold(point: MATHS.Vector3): Hold;
  shade?(point: MATHS.Vector3): number;
}
/** Cloth of another generator that bends with the bones of this object. The one that `use` keeps stays as it is. */
export function bendUsed(object: MATHS.Object3D, { form, hold, shade }: Bend): MATHS.Object3D {
  object.updateMatrixWorld(true);
  const group = new MATHS.Group();
  const [point, normal, one, two, moved, first, second] = Array.from({ length: 7 }, () => new MATHS.Vector3()) as [MATHS.Vector3, MATHS.Vector3, MATHS.Vector3, MATHS.Vector3, MATHS.Vector3, MATHS.Vector3, MATHS.Vector3];
  const STEP = 1e-4;
  object.traverse((node) => {
    if (!(node instanceof MATHS.Mesh)) return;
    const geometry = (node.geometry as MATHS.BufferGeometry).clone().applyMatrix4(node.matrixWorld);
    const [position, normals, color] = ["position", "normal", "color"].map((name) => geometry.getAttribute(name)) as [MATHS.BufferAttribute, MATHS.BufferAttribute, MATHS.BufferAttribute | undefined];
    const [bones, weights] = [new Uint16Array(position.count * HOLDS), new Float32Array(position.count * HOLDS)];
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      normal.fromBufferAttribute(normals, i);
      if (shade && color) { const by = shade(point); color.setXYZ(i, color.getX(i) * by, color.getY(i) * by, color.getZ(i) * by); }
      // The normal stands on two short ways along the surface, after both have moved.
      one.set(Math.abs(normal.x) < 0.7 ? 1 : 0, Math.abs(normal.x) < 0.7 ? 0 : 1, 0).cross(normal).normalize();
      two.copy(normal).cross(one);
      form(first.copy(point).addScaledVector(one, STEP));
      form(second.copy(point).addScaledVector(two, STEP));
      form(moved.copy(point));
      hold(moved).forEach(([bone, weight], k) => { bones[i * HOLDS + k] = bone; weights[i * HOLDS + k] = weight; });
      normal.copy(first.sub(moved)).cross(second.sub(moved)).normalize();
      position.setXYZ(i, moved.x, moved.y, moved.z);
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    geometry.setAttribute("skinIndex", new MATHS.BufferAttribute(bones, HOLDS));
    geometry.setAttribute("skinWeight", new MATHS.BufferAttribute(weights, HOLDS));
    const mesh = new MATHS.Mesh(geometry, node.material as MATHS.Material);
    mesh.userData.bends = true;
    group.add(mesh);
  });
  return markUsed(group);
}

const STAYS = new MATHS.Matrix4();

function joinHolds(pieces: readonly Piece[]): Pick<Part, "bones" | "weights"> {
  const total = totalOf(pieces) * HOLDS;
  const bones = join(new Uint16Array(total), pieces, "skinIndex", HOLDS, [0, 0, 0, 0]);
  const weights = join(new Float32Array(total), pieces, "skinWeight", HOLDS, [1, 0, 0, 0]);
  let at = 0;
  for (const piece of pieces) {
    const end = at + lengthOf(piece) * HOLDS;
    if (piece.bone !== null) {
      bones.fill(piece.bone, at, end);
      for (let i = at; i < end; i++) weights[i] = (i - at) % HOLDS === 0 ? 1 : 0;
    }
    at = end;
  }
  return { bones, weights };
}

/** How much further off its surface a print lies than it was built, in metres. */
const PRINT = 0.0005;
/** Bakes transforms and joins every mesh that shares a material. */
export function toParts(object: MATHS.Object3D): Part[] {
  object.updateMatrixWorld(true);
  const groups = [new Map<MATHS.Material, Piece[]>(), new Map<MATHS.Material, Piece[]>()] as const;
  const isRigged = rigOf(object) !== null;
  object.traverse((node) => {
    if (!(node instanceof MATHS.Mesh)) {
      if (node instanceof MATHS.Line || node instanceof MATHS.Points) fail(node, "Only meshes are allowed");
      return;
    }
    if (node instanceof MATHS.InstancedMesh) fail(node, "InstancedMesh is not allowed inside an object");
    if (Array.isArray(node.material)) fail(node, "Use one material per mesh");
    if (node.matrixWorld.determinant() <= 0) fail(node, "Mirrored or zero scale turns faces inside out");
    for (const name of ["position", "normal", "uv"]) {
      if (!node.geometry.getAttribute(name)) fail(node, `Geometry has no ${name}`);
    }
    const piece: Piece = { geometry: node.geometry, matrix: node.matrixWorld.equals(STAYS) ? null : node.matrixWorld, bone: isRigged && isHeld(node) ? boneOf(node) : null };
    const own = groups[node.userData.used ? 1 : 0];
    const group = own.get(node.material);
    if (group) group.push(piece);
    else own.set(node.material, [piece]);
  });
  const all = groups.flatMap((own, i) => [...own].map(([material, pieces]) => ({ material, pieces, used: i === 1 })));
  return all.map(({ material, pieces, used }) => {
    const total = totalOf(pieces);
    const position = movePoints(join(new Float32Array(total * 3), pieces, "position", 3, [0, 0, 0]), pieces);
    const normal = turnNormals(join(new Float32Array(total * 3), pieces, "normal", 3, [0, 0, 0]), pieces);
    if (material.userData?.print) for (let i = 0; i < position.length; i++) position[i]! += normal[i]! * PRINT;
    return {
      material,
      used,
      position,
      normal,
      uv: join(new Float32Array(total * 2), pieces, "uv", 2, [0, 0]),
      color: join(new Float32Array(total * 3), pieces, "color", 3, [1, 1, 1]),
      ...(isRigged && joinHolds(pieces)),
      ...joinPlaces(pieces),
      ...joinMarks(pieces),
    };
  });
}

/** What came from `use`, as one shape and the places where it stands. */
export interface Used {
  parts: Part[];
  matrices: MATHS.Matrix4[];
}

/**
 * The same as `toParts`, but the work of other generators stays apart, so the windows of a house are one window and many places.
 * It takes the object to pieces.
 */
export function splitUsed(object: MATHS.Object3D): { own: Part[]; used: Used[] } {
  object.updateMatrixWorld(true);
  const roots: MATHS.Object3D[] = [];
  const visit = (node: MATHS.Object3D): void => void (node.userData.used ? roots.push(node) : node.children.forEach(visit));
  visit(object);
  const found = new Map<string, Used>();
  for (const root of roots) {
    const place = root.matrixWorld.clone();
    if (place.determinant() <= 0) fail(root, "Mirrored or zero scale turns faces inside out");
    const back = place.clone().invert();
    // Copies share their geometry. Their inside can still differ, when somebody turned the wing of a door.
    const names: unknown[] = [];
    root.traverse((node) => {
      if (node instanceof MATHS.Mesh) names.push(node.geometry.id, (node.material as MATHS.Material).id, back.clone().multiply(node.matrixWorld).elements.map((value) => Math.round(value * 1e5)));
    });
    const key = JSON.stringify(names);
    let one = found.get(key);
    if (!one) {
      const alone = root.clone();
      alone.position.set(0, 0, 0);
      alone.quaternion.identity();
      alone.scale.set(1, 1, 1);
      one = { parts: toParts(alone), matrices: [] };
      found.set(key, one);
    }
    one.matrices.push(place);
  }
  for (const root of roots) root.removeFromParent();
  return { own: roots.includes(object) ? [] : toParts(object), used: [...found.values()].filter(({ parts }) => parts.length > 0) };
}

/** For a step that changes the arrays in place. */
export function copyPart({ material, used, position, normal, uv, color, bones, weights, run, place, marks, areas }: Part): Part {
  return { material, used, ...(marks && { marks }), ...(areas && { areas }), position: position.slice(), normal: normal.slice(), uv: uv.slice(), color: color.slice(), ...(bones && weights && { bones: bones.slice(), weights: weights.slice() }), ...(run && place && { run: run.slice(), place: place.slice() }) };
}

/** Gives a geometry the bones of the part it belongs to. */
export function setHolds(geometry: MATHS.BufferGeometry, { bones, weights }: Pick<Part, "bones" | "weights">): MATHS.BufferGeometry {
  if (!bones || !weights) return geometry;
  geometry.setAttribute("skinIndex", new MATHS.BufferAttribute(bones, HOLDS));
  geometry.setAttribute("skinWeight", new MATHS.BufferAttribute(weights, HOLDS));
  return geometry;
}

/** With a puppet its bones hold the mesh. */
export function toMesh(part: Part, puppet?: { mesh(geometry: MATHS.BufferGeometry, material: MATHS.Material): MATHS.Mesh }): MATHS.Mesh {
  const geometry = new MATHS.BufferGeometry();
  geometry.setAttribute("position", new MATHS.BufferAttribute(part.position, 3));
  geometry.setAttribute("normal", new MATHS.BufferAttribute(part.normal, 3));
  geometry.setAttribute("uv", new MATHS.BufferAttribute(part.uv, 2));
  geometry.setAttribute("color", new MATHS.BufferAttribute(part.color, 3));
  setHolds(geometry, part);
  if (part.run && part.place) {
    geometry.setAttribute("run", new MATHS.BufferAttribute(part.run, 4));
    geometry.setAttribute("place", new MATHS.BufferAttribute(part.place, 4));
  }
  if (part.areas) geometry.userData.areas = part.areas;
  if (part.patches) {
    geometry.setAttribute("uv1", new MATHS.BufferAttribute(part.patches.uv, 2));
    geometry.userData.patches = part.patches;
  }
  const mesh = puppet && part.weights ? puppet.mesh(geometry, part.material) : new MATHS.Mesh(geometry, part.material);
  mesh.name = part.material.name;
  mesh.castShadow = mesh.receiveShadow = true;
  // Clear glass lets the light through.
  if (part.material.transparent) mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

export function boundsOf(parts: Part[]): MATHS.Box3 {
  const box = new MATHS.Box3();
  const point = new MATHS.Vector3();
  for (const { position } of parts) {
    for (let i = 0; i < position.length; i += 3) box.expandByPoint(point.fromArray(position, i));
  }
  return box;
}

export function triangleCount(parts: Part[]): number {
  return parts.reduce((sum, part) => sum + part.position.length / 9, 0);
}
