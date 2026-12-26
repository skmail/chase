/** Animals of clay: the line of the back and the legs as long forms of clay, and the finished skin with its bones, its colours and the way of its hair. */
import { Vector3 } from "../../maths/index.ts";
import { type Clay, type Focus, type Slice } from "../clay.ts";
import { type Hold, strongest } from "../rig.ts";
import type { Skin, Tint } from "../shape.ts";
import { clamp, mix, type Place, type Spine, type V3, vec } from "./skin.ts";
import { cutOpen, joined, type RimPoint, type Slit } from "./slit.ts";
import type { Animal, Bones, Leg } from "./species.ts";
import { Pairs } from "../clay/pairs.ts";

/** Trunk and neck between two section numbers. */
export function spineSlices(spine: Spine, from: number, to: number, step = 0.25): Slice[] {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => {
    const { top, bottom, side, half, narrowTop, narrowBottom } = spine.section(from + i * step);
    const up = top.clone().sub(bottom);
    const tall = up.length() / 2;
    return { at: top.clone().add(bottom).multiplyScalar(0.5), up: up.normalize(), side: side.clone(), over: tall, under: tall, half, narrow: [narrowTop, narrowBottom] };
  });
}
export const legSlices = ({ sections }: Leg): Slice[] => sections.map(({ at, fore, side, front, back, half }) => ({ at, up: fore, side, over: front, under: back, half }));

/** The same spine, but its places lie on the clay. Straps and collars go on this one, `lift` above the skin for the hair. */
export function onClay(spine: Spine, clay: Clay, reach: number, lift = 0): Spine {
  const own = Object.create(spine) as Spine;
  // How far the clay is from the spine there. A belt spans a furrow, so the places beside it count too.
  const high = (key: number, angle: number) => {
    const [from, way] = [spine.at(key, angle, reach), spine.normal(key, angle).negate()];
    return reach - from.distanceTo(new Vector3().copy(clay.hit(from, way, reach * 2)));
  };
  own.at = (key, angle, over = 0) => {
    const [middle, ...beside] = [0, -0.16, 0.16, -0.32, 0.32].map((turn) => high(key, angle + turn));
    const mean = beside.reduce((sum, value) => sum + value, middle!) / (beside.length + 1);
    return spine.at(key, angle, Math.max(middle!, mean) + over + lift);
  };
  return own;
}

/** What the coat knows of one of its points. */
export interface Spot extends Place {
  normal: V3;
  /** 0 is the trunk with neck and head, then come the four legs, and then what the animal added. */
  part: number;
  /** On trunk, neck and head: the angle around the line of the back, 0 at the belly, half a turn at the back, and below 0 on the right side. On a leg: around its bone, 0 in front. On other parts: what `turn` says. */
  around: number;
}
export interface Paint {
  tint: Tint;
  /** The skin that it belongs to: a number in the list of skins. */
  skin: number;
}
export interface ClayCoat {
  skins: readonly Skin[];
  clay: Clay;
  /** Edge of a face, and a shorter one at a place, in metres. */
  size: number;
  fine: (x: number, y: number, z: number) => number;
  /** For the face of a large animal, where an eye is smaller than `size`. */
  focus?: Focus;
  paint: (spot: Spot) => Paint;
  /** Is called once with every point before the first is painted: a pattern grows on all of them together. */
  before?: (spots: readonly Spot[]) => void;
  /** Where the colour changes, faces are cut until their edges are so short, in metres. So a mark is sharp and the rest of the skin stays light. */
  sharp?: number;
  /** About so many faces are enough. From there on no edge is cut, neither by `fine` nor by `sharp`. */
  most?: number;
  /** The bones of the parts after the legs. */
  hold: (part: number, at: V3) => Hold;
  /** The angle around such a part, half a turn to each side. */
  turn: (part: number, at: V3, normal: V3) => number;
  /** From this section number on everything belongs to the bone of the head. */
  stiff: number;
  /** The skin gives way far around each limb and along the whole neck, for bodies with any proportions. */
  soft?: boolean;
  /** A mouth that opens. */
  slit?: Slit;
  /** Small bones that carry a place too: ears and lids. */
  moving?: (at: V3) => readonly (readonly [bone: number, share: number])[];
  /** Drawing of the hair at a point: metres across it and along it. `chart` is one for a whole face. */
  chart: (spot: Spot) => number;
  hair: (spot: Spot, chart: number) => readonly [number, number];
}

/** How far down a leg a point is (bone and part of its length), and the angle around it. */
function onLeg({ sections }: Leg, at: V3): readonly [along: number, around: number] {
  let [nearest, best, around] = [Infinity, 0, 0];
  for (let i = 0; i + 1 < sections.length; i++) {
    const [a, b] = [sections[i]!, sections[i + 1]!];
    const [x, y, z] = [b.at.x - a.at.x, b.at.y - a.at.y, b.at.z - a.at.z];
    const t = clamp(((at.x - a.at.x) * x + (at.y - a.at.y) * y + (at.z - a.at.z) * z) / (x * x + y * y + z * z));
    const far = Math.hypot(a.at.x + x * t - at.x, a.at.y + y * t - at.y, a.at.z + z * t - at.z);
    if (far >= nearest) continue;
    [nearest, best] = [far, mix(a.along, b.along, t)];
    around = Math.atan2(at.z - a.at.z - z * t, (at.x - a.at.x - x * t) * a.fore.x + (at.y - a.at.y - y * t) * a.fore.y);
  }
  return [best, around];
}

/** The points within so many faces of a place where two parts meet, and the faces there. */
function seams(faces: Uint32Array, part: Uint8Array, reach: number): { near: Uint8Array; own: Uint32Array } {
  const near = new Uint8Array(part.length);
  for (let turn = 0; turn < reach; turn++) {
    const before = near.slice();
    for (let f = 0; f < faces.length; f += 3) {
      const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
      if (turn === 0 ? part[a] !== part[b] || part[b] !== part[c] : before[a] || before[b] || before[c]) near[a] = near[b] = near[c] = 1;
    }
  }
  const own: number[] = [];
  for (let f = 0; f < faces.length; f += 3) if (near[faces[f]!] || near[faces[f + 1]!] || near[faces[f + 2]!]) own.push(faces[f]!, faces[f + 1]!, faces[f + 2]!);
  return { near, own: new Uint32Array(own) };
}

/** The same for a skin that gives way: far around each limb, and the whole neck between two sections. */
function softSkin(faces: Uint32Array, spots: readonly Spot[], [from, to]: readonly [number, number]): { near: Uint8Array; own: Uint32Array } {
  const { near } = seams(faces, Uint8Array.from(spots, ({ part }) => part), 18);
  spots.forEach(({ part, key }, i) => { if (part === 0 && key > from && key < to) near[i] = 1; });
  const own: number[] = [];
  for (let f = 0; f < faces.length; f += 3) if (near[faces[f]!] || near[faces[f + 1]!] || near[faces[f + 2]!]) own.push(faces[f]!, faces[f + 1]!, faces[f + 2]!);
  return { near, own: new Uint32Array(own) };
}

/** Which faces hang together. Each group is a list of corners. */
function groupsOf(faces: Uint32Array, count: number): Uint32Array[] {
  const root = Uint32Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => {
    let at = i;
    while (root[at] !== at) at = root[at] = root[root[at]!]!;
    return at;
  };
  for (let f = 0; f < faces.length; f += 3) root[find(faces[f + 1]!)] = root[find(faces[f + 2]!)] = find(faces[f]!);
  const groups = new Map<number, number[]>();
  for (let f = 0; f < faces.length; f += 3) {
    const own = find(faces[f]!);
    const list = groups.get(own) ?? [];
    groups.set(own, list);
    list.push(faces[f]!, faces[f + 1]!, faces[f + 2]!);
  }
  return [...groups.values()].map((list) => new Uint32Array(list));
}

/** Lets the weights of the bones flow into each other where a limb grows out of the trunk. */
function flow(weights: Float32Array, count: number, seam: Uint32Array, isFree: Uint8Array, times: number): void {
  for (const faces of groupsOf(seam, isFree.length)) flowIn(weights, count, faces, isFree, times);
}
function flowIn(weights: Float32Array, count: number, faces: Uint32Array, isFree: Uint8Array, times: number): void {
  const edges = new Uint16Array(isFree.length);
  for (const a of faces) edges[a]! += 2;
  const all = [...new Set(faces)];
  const points = all.filter((point) => isFree[point]);
  // Only bones that hold something here are asked, also those of the still points at the border.
  const used = Array.from({ length: count }, (_, bone) => bone).filter((bone) => all.some((point) => weights[point * count + bone]! > 0));
  const next = new Float32Array(isFree.length);
  const now = new Float32Array(isFree.length);
  for (const bone of used) {
    for (const point of faces) now[point] = weights[point * count + bone]!;
    for (let turn = 0; turn < times; turn++) {
      for (const point of points) next[point] = 0;
      for (let f = 0; f < faces.length; f += 3) {
        const a = faces[f]!;
        const b = faces[f + 1]!;
        const c = faces[f + 2]!;
        const x = now[a]!;
        const y = now[b]!;
        const z = now[c]!;
        next[a]! += y + z;
        next[b]! += x + z;
        next[c]! += x + y;
      }
      for (const point of points) now[point] = mix(now[point]!, next[point]! / edges[point]!, 0.6);
    }
    for (const point of points) weights[point * count + bone] = now[point]!;
  }
}

type Corners<T> = readonly [T, T, T];
/** The most that the drawing may be stretched or pressed together, as an area. */
const STRETCH = 3;

/** Where the drawing would be stretched too much, the face is laid down flat. The hair keeps its way. */
function laidFlat([a, b, c]: Corners<V3>, uv: Corners<readonly [number, number]>): Corners<readonly [number, number]> {
  const [p, q] = [b.clone().sub(a), c.clone().sub(a)];
  const out = p.clone().cross(q);
  const real = out.length();
  const [u1, v1, u2, v2] = [uv[1][0] - uv[0][0], uv[1][1] - uv[0][1], uv[2][0] - uv[0][0], uv[2][1] - uv[0][1]];
  const drawn = u1 * v2 - u2 * v1;
  if (real === 0 || (Math.abs(drawn) < real * STRETCH && Math.abs(drawn) > real / STRETCH)) return uv;
  out.divideScalar(real);
  // The way in which v grows on this face.
  const along = q.clone().cross(out).multiplyScalar(v1).add(out.clone().cross(p).multiplyScalar(v2));
  if (along.lengthSq() < 1e-16) along.copy(p);
  along.normalize();
  const across = along.clone().cross(out).multiplyScalar(drawn < 0 ? -1 : 1);
  const lay = (way: V3) => [uv[0][0] + way.dot(across), uv[0][1] + way.dot(along)] as const;
  return [uv[0], lay(p), lay(q)];
}

/** A new point on the edge from one to the other. */
function spotBetween(p: Spot, q: Spot, t: number): Spot {
  let turn = q.around;
  if (turn - p.around > Math.PI) turn -= Math.PI * 2;
  else if (p.around - turn > Math.PI) turn += Math.PI * 2;
  const to = p.part === q.part ? q : p;
  return { at: p.at.clone().lerp(q.at, t), normal: p.normal.clone().lerp(q.normal, t).normalize(), part: p.part, limb: p.limb, around: p.part === q.part ? mix(p.around, turn, t) : p.around, key: mix(p.key, to.key, t), level: mix(p.level, to.level, t), along: mix(p.along, to.along, t) };
}

/** Cuts the edges on which the colour changes in the middle, again and again. New points are added to `spots` and `paints`. */
function sharpen(first: Uint32Array, spots: Spot[], paints: Paint[], paint: (spot: Spot) => Paint, { least, room }: { least: number; room: number }, made: (a: number, b: number) => void): readonly number[] {
  const middles = new Pairs(first.length / 2);
  const change = ({ tint: a }: Paint, { tint: b }: Paint) => Math.abs(Math.sqrt(a[0]) - Math.sqrt(b[0])) + Math.abs(Math.sqrt(a[1]) - Math.sqrt(b[1])) + Math.abs(Math.sqrt(a[2]) - Math.sqrt(b[2]));
  const halve = (a: number, b: number): number => {
    const known = middles.get(a, b);
    if (known !== undefined) return known;
    const [p, q] = [spots[a]!, spots[b]!];
    let own = -1;
    if (spots.length < room && p.at.distanceTo(q.at) > least * 1.4 && change(paints[a]!, paints[b]!) > 0.24) {
      const spot = spotBetween(p, q, 0.5);
      own = spots.length;
      spots.push(spot);
      paints.push(paint(spot));
      made(a, b);
    }
    middles.add(a, b, own);
    return own;
  };
  let faces: readonly number[] = Array.from(first);
  for (let turn = 0; turn < 3; turn++) {
    const next: number[] = [];
    for (let f = 0; f < faces.length; f += 3) {
      let [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
      let [ab, bc, ca] = [halve(a, b), halve(b, c), halve(c, a)];
      const cuts = Number(ab >= 0) + Number(bc >= 0) + Number(ca >= 0);
      if (cuts === 0) next.push(a, b, c);
      else if (cuts === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else {
        // Turned until the first edge is cut, and with two cuts the third one is whole.
        // oxlint-disable-next-line no-unmodified-loop-condition -- `cuts` counts, and the edges move
        while (ab < 0 || (cuts === 2 && ca >= 0)) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab];
        if (cuts === 1) next.push(a, ab, c, ab, b, c);
        else next.push(ab, b, bc, a, ab, c, ab, bc, c);
      }
    }
    if (next.length === faces.length) break;
    faces = next;
  }
  return faces;
}

/** Makes the skin of the clay and puts it into the skins, with colours and bones. With a slit it says where the edge of both lips is. */
export function growClay({ skins, clay, size, fine, focus, paint, hold, turn: turnOf, stiff, soft = false, chart, hair, before, sharp, slit, moving, most = Infinity }: ClayCoat, { spine, keys: { withers } }: Animal, legs: readonly Leg[], bones: Bones): readonly RimPoint[] {
  const { at, normal, faces, part } = clay.skin(size, fine, focus, most * 0.93);
  const count = bones.list.length;
  const spots = Array.from(part, (own, i): Spot => {
    const [place, out] = [vec(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!), vec(normal[i * 3]!, normal[i * 3 + 1]!, normal[i * 3 + 2]!)];
    const limb = own >= 1 && own <= legs.length ? own - 1 : -1;
    const key = own === 0 ? spine.keyOf(place) : 0;
    const { top, bottom, side } = spine.section(key);
    const up = top.clone().sub(bottom);
    const level = own === 0 ? clamp((place.clone().sub(bottom).dot(up) / up.lengthSq()) * 2 - 1, -1, 1) : 0;
    const middle = top.clone().add(bottom).multiplyScalar(0.5);
    const rel = place.clone().sub(middle);
    const [along, turn] = limb < 0 ? [0, 0] : onLeg(legs[limb]!, place);
    const around = own === 0 ? Math.atan2(rel.dot(side), -rel.dot(up) / up.length()) : limb < 0 ? turnOf(own, place, out) : turn;
    return { at: place, normal: out, part: own, around, limb, key, level, along };
  });
  const weights = new Float32Array(spots.length * count);
  const { near: isFree, own: seam } = soft ? softSkin(faces, spots, [withers, stiff]) : seams(faces, part, 9);
  spots.forEach((spot, i) => {
    if (spot.part > legs.length) for (const [bone, weight] of hold(spot.part, spot.at)) weights[i * count + bone] = weight;
    else if (spot.part === 0 && spot.key >= stiff) weights[i * count + bones.head[0]![0]] = 1;
    else weights.set(bones.coat(spot), i * count);
    if (spot.part === 0 && spot.key >= stiff) isFree[i] = 0;
  });
  flow(weights, count, seam, isFree, soft ? 60 : 14);
  const holds = spots.map((_, i) => strongest(weights.subarray(i * count, (i + 1) * count)));
  if (moving) spots.forEach((spot, i) => { if (spot.part === 0 && spot.key >= stiff) for (const [bone, share] of moving(spot.at)) holds[i] = joined(holds[i]!, bone, share); });
  before?.(spots);
  const paints = spots.map(paint);
  const whole = sharp ? sharpen(faces, spots, paints, paint, { least: sharp, room: most / 2 }, (a, b) => {
    const own = new Float32Array(count);
    for (const id of [a, b]) for (const [bone, weight] of holds[id]!) own[bone]! += weight / 2;
    holds.push(strongest(own));
  }) : Array.from(faces);
  const { faces: all, rim } = slit ? cutOpen(whole, spots, holds, slit, (a, b, t) => {
    const own = new Float32Array(count);
    for (const [id, share] of [[a, 1 - t], [b, t]] as const) for (const [bone, weight] of holds[id]!) own[bone]! += weight * share;
    const spot = spotBetween(spots[a]!, spots[b]!, t);
    paints.push(paint(spot));
    holds.push(strongest(own));
    return spots.push(spot) - 1;
  }) : { faces: whole, rim: [] };
  for (let f = 0; f < all.length; f += 3) {
    const ids = [all[f]!, all[f + 1]!, all[f + 2]!] as const;
    const [a, b, c] = [paints[ids[0]]!, paints[ids[1]]!, paints[ids[2]]!];
    const to = b.skin === c.skin ? b.skin : a.skin;
    const sheet = chart(spots[ids[0]]!);
    // Where the angle jumps from half a turn to minus half a turn, the corners must stay beside each other.
    const first = spots[ids[0]]!.around;
    const beside = (spot: Spot): Spot => {
      const past = spot.around - first;
      return Math.abs(past) > Math.PI ? { ...spot, around: spot.around - Math.sign(past) * Math.PI * 2 } : spot;
    };
    const corners = [spots[ids[0]]!, spots[ids[1]]!, spots[ids[2]]!] as const;
    const places = [corners[0].at, corners[1].at, corners[2].at] as const;
    const drawn = [hair(corners[0], sheet), hair(beside(corners[1]), sheet), hair(beside(corners[2]), sheet)] as const;
    skins[to]!.triangle(places, laidFlat(places, drawn), {
      normals: ids.map((id) => spots[id]!.normal),
      tints: [a.tint, b.tint, c.tint],
      holds: ids.map((id) => holds[id]!),
    });
  }
  return rim;
}
