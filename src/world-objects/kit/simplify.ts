/** The simplifier of meshoptimizer, in the copy that comes with three.js, so there is no second one. It works in any thread. */
import { MeshoptSimplifier } from "../libraries/meshopt-simplifier.js";
import { CORNER, type Welded } from "./weld.ts";

type Flag = "ErrorAbsolute" | "Permissive" | "Prune";
const simplifier = MeshoptSimplifier as {
  ready: Promise<void>;
  simplifyWithAttributes(index: Uint32Array, position: Float32Array, step: number, looks: Float32Array, lookStep: number, weights: readonly number[], held: Uint8Array | null, target: number, error: number, flags: readonly Flag[]): [Uint32Array, number];
};
// Whoever imports this can call it at once.
await simplifier.ready;

/** How many metres a change counts for over one metre of surface: of the normal, and of the tint. */
const LIGHT = 0.02;
/**
 * The same for the drawing. From close by one sees grain that moves by a millimetre, and from far away nobody sees it move
 * by a centimetre, so it counts for less where the surface may move more.
 */
const drawingWeight = (error: number) => Math.min(Math.max(4 * Math.sqrt(0.0002 / error), 0.1), 4);
const LOOKS = CORNER - 3;
/** Leaves, petals and cloth are thin sheets with open borders. The simplifier sees no error when they shrink to nothing. */
const SHEET = 0.25;
const KEPT_AREA = 0.8;

/** Two corners. */
type Edge = readonly [a: number, b: number];

/** Calls `each` for every edge with the number of its triangles, where 3 stands for more too, and the corner of the list where it begins. */
function forEdges(index: Uint32Array, place: Uint32Array, each: (uses: number, at: number) => void): void {
  // A Map with a million edges takes longer than the simplifier itself.
  const size = 2 ** Math.ceil(Math.log2(index.length * 2 + 2));
  const [low, high, first, uses] = [new Uint32Array(size), new Uint32Array(size), new Uint32Array(size), new Uint8Array(size)];
  for (let i = 0; i < index.length; i++) {
    const [a, b] = [place[index[i]!]!, place[index[nextOf(i)]!]!];
    const [from, to] = [Math.min(a, b), Math.max(a, b)];
    let slot = (Math.imul(from, 0x9e3779b1) ^ Math.imul(to, 0x5bd1e995)) >>> 0;
    for (slot = (slot ^ (slot >>> 15)) & (size - 1); uses[slot]! > 0 && (low[slot] !== from || high[slot] !== to); ) slot = (slot + 1) & (size - 1);
    if (uses[slot] === 0) first[slot] = i;
    low[slot] = from;
    high[slot] = to;
    if (uses[slot]! < 3) uses[slot]!++;
  }
  for (let slot = 0; slot < size; slot++) if (uses[slot]! > 0) each(uses[slot]!, first[slot]!);
}

const nextOf = (at: number) => (at % 3 === 2 ? at - 2 : at + 1);

/** The edges with one triangle: the border of a surface. */
export function openEdges(index: Uint32Array, place: Uint32Array): Edge[] {
  const open: Edge[] = [];
  forEdges(index, place, (uses, at) => {
    if (uses === 1) open.push([index[at]!, index[nextOf(at)]!]);
  });
  return open;
}

/** The share of the edges that do not have exactly two triangles. */
function openShare(index: Uint32Array, place: Uint32Array): number {
  let [open, edges] = [0, 0];
  forEdges(index, place, (uses) => {
    edges++;
    if (uses !== 2) open++;
  });
  return open / Math.max(edges, 1);
}

/** Leaves, feathers, petals and cloth: sheets with open borders. */
export const isThin = (index: Uint32Array, place: Uint32Array): boolean => openShare(index, place) > SHEET;

export function areaOf(index: Uint32Array, corners: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * CORNER, index[i + 1]! * CORNER, index[i + 2]! * CORNER];
    const [ux, uy, uz] = [corners[b]! - corners[a]!, corners[b + 1]! - corners[a + 1]!, corners[b + 2]! - corners[a + 2]!];
    const [vx, vy, vz] = [corners[c]! - corners[a]!, corners[c + 1]! - corners[a + 1]!, corners[c + 2]! - corners[a + 2]!];
    sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return sum;
}

export interface Simplifier {
  /** Triangles between the same corners that stay within `error` metres of these, and not fewer than `least`. `light` is how many metres a turned normal counts for. With `keepsAll` no piece goes as a whole. */
  to(index: Uint32Array, error: number, least?: number, light?: number, keepsAll?: boolean): Uint32Array;
}

/** Both sides of a border between two surfaces move together. The number is the one of the library. */
const TOGETHER = 2;

/** Without `isTinted` the tint may go: a picture keeps it. `seam` has a 1 for each corner on a border between two surfaces, and `still` for each one that stays where it is. */
export function simplifierOf({ index: whole, corners, place }: Welded, isTinted = true, seam: Uint8Array | null = null, still: Uint8Array | null = null): Simplifier {
  const held = still ?? (seam?.some((is) => is > 0) ? seam.map((is) => is * TOGETHER) : null);
  const isSheet = isThin(whole, place);
  const count = corners.length / CORNER;
  const [position, looks] = [new Float32Array(count * 3), new Float32Array(count * LOOKS)];
  for (let i = 0; i < count; i++) {
    position.set(corners.subarray(i * CORNER, i * CORNER + 3), i * 3);
    looks.set(corners.subarray(i * CORNER + 3, (i + 1) * CORNER), i * LOOKS);
  }
  return {
    to(index, error, least = 0, light = LIGHT, keepsAll = false) {
      const drawing = drawingWeight(error);
      const weights = [light, light, light, drawing, drawing, ...Array.from({ length: 3 }, () => (isTinted ? light : 0))];
      const area = isSheet ? areaOf(index, corners) * KEPT_AREA : 0;
      // With less error, more of the thin sheets stay.
      for (let allowed = error; allowed > error / 20; allowed /= 2) {
        const [fewer] = simplifier.simplifyWithAttributes(index, position, 3, looks, LOOKS, weights, held, least * 3, allowed, keepsAll ? ["ErrorAbsolute", "Permissive"] : ["ErrorAbsolute", "Permissive", "Prune"]);
        if (!isSheet || areaOf(fewer, corners) >= area) return fewer;
      }
      return index;
    },
  };
}
