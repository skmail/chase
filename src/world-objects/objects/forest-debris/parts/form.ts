/** A mesh with shared corners, so that moss and bark can grow on it. Tubes for branches and twigs, and skins that lie on them. */
import * as MATHS from "../../../maths/index.ts";
import { coverOf } from "../../../kit/growth.ts";
import { framesOf, type Frame, type Skin, type Tint } from "../../../kit/shape.ts";

export type V3 = MATHS.Vector3;
export const v3 = (x: number, y: number, z: number): V3 => new MATHS.Vector3(x, y, z);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (value: number, low = 0, high = 1): number => Math.min(Math.max(value, low), high);
/** 0 to 1 between two values, with a soft start and end. */
export const ease = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const scaled = (tint: Tint, by: number): Tint => [tint[0] * by, tint[1] * by, tint[2] * by];

export class Form {
  readonly points: V3[] = [];
  readonly uvs: [number, number][] = [];
  readonly tints: Tint[] = [];
  readonly triangles: number[] = [];
  /** Two corners at one place, where the drawing begins and ends. They share their light. */
  readonly twins: [number, number][] = [];
  /** Corners where nothing grows: the inner side of torn bark. */
  readonly bare = new Set<number>();
  /** Corners of the form below that this one covers, when it is a cover. */
  readonly over = new Set<number>();

  point(at: V3, u: number, v: number, tint: Tint): number {
    this.points.push(at);
    this.uvs.push([u, v]);
    this.tints.push(tint);
    return this.points.length - 1;
  }

  face(a: number, b: number, c: number): void {
    this.triangles.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.triangles.push(a, b, c, a, c, d);
  }

  /** Nothing grows at the edge of an open skin, or one would look under it. */
  spareEdges(): void {
    const { triangles, bare } = this;
    const size = this.points.length;
    const seen = new Map<number, number>();
    const keyOf = (a: number, b: number) => Math.min(a, b) * size + Math.max(a, b);
    const each = (visit: (a: number, b: number) => void) => {
      for (let i = 0; i < triangles.length; i += 3) for (let k = 0; k < 3; k++) visit(triangles[i + k]!, triangles[i + ((k + 1) % 3)]!);
    };
    each((a, b) => void seen.set(keyOf(a, b), (seen.get(keyOf(a, b)) ?? 0) + 1));
    each((a, b) => {
      if (seen.get(keyOf(a, b)) === 1) for (const k of [a, b]) bare.add(k);
    });
  }

  /** Every face counts with its angle at the corner, so the way in which a quad is cut does not turn the light. */
  normals(): V3[] {
    const { points, triangles, twins } = this;
    const normals = points.map(() => v3(0, 0, 0));
    const [ab, bc, ca, out] = [v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0)];
    const angle = (one: V3, two: V3) => Math.acos(clamp(-one.dot(two), -1, 1));
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
      ab.copy(points[b]!).sub(points[a]!).normalize();
      bc.copy(points[c]!).sub(points[b]!).normalize();
      ca.copy(points[a]!).sub(points[c]!).normalize();
      out.crossVectors(ab, bc);
      if (out.lengthSq() < 1e-14) continue;
      out.normalize();
      normals[a]!.addScaledVector(out, angle(ab, ca));
      normals[b]!.addScaledVector(out, angle(bc, ab));
      normals[c]!.addScaledVector(out, angle(ca, bc));
    }
    for (const [a, b] of twins) {
      normals[a]!.add(normals[b]!);
      normals[b]!.copy(normals[a]!);
    }
    for (const n of normals) if (n.lengthSq() < 1e-26) n.set(0, 1, 0); else n.normalize();
    return normals;
  }

  /** What lies fully below a `cover` is left out: nobody sees it, and in a light mesh it would come through. */
  addTo(skin: Skin, cover?: Form): void {
    const normals = this.normals();
    const over = cover?.over;
    const { points, uvs, tints, triangles } = this;
    const [one, face] = [v3(0, 0, 0), v3(0, 0, 0)];
    // Where a face stands steeply to its neighbours the light has an edge, and does not run around the corner.
    const lit = (n: V3): V3 => (n.dot(face) > 0.3 ? n : n.clone().addScaledVector(face, (0.35 - n.dot(face)) * 1.2).normalize());
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
      if (over?.has(a) && over.has(b) && over.has(c)) continue;
      face.copy(points[c]!).sub(points[a]!);
      face.crossVectors(one.copy(points[b]!).sub(points[a]!), face).normalize();
      skin.triangle([points[a]!, points[b]!, points[c]!], [uvs[a]!, uvs[b]!, uvs[c]!], { normals: [lit(normals[a]!), lit(normals[b]!), lit(normals[c]!)], tints: [tints[a]!, tints[b]!, tints[c]!] });
    }
  }
}

export interface Cover {
  /** It grows where this is above 0. */
  amount: (at: V3, normal: V3) => number;
  /** Its thickness in metres. */
  rise: (amount: number, at: V3) => number;
  tint: (at: V3, amount: number) => Tint;
  rim: number;
  least?: number;
  /** Bark ends with an edge. Moss rises softly. */
  isSteep?: boolean;
}

/** So thick may a cover be at each corner: from its edge it rises with a soft slope, never as a wall. */
function slopeOf({ points, triangles }: Form, amounts: readonly number[]): number[] {
  const most = amounts.map((value) => (value > 0 ? Infinity : 0));
  const pairs: [number, number, number][] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [triangles[i + k]!, triangles[i + ((k + 1) % 3)]!];
      if (amounts[a]! <= 0 && amounts[b]! <= 0) continue;
      const long = points[a]!.distanceTo(points[b]!) * 0.75;
      if (amounts[a]! > 0 && amounts[b]! > 0) pairs.push([a, b, long]);
      else {
        const [inside, outside] = amounts[a]! > 0 ? [a, b] : [b, a];
        most[inside] = Math.min(most[inside]!, long * clamp(amounts[inside]! / (amounts[inside]! - amounts[outside]!), 0.12, 0.88));
      }
    }
  }
  for (let round = 0; round < 3; round++) {
    for (const [a, b, long] of pairs) {
      most[a] = Math.min(most[a]!, most[b]! + long);
      most[b] = Math.min(most[b]!, most[a]! + long);
    }
  }
  return most;
}

/** Moss or bark on a form, as a form of its own that is cut where the growth ends. */
export function coverForm(under: Form, normals: readonly V3[], { amount, rise, tint, rim, least = 8, isSteep = false }: Cover): Form {
  const amounts = under.points.map((at, i) => (under.bare.has(i) ? -0.4 : amount(at, normals[i]!)));
  const made = new Form();
  if (!amounts.some((value) => value > 0)) return made;
  const most = isSteep ? [] : slopeOf(under, amounts);
  const flat = (list: readonly V3[]) => list.flatMap(({ x, y, z }) => [x, y, z]);
  const { points, from, triangles } = coverOf(
    { at: flat(under.points), normal: flat(normals), triangles: under.triangles },
    { amount: amounts, rise: (value, i) => Math.min(rise(value, under.points[i]!), most[i] ?? Infinity), rim, least }
  );
  points.forEach(([x, y, z], i) => {
    const [a, b, t] = from[i]!;
    const [one, two] = [under.uvs[a]!, under.uvs[b]!];
    const at = v3(x, y, z);
    made.point(at, mix(one[0], two[0], t), mix(one[1], two[1], t), tint(at, mix(amounts[a]!, amounts[b]!, t)));
  });
  made.triangles.push(...triangles);
  for (const k of triangles) if (from[k]![0] === from[k]![1]) made.over.add(from[k]![0]);
  if (isSteep) addWalls(made, from.map(([a, b, t]) => (a === b ? undefined : normals[a]!.clone().lerp(normals[b]!, t).normalize())), rim, rise(1, under.points[0]!));
  return made;
}

/** The edge of bark stands up as a wall, and does not slope down to the wood. `ways` is the way up at each point of the edge. */
function addWalls(made: Form, ways: readonly (V3 | undefined)[], rim: number, high: number): void {
  const { points, uvs, tints, triangles } = made;
  const count = points.length;
  const edges = new Set<number>();
  for (let i = 0; i < triangles.length; i += 3) for (let k = 0; k < 3; k++) edges.add(triangles[i + k]! * count + triangles[i + ((k + 1) % 3)]!);
  const border = [...edges].map((edge) => [Math.floor(edge / count), edge % count] as const).filter(([a, b]) => ways[a] && ways[b] && !edges.has(b * count + a));
  // The drawing goes on away from the edge, so it keeps its size on the wall.
  const away = new Map<number, [number, number]>();
  for (const [a, b] of border) {
    const [du, dv] = [uvs[b]![0] - uvs[a]![0], uvs[b]![1] - uvs[a]![1]];
    const long = Math.max(Math.hypot(du, dv), 1e-9);
    for (const i of [a, b]) {
      const sum = away.get(i) ?? [0, 0];
      away.set(i, [sum[0] + dv / long, sum[1] - du / long]);
    }
  }
  const wall = rim + high * 0.85;
  const feet = new Map<number, [number, number]>();
  const footOf = (i: number): [number, number] => {
    const known = feet.get(i);
    if (known) return known;
    const [low, [u, v], dark, [x, y]] = [points[i]!.clone(), uvs[i]!, scaled(tints[i]!, 0.62), away.get(i)!];
    const share = wall / Math.max(Math.hypot(x, y), 0.6);
    points[i]!.addScaledVector(ways[i]!, wall);
    const pair: [number, number] = [made.point(points[i]!.clone(), u, v, dark), made.point(low, u + x * share, v + y * share, dark)];
    feet.set(i, pair);
    return pair;
  };
  for (const [a, b] of border) {
    const [one, two] = [footOf(a), footOf(b)];
    made.quad(one[0], one[1], two[1], two[0]);
  }
}

export interface TubeLook {
  sides: number;
  tint: (t: number, angle: number) => Tint;
  /** The radius at a place, as a factor. */
  shape?: (t: number, angle: number) => number;
  /** Moves the points of the last ring along the tube, in metres. */
  ragged?: (angle: number, end: 0 | 1) => number;
  /** So deep the bark turns inwards at a broken end, first and last, in metres. One can look between the bark and the torn wood. */
  lips?: readonly [number, number];
  /** The torn wood joins the edge of the bark, so nothing turns inwards. */
  isJoined?: boolean;
  shift: readonly [number, number];
  /** Turns the section, so thin things with three sides do not all lie on the same side. */
  roll?: number;
}
export interface Tube {
  form: Form;
  /** The first and the last ring of points. */
  rims: readonly [V3[], V3[]];
  frames: Frame[];
  /** The real radius at a place with everything that the shape adds. */
  reach: (ring: number, angle: number) => number;
  /** Where the first and the last lip end. */
  inside: readonly [Inside, Inside];
}
/** A place deep in a broken end. */
export interface Inside {
  middle: V3;
  narrow: number;
}
export const DOWN: V3 = v3(0, -1, 0);

const around = ({ at, side, up }: Frame, angle: number, reach: number): V3 => at.clone().addScaledVector(side, Math.cos(angle) * reach).addScaledVector(up, Math.sin(angle) * reach);

/** The inner side of the bark deep in a broken end, in parts of the radius. The torn wood stays inside it. */
export const LIP = 0.87;
/** The inner side at the end itself, and deep inside. */
const [MOUTH, DEEP] = [0.9, LIP * 0.87];
interface Row {
  /** The ring of the path, the part of its radius, and how far it is moved along the path. */
  r: number;
  share: number;
  inwards: number;
  /** Its middle, when it lies inside the end. */
  middle?: V3;
  /** Nothing joins it to the row before, so the light has an edge here. */
  cut?: boolean;
}
/** The rings of the path, and at broken ends four more: the thickness of the bark, its inner side, and a floor that nobody can look past. */
function rowsOf(last: number, lips: readonly [number, number], inside: readonly [Inside, Inside], isJoined: boolean): Row[] {
  const own = Array.from({ length: last + 1 }, (_, r): Row => ({ r, share: 1, inwards: 0 }));
  const lip = (end: 0 | 1): Row[] => {
    const [r, inwards] = [end * last, lips[end] * (end ? -1 : 1)];
    const { middle, narrow } = inside[end];
    const rim: Row[] = [{ r, share: 1, inwards: 0 }, { r, share: MOUTH, inwards: 0 }];
    if (isJoined) return rim;
    return [...rim, { r, share: DEEP * narrow, inwards, middle }, { r, share: 0.35 * narrow, inwards: inwards * 1.04, middle }];
  };
  if (lips[0] > 0) {
    own[0]!.cut = true;
    own.unshift(...lip(0).reverse());
  }
  if (lips[1] > 0) own.push(...lip(1).map((row, k) => ({ ...row, cut: k === 0 })));
  return own;
}

/** The middle of a limb so deep inside an end, on its bent path, and how much thinner it may be there. */
function insideOf(path: readonly V3[], radii: readonly number[], deep: number, end: 0 | 1, dented: (ring: number) => number): Inside {
  const at = (k: number) => (end === 0 ? k : path.length - 1 - k);
  let left = deep;
  let least = radii[at(0)]!;
  const middle = path[at(0)]!.clone();
  for (let k = 1; k < path.length && left > 0; k++) {
    const long = path[at(k)]!.distanceTo(path[at(k - 1)]!);
    least = Math.min(least, mix(radii[at(k - 1)]!, radii[at(k)]!, clamp(left / long)));
    middle.lerpVectors(path[at(k - 1)]!, path[at(k)]!, clamp(left / long));
    left -= long;
  }
  // The inner side is straight and the limb is not, so it narrows until it stays inside every bend.
  const [start, whole] = [path[at(0)]!, radii[at(0)]!];
  let narrow = least / whole;
  let far = 0;
  for (let k = 1; k < path.length; k++) {
    far += path[at(k)]!.distanceTo(path[at(k - 1)]!);
    if (far >= deep) break;
    const share = far / deep;
    const free = radii[at(k)]! * dented(at(k)) - start.clone().lerp(middle, share).distanceTo(path[at(k)]!);
    narrow = Math.min(narrow, ((0.92 * free) / whole - MOUTH) / share / DEEP + MOUTH / DEEP);
  }
  return { middle, narrow: clamp(narrow, 0.25, 1) };
}

/** Both ends. Without a lip the torn wood begins one and a half radii deep. */
const insidesOf = (path: readonly V3[], radii: readonly number[], lips: readonly [number, number], dented: (ring: number) => number): readonly [Inside, Inside] =>
  [insideOf(path, radii, lips[0] || radii[0]! * 1.5, 0, dented), insideOf(path, radii, lips[1] || radii.at(-1)! * 1.5, 1, dented)];

/** So far along the drawing it is from one row to the next. */
const stepOf = (row: Row, before: Row, radius: number, frames: readonly Frame[]): number =>
  before.r === row.r ? Math.max(Math.abs(row.inwards - before.inwards), radius * 0.12) : frames[row.r]!.at.distanceTo(frames[before.r]!.at);

const isBroken = ({ r, share }: Row, last: number, lips: readonly [number, number]): boolean => share < 1 || (r === 0 && lips[0] > 0) || (r === last && lips[1] > 0);

/** Where bark is torn one sees that it is paler and redder inside, and darker deep in the limb. */
function shadeAt(share: number, [r, g, b]: Tint): Tint {
  if (share === 1) return [r, g, b];
  return share === MOUTH ? [r * 1.7, g * 1.4, b * 1.2] : [r * 0.6, g * 0.6, b * 0.6];
}
/** No radius is smaller, in metres. */
const FINEST = 2e-4;
/** An open tube along a path. Its seam looks down, where nobody sees it. */
export function tubeOf(path: readonly V3[], radii: readonly number[], { sides, tint, shape = () => 1, ragged = () => 0, lips = [0, 0], isJoined = false, shift, roll = 0 }: TubeLook): Tube {
  const form = new Form();
  const frames = framesOf(path, DOWN);
  // Angle 0 points down, so the seam lies there.
  const angleOf = (c: number) => (c / sides) * Math.PI * 2 + Math.PI / 2 + roll;
  const reach = (ring: number, angle: number) => Math.max(radii[ring]! * shape(frames[ring]!.t, angle), FINEST);
  const last = frames.length - 1;
  const mean = radii.reduce((sum, r) => sum + r, 0) / radii.length;
  const inside = insidesOf(path, radii, lips, (ring) => Math.min(...Array.from({ length: 12 }, (_, k) => shape(frames[ring]!.t, (k * Math.PI) / 6))));
  const rows = rowsOf(last, lips, inside, isJoined);
  const torn = ({ r, inwards }: Row, angle: number) => (inwards !== 0 || (r > 0 && r < last) ? 0 : ragged(angle, r === 0 ? 0 : 1));
  let along = shift[1];
  for (const [n, row] of rows.entries()) {
    const { r, share } = row;
    const isBare = isBroken(row, last, lips);
    const frame = { ...frames[r]!, at: row.middle ?? frames[r]!.at };
    const before = rows[n - 1];
    if (before) along += stepOf(row, before, radii[r]!, frames);
    const own = Math.max(radii[r]!, FINEST);
    const wide = clamp(mean, own / 1.9, own * 1.9) * Math.PI * 2;
    for (let c = 0; c <= sides; c++) {
      const angle = angleOf(c % sides);
      const push = torn(row, angle);
      const at = around(frame, angle, reach(r, angle) * share).addScaledVector(frame.along, push);
      const k = form.point(at, shift[0] + (c / sides - 0.5) * wide, along + (share === 1 ? push : 0), shadeAt(share, tint(frame.t, angle)));
      if (isBare) form.bare.add(k);
    }
    form.twins.push([n * (sides + 1), n * (sides + 1) + sides]);
  }
  for (let r = 0; r + 1 < rows.length; r++) {
    if (rows[r + 1]!.cut) continue;
    for (let c = 0; c < sides; c++) {
      const [a, b] = [r * (sides + 1) + c, (r + 1) * (sides + 1) + c];
      form.quad(a, a + 1, b + 1, b);
    }
  }
  return { form, frames, reach, inside, rims: [form.points.slice(0, sides), form.points.slice(-sides - 1, -1)] };
}

/** Closes the last ring of a tube with a small round point, as a bud or the thin end of a twig. `out` -1 closes the first ring, almost flat. */
export function closeWithTip({ form, frames }: Tube, radius: number, sides: number, out: 1 | -1 = 1): void {
  const { at, along } = out === 1 ? frames.at(-1)! : frames[0]!;
  const from = out === 1 ? (frames.length - 1) * (sides + 1) : 0;
  const [u, v] = form.uvs[from + (sides >> 1)]!;
  const long = radius * (out === 1 ? 1.6 : 0.5);
  const tip = form.point(at.clone().addScaledVector(along, long * out), u, v + Math.max(long, radius) * out, form.tints[from]!);
  for (let c = 0; c < sides; c++) {
    if (out === 1) form.face(from + c, from + c + 1, tip);
    else form.face(from + c + 1, from + c, tip);
  }
}

/** The texture runs along `grain` on every face, and always has its real size. For splinters and torn wood. */
export function addTorn(skin: Skin, corners: readonly [V3, V3, V3], grain: V3, tints: readonly [Tint, Tint, Tint]): void {
  const n = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0]));
  if (n.lengthSq() < 1e-18) return;
  n.normalize();
  const up = grain.clone().addScaledVector(n, -grain.dot(n));
  if (up.lengthSq() < 0.04) up.set(n.y, n.z, n.x).addScaledVector(n, -(n.y * n.x + n.z * n.y + n.x * n.z));
  up.normalize();
  const side = up.clone().cross(n);
  skin.triangle(corners, corners.map((p) => [p.dot(side), p.dot(up)] as const), { tints });
}
