/**
 * Takes away the triangles that a finished object does not need, and keeps its picture: rows on flat stretches, and faces
 * that nobody can see. And it makes the simpler forms for a longer distance from the same triangles.
 */
import * as MATHS from "../maths/index.ts";
import type { SurfaceSpec } from "./describe.ts";
import { boundsOf, type Part } from "./mesh.ts";
import { findSeen, keepSeen, type SightOptions } from "./sight.ts";
import { simplifierOf, type Simplifier } from "./simplify.ts";
import { CORNER, unweld, weld, type Welded } from "./weld.ts";

/** What the pass must know about the material of a part. */
export interface Look {
  /** false for glass, flames and hair, which hide nothing. */
  isSolid: boolean;
  bothSides: boolean;
  /** Glass, and all that burns or glows: it hides nothing, but no piece of it may go. */
  isGlass?: boolean;
  /** Its own light comes from the colours of its corners, or they say how deep water is. No picture can take their place. */
  glows?: boolean;
  exact?: boolean;
}

export const lookOf = ({ exact = false, clear = 0, burns = false, flows, doubleSided = false, texture }: SurfaceSpec): Look => ({ isSolid: clear === 0 && !burns && !texture.strands, bothSides: doubleSided, isGlass: clear > 0 || Boolean(burns), glows: Boolean(burns || flows), exact });

export interface SlimOptions {
  /** How far the surface may move, in metres. */
  error?: number;
  /** Also looks for faces that nobody sees. That takes one to three seconds, so it is not for a moving slider. */
  sight?: SightOptions;
  /** It stands in a wall, and nobody ever comes behind the plane z = 0: the back of its frame and of its shutters goes. */
  inWall?: boolean;
}
/** A face counts as the back when it looks at the wall this straight. Slanting ones can show at the end of a wall. */
const BACK = -0.98;
function withoutBack(index: Uint32Array, corners: Float32Array): Uint32Array {
  const seen = new Uint8Array(index.length / 3);
  for (let face = 0; face < seen.length; face++) {
    const [a, b, c] = [index[face * 3]! * CORNER, index[face * 3 + 1]! * CORNER, index[face * 3 + 2]! * CORNER];
    const [ux, uy, uz] = [0, 1, 2].map((k) => corners[b + k]! - corners[a + k]!) as [number, number, number];
    const [vx, vy, vz] = [0, 1, 2].map((k) => corners[c + k]! - corners[a + k]!) as [number, number, number];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    seen[face] = z > BACK * Math.hypot(x, y, z) ? 1 : 0;
  }
  return keepSeen(index, seen);
}

/** Less than anybody sees with the eye at a hand's length. */
const UNSEEN = 0.0002;
/** One looks at a small object from closer by: this is a pixel when a third of it fills the picture. */
const PIXEL = 1 / 4000;
const sizeOf = (parts: Part[]) => boundsOf(parts).getSize(new MATHS.Vector3()).length();
const unseenIn = (parts: Part[]) => Math.min(UNSEEN, sizeOf(parts) * PIXEL);

/** A piece may change by this share of its size: what nobody sees on a board would fold a nail flat. */
const PIECE = 0.02;

/** The triangles of each closed piece that is too small for the whole error, by the error that it gets. */
function byError({ index, corners, place, places }: Welded, error: number): Map<number, number[]> {
  const root = Uint32Array.from({ length: places }, (_, i) => i);
  const top = (at: number): number => {
    let i = at;
    while (root[i] !== i) i = root[i] = root[root[i]!]!;
    return i;
  };
  for (let i = 0; i < index.length; i++) root[top(place[index[i]!]!)] = top(place[index[i - (i % 3)]!]!);
  const boxes = new Map<number, Float32Array>();
  for (const corner of index) {
    const name = top(place[corner]!);
    const box = boxes.get(name) ?? new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    boxes.set(name, box);
    for (let k = 0; k < 3; k++) {
      const value = corners[corner * CORNER + k]!;
      box[k] = Math.min(box[k]!, value);
      box[k + 3] = Math.max(box[k + 3]!, value);
    }
  }
  // Steps of two keep the number of groups small.
  const errorOf = (box: Float32Array) => error / 2 ** Math.max(Math.ceil(Math.log2(error / (Math.hypot(box[3]! - box[0]!, box[4]! - box[1]!, box[5]! - box[2]!) * PIECE + 1e-9))), 0);
  const errors = new Map([...boxes].map(([name, box]) => [name, errorOf(box)]));
  const groups = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const own = errors.get(top(place[index[i]!]!))!;
    if (!groups.has(own)) groups.set(own, []);
    groups.get(own)!.push(index[i]!, index[i + 1]!, index[i + 2]!);
  }
  return groups;
}

/** One part with shared corners, and what makes it simpler. */
interface Slim {
  index: Uint32Array;
  corners: Float32Array;
  simplifier: Simplifier;
}

function slimMeshes(parts: Part[], looks: readonly Look[], { error = unseenIn(parts), sight, inWall = false }: SlimOptions): Slim[] {
  const meshes = parts.map((part, i): Slim => {
    const mesh = weld(part);
    const simplifier = simplifierOf(mesh);
    const index = Uint32Array.from([...byError(mesh, error)].flatMap(([own, list]) => [...simplifier.to(Uint32Array.from(list), own)]));
    return { index: inWall && looks[i]!.isSolid && !looks[i]!.bothSides ? withoutBack(index, mesh.corners) : index, corners: mesh.corners, simplifier };
  });
  if (!sight) return meshes;
  const seen = findSeen(meshes.map((mesh, i) => ({ mesh, ...looks[i]! })), sight);
  return meshes.map((mesh, i) => ({ ...mesh, index: keepSeen(mesh.index, seen[i]!) }));
}

/** Bones move parts apart, and then hidden faces show. Such an object stays as it is. */
const canSlim = (parts: readonly Part[]) => parts.every(({ weights }) => !weights);

/** The same parts with fewer triangles. */
export function slim<P extends Part>(parts: P[], looks: readonly Look[], options: SlimOptions = {}): P[] {
  if (!canSlim(parts)) return parts;
  return slimMeshes(parts, looks, options).map((mesh, i) => ({ ...parts[i]!, ...unweld(mesh) }));
}

/** The triangles of one part at one distance. `error` is how far its surface may be from the real one, in metres. */
export interface Level {
  error: number;
  /** One list for each part, into its `corners`. */
  index: Uint32Array[];
}
export interface Chain {
  corners: Float32Array[];
  /** The finest one first. */
  levels: Level[];
}

export interface ChainOptions extends SlimOptions {
  /** How many times coarser each level is than the one before it. */
  step?: number;
  most?: number;
}
/** A level must save at least this share of the one before it, or it is not worth a draw call. */
const WORTH = 0.2;
const FEWEST = 100;
/** An object is only a few pixels large when an error of this share of its size is below one pixel. */
const LARGEST_ERROR = 1 / 16;

/** A name for these shapes: equal ones have the same name, wherever they come from. Colours of materials are not in it. */
export function nameOf(parts: readonly Part[]): string {
  let [a, b] = [2166136261, 0x9e3779b9];
  for (const { position, normal, uv, color } of parts) {
    for (const list of [position, normal, uv, color]) {
      for (const word of new Uint32Array(list.buffer, list.byteOffset, list.length)) {
        a = Math.imul(a ^ word, 16777619);
        a ^= a >>> 13;
        b = Math.imul(b ^ word, 0x5bd1e995) ^ (b >>> 15);
      }
      a = Math.imul(a ^ list.length, 16777619);
    }
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** The same object for every distance. All levels use the same corners, so a level costs only its list of triangles. */
export function chainOf(parts: Part[], looks: readonly Look[], { step = 3, most = 7, ...options }: ChainOptions = {}): Chain | null {
  if (!canSlim(parts)) return null;
  const meshes = slimMeshes(parts, looks, options);
  const total = ({ index }: Level) => index.reduce((sum, list) => sum + list.length / 3, 0);
  const largest = sizeOf(parts) * LARGEST_ERROR;
  const levels: Level[] = [{ error: options.error ?? unseenIn(parts), index: meshes.map(({ index }) => index) }];
  let last = levels[0]!;
  for (let error = last.error * step; levels.length < most && error < largest && total(levels.at(-1)!) > FEWEST; error *= step) {
    // Each level starts from the one before it, which is faster. The errors add up, so each one gets only its share.
    last = { error, index: last.index.map((index, i) => meshes[i]!.simplifier.to(index, error * (1 - 1 / step))) };
    if (total(last) < total(levels.at(-1)!) * (1 - WORTH)) levels.push(last);
  }
  return { corners: meshes.map(({ corners }, part) => pickUsed(corners, levels.map(({ index }) => index[part]!))), levels };
}

/** Only the corners that the finest level still has, and the lists of all levels point to them. The others never add a corner. */
function pickUsed(corners: Float32Array, lists: readonly Uint32Array[]): Float32Array {
  const place = new Int32Array(corners.length / CORNER).fill(-1);
  let count = 0;
  for (const corner of lists[0]!) if (place[corner]! < 0) place[corner] = count++;
  const used = new Float32Array(count * CORNER);
  for (const [corner, to] of place.entries()) if (to >= 0) used.set(corners.subarray(corner * CORNER, (corner + 1) * CORNER), to * CORNER);
  for (const list of lists) for (let i = 0; i < list.length; i++) list[i] = place[list[i]!]!;
  return used;
}
