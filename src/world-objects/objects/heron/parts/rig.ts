import * as MATHS from "../../../maths/index.ts";
import { mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import { type Bird, type birdBones, JAW, legBone } from "../../../kit/bird.ts";
import { type Bone, type Hold, HOLDS, strongest } from "../../../kit/rig.ts";
import type { Wader } from "./form.ts";
import type { LegHolds } from "./legs.ts";
import { HEAD_FROM, lineOf, type NeckShape, placeOf } from "./neck.ts";

/** The bones as the kit makes them. */
export type BirdBones = ReturnType<typeof birdBones>;
/** Where the bones of the neck sit, from the breast to the skull. The kit has three, and a neck that folds needs one for every bend. */
export const NODES = [0.05, 0.135, 0.22, 0.305, 0.39, 0.475, 0.56, 0.645, 0.73, 0.815, 0.9, 0.985] as const;
const STEP = NODES[1] - NODES[0];
/** The kit's own bones: three of the neck, and the head. */
const [KIT_NECK, HEAD] = [[1, 2, 3], 4] as const;
export const SIDES = ["right", "left"] as const;

/** The numbers of all bones that this bird has more than others. */
export interface WaderBones {
  neck: readonly number[];
  legs: readonly [LegHolds, LegHolds];
  /** Carries the long feathers over the tail. */
  plumes: number;
}
/** What part of the turn of the head to a side a place on the neck takes, and of its nod. */
export const lookShare = (s: number) => smooth(0.62, 0.97, s);
export const nodShare = (s: number) => smooth(0.7, 1.01, s);

/** The middle of the neck in metres, for the shape that the bird is built with. */
export function restNeck(bird: Bird, { neck, root }: Pick<Wader, "neck" | "root">): (s: number) => V3 {
  const line = lineOf(neck);
  const from = bird.onTrunk(...root);
  return (s) => line(s).multiplyScalar(bird.build.neckLength * bird.scale).add(from);
}
export const neckLength = (bird: Bird, neck: NeckShape) => neck.long * bird.build.neckLength * bird.scale;

/** Puts the joints of legs, toes and neck to their places in the list of the kit, and adds those that are missing. */
export function addBones({ list }: BirdBones, bird: Bird, wader: Wader): WaderBones {
  const on = restNeck(bird, wader);
  const { scale } = bird;
  const add = (bone: Bone) => list.push(bone) - 1;
  const neck = NODES.map((s, i) => {
    const at = on(s).toArray();
    const own = KIT_NECK[i];
    if (own === undefined) return add({ name: `neck${i + 1}`, parent: 0, at });
    list[own] = { ...list[own]!, at };
    return own;
  });
  // The head turns where the skull sits on the neck.
  list[HEAD] = { ...list[HEAD]!, at: on(1).toArray() };
  const legs = SIDES.map((side, s): LegHolds => {
    const [shin, shank, foot] = [1, 2, 3].map((n) => legBone(s) + n) as [number, number, number];
    const { knee, hock, ankle, aside } = wader.legs;
    const z = aside * (s === 0 ? 1 : -1) * mix(1, bird.build.round, 0.7);
    const place = ([x, y]: readonly [number, number]) => vec(x, y, z).multiplyScalar(scale).toArray();
    list[shin] = { ...list[shin]!, at: place(knee) };
    list[shank] = { ...list[shank]!, at: place(hock) };
    list[foot] = { ...list[foot]!, at: place(ankle) };
    return { shin, hock: add({ name: `${side}Hock`, parent: shin, at: place(hock) }), shank, ankle: add({ name: `${side}Ankle`, parent: shank, at: place(ankle) }), foot, inner: add({ name: `${side}InnerToe`, parent: foot, at: place(ankle) }), outer: add({ name: `${side}OuterToe`, parent: foot, at: place(ankle) }) };
  }) as [LegHolds, LegHolds];
  const [x, y] = bird.species.rows[2]![0];
  return { neck, legs, plumes: add({ name: "plumes", parent: 0, at: bird.onTrunk(x, y).toArray() }) };
}

/** Soft weights between the joints of the neck: each corner follows three, so a tight bend stays round. */
function neckHold(s: number, neck: readonly number[], key: number): Hold {
  const weights = new Map<number, number>();
  const add = (bone: number, share: number) => share > 1e-4 && weights.set(bone, (weights.get(bone) ?? 0) + share);
  const at = (s - NODES[0]) / STEP;
  const middle = Math.round(at);
  const off = at - middle;
  const inTrunk = 1 - smooth(6.9, 8.3, key);
  const inHead = smooth(0.9, placeOf(HEAD_FROM) - 0.004, s);
  for (const [n, share] of [[middle - 1, (0.5 - off) ** 2 / 2], [middle, 0.75 - off * off], [middle + 1, (0.5 + off) ** 2 / 2]] as const) {
    const bone = n < 0 ? 0 : n >= neck.length ? HEAD : neck[n]!;
    add(bone, share * (1 - inTrunk) * (1 - inHead));
  }
  add(0, inTrunk);
  add(HEAD, inHead * (1 - inTrunk));
  const list = Array.from({ length: Math.max(...weights.keys()) + 1 }, () => 0);
  for (const [bone, share] of weights) list[bone] = share;
  return strongest(list);
}

/** In which section of the neck a corner is, by the weights of the kit. Null when it hangs on something else. */
function sectionOf(bones: MATHS.BufferAttribute, weights: MATHS.BufferAttribute, i: number, keys: readonly number[]): number | null {
  let [sum, key, isOnNeck] = [0, 0, false];
  for (let n = 0; n < HOLDS; n++) {
    const [bone, share] = [bones.getComponent(i, n), weights.getComponent(i, n)];
    if (share === 0) continue;
    if (bone > HEAD) return null;
    sum += share;
    key += share * keys[bone]!;
    isOnNeck ||= bone > 0 && bone < HEAD;
  }
  return isOnNeck ? key / sum : null;
}

/** Every corner on the neck gets our bones instead of the kit's three. Their weights say in which section it is, exactly. */
export function hangNeck(group: MATHS.Object3D, bird: Bird, { neck }: WaderBones): void {
  const { root, joints, head } = bird.species.neck;
  const keys = [root - 0.6, ...joints, head];
  const known = new Map<number, Hold>();
  group.traverse((node) => {
    if (!(node instanceof MATHS.Mesh)) return;
    const { skinIndex, skinWeight } = (node.geometry as MATHS.BufferGeometry).attributes as Record<string, MATHS.BufferAttribute | undefined>;
    if (!skinIndex || !skinWeight) return;
    for (let i = 0; i < skinIndex.count; i++) {
      const key = sectionOf(skinIndex, skinWeight, i, keys);
      if (key === null) continue;
      const own = Math.round(key * 400) / 400;
      let hold = known.get(own);
      if (!hold) known.set(own, (hold = neckHold(placeOf(own), neck, own)));
      for (let n = 0; n < HOLDS; n++) {
        skinIndex.setComponent(i, n, hold[n]?.[0] ?? 0);
        skinWeight.setComponent(i, n, hold[n]?.[1] ?? 0);
      }
    }
  });
}

/** The middle of the round end inside the shoulder follows the end of the wing. It must stay with the corners around it, or it pulls a thin strip through the open wing. */
export function mendShoulders(group: MATHS.Object3D, { list }: BirdBones): void {
  const ends = new Map(SIDES.map((side) => [`${side}Wing9`, `${side}Arm1`].map((name) => list.findIndex((bone) => bone.name === name)) as [number, number]));
  group.traverse((node) => {
    if (!(node instanceof MATHS.Mesh) || (node.material as MATHS.Material).name !== "plumage") return;
    const { skinIndex, skinWeight } = (node.geometry as MATHS.BufferGeometry).attributes as Record<string, MATHS.BufferAttribute>;
    if (!skinIndex || !skinWeight) return;
    for (let i = 0; i < skinIndex.count; i++) {
      const arm = ends.get(skinIndex.getX(i));
      if (arm === undefined || skinWeight.getX(i) < 0.99) continue;
      const first = i - (i % 3);
      if ([1, 2].every((k) => skinIndex.getX(first + ((i + k) % 3)) === arm)) skinIndex.setX(i, arm);
    }
  });
}

/** The bill gets another colour over its end. `at` says for a place in the middle plane how far along the bill it is. */
export function dyeTip(group: MATHS.Object3D, surface: string, at: (p: V3) => number, tint: readonly [number, number, number], from: number): void {
  const p = vec(0, 0);
  for (const node of group.children[0]?.children ?? []) {
    if (!(node instanceof MATHS.Mesh) || (node.material as MATHS.Material).name !== surface) continue;
    const { position, color, skinIndex, skinWeight } = (node.geometry as MATHS.BufferGeometry).attributes;
    if (!position || !color || !skinIndex || !skinWeight) continue;
    for (let i = 0; i < position.count; i++) {
      const bone = skinIndex.getX(i);
      if ((bone !== HEAD && bone !== JAW) || skinWeight.getX(i) < 0.99) continue;
      const w = smooth(from - 0.035, from + 0.035, at(p.fromBufferAttribute(position, i)));
      if (w > 0) color.setXYZ(i, ...([0, 1, 2].map((n) => color.getComponent(i, n) * mix(1, tint[n]!, w)) as [number, number, number]));
    }
  }
}

type Rgb = readonly [number, number, number];
/** The lining under the hand of a wing gets the colour of the long feathers there, or it shows as pale spots between the fingers. */
export function dyeHand(group: MATHS.Object3D, { list }: BirdBones, lining: Rgb, hand: Rgb): void {
  // Where each bone of a wing is: 0 at the elbow, 1 at the end.
  const places = list.map(({ name }) => (/Wing\d$/.test(name) ? (Number(name.at(-1)) - 1) / 8 : -1));
  const by = [0, 1, 2].map((n) => hand[n]! / Math.max(lining[n]!, 1e-3)) as [number, number, number];
  group.traverse((node) => {
    if (!(node instanceof MATHS.Mesh) || (node.material as MATHS.Material).name !== "feathers") return;
    const { color, skinIndex, skinWeight } = (node.geometry as MATHS.BufferGeometry).attributes;
    if (!color || !skinIndex || !skinWeight) return;
    for (let i = 0; i < color.count; i++) {
      let far = 0;
      for (let n = 0; n < HOLDS; n++) {
        const share = skinWeight.getComponent(i, n);
        const place = places[skinIndex.getComponent(i, n)]!;
        far += share === 0 ? 0 : place < 0 ? -9 : place * share;
      }
      if (far < 0.6) continue;
      const own = [0, 1, 2].map((n) => color.getComponent(i, n) / Math.max(lining[n]!, 1e-3));
      if (Math.max(...own) - Math.min(...own) > 0.03 * own[0]! || own[0]! < 0.6) continue;
      const w = smooth(0.6, 0.72, far);
      color.setXYZ(i, ...([0, 1, 2].map((n) => color.getComponent(i, n) * mix(1, by[n]!, w)) as [number, number, number]));
    }
  });
}

/** A turn and a way as one pair of quaternions. A mix of them is again a turn, so skin between two bones keeps its thickness where a joint folds up. */
function pairOf(matrix: MATHS.Matrix4): readonly [MATHS.Quaternion, MATHS.Quaternion] {
  const turn = new MATHS.Quaternion().setFromRotationMatrix(matrix);
  const { x, y, z } = new MATHS.Vector3().setFromMatrixPosition(matrix);
  return [turn, new MATHS.Quaternion(x / 2, y / 2, z / 2, 0).multiply(turn)];
}
const mixInto = (sum: MATHS.Quaternion, q: MATHS.Quaternion, w: number) => sum.set(sum.x + q.x * w, sum.y + q.y * w, sum.z + q.z * w, sum.w + q.w * w);

/** Brings the corners that follow these bones to the place where the bones rest now, when one leg is up. */
export function bakeRest(group: MATHS.Object3D, moved: ReadonlyMap<number, MATHS.Matrix4>): void {
  if (moved.size === 0) return;
  const still = pairOf(new MATHS.Matrix4());
  const pairs = new Map([...moved].map(([bone, matrix]) => [bone, pairOf(matrix)]));
  const [turn, way] = [new MATHS.Quaternion(), new MATHS.Quaternion()];
  const [p, n] = [vec(0, 0), vec(0, 0)];
  group.traverse((node) => {
    if (!(node instanceof MATHS.Mesh)) return;
    const { position, normal, skinIndex, skinWeight } = (node.geometry as MATHS.BufferGeometry).attributes;
    if (!position || !normal || !skinIndex || !skinWeight) return;
    for (let i = 0; i < position.count; i++) {
      if (![0, 1, 2, 3].some((k) => skinWeight.getComponent(i, k) > 0 && moved.has(skinIndex.getComponent(i, k)))) continue;
      turn.set(0, 0, 0, 0);
      way.set(0, 0, 0, 0);
      for (let k = 0; k < HOLDS; k++) {
        const share = skinWeight.getComponent(i, k);
        if (share === 0) continue;
        const [q, d] = pairs.get(skinIndex.getComponent(i, k)) ?? still;
        const w = turn.dot(q) < 0 ? -share : share;
        mixInto(turn, q, w);
        mixInto(way, d, w);
      }
      const size = turn.length();
      turn.set(turn.x / size, turn.y / size, turn.z / size, turn.w / size);
      way.multiply(turn.clone().conjugate());
      p.fromBufferAttribute(position, i).applyQuaternion(turn);
      position.setXYZ(i, p.x + (2 * way.x) / size, p.y + (2 * way.y) / size, p.z + (2 * way.z) / size);
      n.fromBufferAttribute(normal, i).applyQuaternion(turn);
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  });
}
