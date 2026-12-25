/** Faces of the skin with marks on them: a mark has its own colour, or its own surface, and a face is cut where it ends. */
import { Box3, Vector3 } from "../../maths/index.ts";
import { type Hold, strongest } from "../rig.ts";
import type { Skin, Tint } from "../shape.ts";
import { clamp, mix, type V3 } from "./numbers.ts";
import { divide, edgeOf, placeBetween, refine } from "./refine.ts";
import type { Dye, Place } from "./skin.ts";

const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

let made = 0;
/** A point on an edge: its middle, or the place where a mark ends. */
interface Cut {
  to: Point;
  isMiddle: boolean;
  t: number;
  point: Point;
}

/** A point of the skin. Six faces share it and each of them asks, so what costs time is worked out once, and only when it is needed. */
export class Point {
  readonly at: V3;
  readonly normal: V3;
  readonly place: Place;
  readonly dye: Dye;
  /** Points are counted, so both faces of an edge start at the same end. */
  readonly number = made++;
  /** The number of its spot, equal for the corners of neighbours. -1 until somebody asks. */
  node = -1;
  /** How long an edge may be here. */
  limit: number | undefined;
  private weights: Float32Array | [Point, Point, number];
  private bones: Hold | undefined;
  /** Points on the edges from here. */
  private readonly cuts: Cut[] = [];

  constructor(at: V3, normal: V3, place: Place, dye: Dye, weights: Float32Array | [Point, Point, number]) {
    this.at = at;
    this.normal = normal;
    this.place = place;
    this.dye = dye;
    this.weights = weights;
  }

  private get allWeights(): Float32Array {
    if (this.weights instanceof Float32Array) return this.weights;
    const [a, b, t] = this.weights;
    const [from, to] = [a.allWeights, b.allWeights];
    const own = new Float32Array(from.length);
    for (let i = 0; i < own.length; i++) own[i] = mix(from[i]!, to[i]!, t);
    return (this.weights = own);
  }
  get hold(): Hold {
    return (this.bones ??= strongest(this.allWeights));
  }

  toward(to: Point, t: number, place = this.place, dye: Dye = { own: blend(this.dye.own, to.dye.own, t), mark: blend(this.dye.mark, to.dye.mark, t), mask: mix(this.dye.mask, to.dye.mask, t) }): Point {
    return new Point(this.at.clone().lerp(to.at, t), this.normal.clone().lerp(to.normal, t).normalize(), place, dye, [this, to, t]);
  }
  /** The same point for both faces of an edge. */
  cut(to: Point, isMiddle: boolean, make: () => { t: number; point: Point }): Cut {
    let own = this.cuts.find((one) => one.to === to && one.isMiddle === isMiddle);
    if (!own) this.cuts.push((own = { to, isMiddle, ...make() }));
    return own;
  }
}

/** A point as one face sees it: the drawing may have a seam there. */
export class Corner {
  readonly point: Point;
  readonly uv: readonly [number, number];

  constructor(point: Point, uv: readonly [number, number]) {
    this.point = point;
    this.uv = uv;
  }
  get place(): Place {
    return this.point.place;
  }
  get mask(): number {
    return this.point.dye.mask;
  }
}
const uvBetween = (a: Corner, b: Corner, t: number) => [mix(a.uv[0], b.uv[0], t), mix(a.uv[1], b.uv[1], t)] as const;
/** The part of a face where the mask is above (or below) a level. */
function cut(corners: readonly Corner[], level: number, above: boolean): Corner[] {
  const inside = ({ mask }: Corner) => (above ? mask >= level : mask < level);
  return corners.flatMap((corner, i) => {
    const next = corners[(i + 1) % corners.length]!;
    if (inside(corner) === inside(next)) return inside(corner) ? [corner] : [];
    const t = (level - corner.mask) / (next.mask - corner.mask);
    const crossing = new Corner(corner.point.toward(next.point, t), uvBetween(corner, next, t));
    return inside(corner) ? [corner, crossing] : [crossing];
  });
}
/** Twice the area of a triangle, as an arrow that stands on it. The next call uses the same one. */
const arrow = new Vector3();
const areaOf = (a: V3, b: V3, c: V3) => {
  const [x, y, z, u, v, w] = [b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z];
  return arrow.set(y * w - z * v, z * u - x * w, x * v - y * u);
};
/** Cuts a face along the edge of a mark. So a patch has a clean, slightly soft edge, however large the faces are. */
export function putMarked(skin: Skin, face: readonly Corner[], soft: number, marked = skin, shrinks: readonly [number, number] = [1, 1]): void {
  // Most faces are far from every edge.
  if (face.every(({ mask }) => mask < -soft)) return putZone(skin, face, ({ own }) => own);
  const zones = [cut(face, -soft, false), cut(cut(face, -soft, true), soft, false), cut(face, soft, true)];
  for (const [z, zone] of zones.entries()) putZone(z === 2 ? marked : skin, zone, ({ own, mark, mask }) => blend(own, mark, clamp((mask + soft) / (soft * 2))), z === 2 ? shrinks : undefined);
}
function putZone(skin: Skin, zone: readonly Corner[], tintOf: (dye: Dye) => Tint, [su, sv]: readonly [number, number] = [1, 1]): void {
  const tints = zone.map(({ point }) => tintOf(point.dye));
  for (let i = 1; i + 1 < zone.length; i++) {
    const [a, b, c] = [zone[0]!, zone[i]!, zone[i + 1]!];
    const [p, q, o] = [a.point, b.point, c.point];
    if (areaOf(p.at, q.at, o.at).lengthSq() < 1e-15) continue;
    skin.triangle([p.at, q.at, o.at], [[a.uv[0] * su, a.uv[1] * sv], [b.uv[0] * su, b.uv[1] * sv], [c.uv[0] * su, c.uv[1] * sv]], { normals: [p.normal, q.normal, o.normal], tints: [tints[0]!, tints[i]!, tints[i + 1]!], holds: [p.hold, q.hold, o.hold] });
  }
}

/** A piece of a face that is all mark or all skin. */
interface Zone {
  corners: readonly Corner[];
  isMark: boolean;
}

/** The same with an exact edge, for stripes: the colour is asked again at every new corner, on edges as short as `fine` says. */
export function cutExact(zones: Zone[], face: readonly [Corner, Corner, Corner], dye: (place: Place) => Dye, fine: (place: Place) => number): void {
  const cut = (a: Corner, b: Corner, isMiddle: boolean, find: () => number) => {
    const { t, point } = a.point.cut(b.point, isMiddle, () => {
      const at = find();
      const place = placeBetween(a.place, b.place, at);
      return { t: at, point: a.point.toward(b.point, at, place, dye(place)) };
    });
    return new Corner(point, uvBetween(a, b, t));
  };
  const halfway = (a: Corner, b: Corner) => (a.point.number < b.point.number ? cut(a, b, true, () => 0.5) : cut(b, a, true, () => 0.5));
  const crossing = (from: Corner, to: Corner) => cut(from, to, false, () => edgeOf(from.mask, to.mask, (t) => dye(placeBetween(from.place, to.place, t)).mask));
  refine(face, ({ point }) => (point.limit ??= fine(point.place)), halfway, (part) => divide(part, crossing, (corners, isMark) => zones.push({ corners, isMark })));
}

/** One number for a place, equal for the corners of neighbours. */
const spotOf = ({ x, y, z }: V3) => (Math.round((x + 4) * 1e4) * 131072 + Math.round((y + 4) * 1e4)) * 131072 + Math.round((z + 4) * 1e4);

/** Puts all zones into the skin. An island that is shorter than `least`, or than twice its width while it is small, takes the colour around it.
 * Both sides of a ring around a leg cancel out, so rings stay. */
export function putZones(skin: Skin, zones: readonly Zone[], least: number, marked = skin): void {
  const parent = zones.map((_, i) => i);
  const rootOf = (i: number) => {
    let at = i;
    while (parent[at] !== at) at = parent[at] = parent[parent[at]!]!;
    return at;
  };
  // Every spot gets a number once. Then for each spot: a zone of skin and a zone of mark that touch it.
  const spots = new Map<number, number>();
  const nodeOf = (point: Point) => {
    if (point.node >= 0) return point.node;
    const name = spotOf(point.at);
    const node = spots.get(name) ?? spots.size;
    spots.set(name, node);
    return (point.node = node);
  };
  const seen: number[] = [];
  zones.forEach(({ corners, isMark }, i) => {
    for (const { point } of corners) {
      const spot = nodeOf(point) * 2 + (isMark ? 1 : 0);
      const other = seen[spot];
      if (other === undefined) seen[spot] = i;
      else parent[rootOf(i)] = rootOf(other);
    }
  });
  const islands = new Map<number, { box: Box3; area: Vector3 }>();
  zones.forEach(({ corners }, i) => {
    const root = rootOf(i);
    let island = islands.get(root);
    if (!island) islands.set(root, (island = { box: new Box3(), area: new Vector3() }));
    for (const { point } of corners) island.box.expandByPoint(point.at);
    for (let k = 1; k + 1 < corners.length; k++) island.area.add(areaOf(corners[0]!.point.at, corners[k]!.point.at, corners[k + 1]!.point.at));
  });
  zones.forEach(({ corners, isMark }, i) => {
    const { box, area } = islands.get(rootOf(i))!;
    const long = box.min.distanceTo(box.max);
    const isMarked = long < least || (long < least * 4 && long * long < area.length()) ? !isMark : isMark;
    putZone(isMarked ? marked : skin, corners, ({ own, mark }) => (isMarked ? mark : own));
  });
}
