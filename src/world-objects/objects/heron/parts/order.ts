import * as MATHS from "../../../maths/index.ts";
import type { BirdBones } from "./rig.ts";

/** Which feathers a bird needs first when it is far away: how many of one kind there are for each one of the others. */
const NEEDS = { core: 30, long: 1, short: 0.45, under: 0.07, tail: 0.3, body: 0.12, fine: 0.06, plumes: 0.16, head: 0.12 } as const;
/** The kit makes the coverts over the wing first, and then those under it. */
const OVER = 0.68;
type Kind = keyof typeof NEEDS;
interface Piece {
  from: number;
  to: number;
  kind: Kind;
  side: number;
  long: number;
}

/** Places in an order that is even at any length: the middle, the quarters, the eighths. */
function spaced(count: number): number[] {
  const bits = Math.max(Math.ceil(Math.log2(count)), 1);
  const mirror = (i: number) => Array.from({ length: bits }, (_, b) => ((i >> b) & 1) << (bits - 1 - b)).reduce((sum, bit) => sum + bit, 0);
  return Array.from({ length: 2 ** bits }, (_, i) => mirror(i)).filter((at) => at < count);
}

/** The kit takes single feathers away when an object is far off, in an order that it reads from their numbers. This is the same order. */
const rankOf = (i: number) => {
  const mixed = Math.imul(i ^ (i >>> 7) ^ 0x3c6ef372, 0x9e3779b1);
  return Math.imul(mixed ^ (mixed >>> 15), 0x5bd1e995) >>> 0;
};

/** Each feather was made in one go, so its triangles stand together and touch each other. */
function piecesOf(position: MATHS.BufferAttribute | MATHS.InterleavedBufferAttribute): [from: number, to: number][] {
  const pieces: [number, number][] = [];
  let own = new Set<number>();
  // One number for each place: equal places have equal ones, and others within one feather never do.
  const nameOf = (i: number) => position.getX(i) * 1013 + position.getY(i) * 104_729 + position.getZ(i) * 15_485_863;
  for (let i = 0; i < position.count; i += 3) {
    const corners = [nameOf(i), nameOf(i + 1), nameOf(i + 2)];
    if (pieces.length > 0 && corners.some((name) => own.has(name))) pieces.at(-1)![1] = i + 3;
    else {
      pieces.push([i, i + 3]);
      own = new Set();
    }
    for (const name of corners) own.add(name);
  }
  return pieces;
}

/** The lining under a wing is long too, but it does not reach the edge. */
function kindOf(name: string, long: number, scale: number): Kind {
  if (/Wing|Arm|Tip/.test(name)) return long > 0.33 * scale ? "long" : "short";
  if (name === "tail" || name === "plumes" || name === "head") return name;
  // The small ones at the foot of the neck are only for the eye that is near.
  return long < 0.2 * scale ? "fine" : "body";
}

/** Lays the feathers in the mesh so that a flock far away keeps whole wings: long ones first, at even distances and the same on both sides. `made` are the triangles where the ribbons in the neck begin and end, and where the plumes after them end. */
export function orderFeathers(group: MATHS.Object3D, { list }: BirdBones, scale: number, made: readonly [core: number, plumes: number, end: number]): void {
  const mesh = group.getObjectsByProperty("isMesh", true).find((node) => ((node as MATHS.Mesh).material as MATHS.Material).name === "feathers") as MATHS.Mesh | undefined;
  if (!mesh) return;
  const { position, skinIndex } = mesh.geometry.attributes;
  if (!position || !skinIndex || mesh.geometry.index) return;
  const [box, p] = [new MATHS.Box3(), new MATHS.Vector3()];
  const pieces = piecesOf(position).map(([from, to]): Piece => {
    box.makeEmpty();
    for (let i = from; i < to; i++) box.expandByPoint(p.fromBufferAttribute(position, i));
    const long = box.getSize(p).length();
    const name = list[skinIndex.getX(from)]!.name;
    // Shoulder feathers hang on the arm, but they are no part of the wing.
    const isOwn = from >= made[1] * 3 && to <= made[2] * 3 && /Arm/.test(name);
    const kind = from >= made[0] * 3 && to <= made[1] * 3 ? "core" : kindOf(isOwn ? "body" : name, long, scale);
    return { from, to, kind, side: name.startsWith("right") ? 1 : name.startsWith("left") ? -1 : 0, long };
  });
  for (const side of [1, -1]) {
    const coverts = pieces.filter((piece) => piece.kind === "short" && piece.side === side);
    for (const piece of coverts.slice(Math.round(coverts.length * OVER))) piece.kind = "under";
  }
  const groups = Map.groupBy(pieces, ({ kind, side }) => (kind === "body" || kind === "fine" || kind === "core" ? kind : `${kind} ${side}`));
  const scored = [...groups.values()].flatMap((own) => {
    const mean = own.reduce((sum, { long }) => sum + long, 0) / own.length;
    return spaced(own.length).map((at, i) => ({ piece: own[at]!, score: ((i + 0.5) / NEEDS[own[at]!.kind]) * (own[at]!.kind === "long" || own[at]!.kind === "core" ? 1 : (mean / own[at]!.long) ** 2) }));
  }).toSorted((a, b) => a.score - b.score);
  const slots = pieces.map((_, i) => i).toSorted((a, b) => rankOf(a) - rankOf(b));
  const laid: Piece[] = [];
  for (const [i, slot] of slots.entries()) laid[slot] = scored[i]!.piece;
  for (const attribute of Object.values(mesh.geometry.attributes)) {
    const { array, itemSize } = attribute as MATHS.BufferAttribute;
    const old = array.slice();
    let at = 0;
    for (const { from, to } of laid) {
      array.set(old.subarray(from * itemSize, to * itemSize), at);
      at += (to - from) * itemSize;
    }
  }
}
