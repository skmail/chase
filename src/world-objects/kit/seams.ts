/** Surfaces that share a border, like the face and the top of one rock. Made lighter one by one they would come apart there, so they become one body. */
import { openEdges } from "./simplify.ts";
import { CORNER, type Welded } from "./weld.ts";

/** Points closer together than this are one, in metres. */
const SAME = 2e-5;

export interface Body {
  mesh: Welded;
  /** Where the corners of each surface begin, and at the end how many there are. */
  starts: number[];
  /** 1 for each corner on a border between two surfaces. A single surface has none. */
  seam: Uint8Array | null;
}

const nameOf = ({ corners }: Welded, corner: number) => [0, 1, 2].map((k) => Math.round(corners[corner * CORNER + k]! / SAME)).join();

/** Which surfaces belong together: lists of their numbers. One that touches no other is alone. */
export function bodiesOf(meshes: readonly Welded[]): number[][] {
  const first = new Map<string, number>();
  const root = meshes.map((_, i) => i);
  const top = (i: number): number => (root[i] === i ? i : top(root[i]!));
  if (meshes.length < 2) return meshes.map((_, i) => [i]);
  for (const [i, mesh] of meshes.entries()) {
    for (const [a, b] of openEdges(mesh.index, mesh.place)) {
      const [from, to] = [nameOf(mesh, a), nameOf(mesh, b)];
      const edge = from < to ? `${from} ${to}` : `${to} ${from}`;
      const other = first.get(edge);
      if (other === undefined) first.set(edge, i);
      else root[top(i)] = top(other);
    }
  }
  const bodies = new Map<number, number[]>();
  for (const i of meshes.keys()) bodies.set(top(i), [...(bodies.get(top(i)) ?? []), i]);
  return [...bodies.values()];
}

/** One body of several surfaces. Each keeps its own corners, and at a border they have the same place. */
export function bodyOf(meshes: readonly Welded[]): Body {
  const [only] = meshes;
  if (only && meshes.length === 1) return { mesh: only, starts: [0, only.place.length], seam: null };
  const starts = [0];
  for (const { place } of meshes) starts.push(starts.at(-1)! + place.length);
  const count = starts.at(-1)!;
  const [corners, place, source, seam] = [new Float32Array(count * CORNER), new Uint32Array(count), new Uint32Array(count), new Uint8Array(count)];
  const index = new Uint32Array(meshes.reduce((sum, mesh) => sum + mesh.index.length, 0));
  const shared = new Map<string, { place: number; mesh: number; corner: number }>();
  let [places, used] = [0, 0];
  for (const [m, mesh] of meshes.entries()) {
    const start = starts[m]!;
    corners.set(mesh.corners, start * CORNER);
    source.set(mesh.source, start);
    for (const corner of mesh.index) index[used++] = start + corner;
    const border = new Set(openEdges(mesh.index, mesh.place).flatMap(([a, b]) => [mesh.place[a]!, mesh.place[b]!]));
    for (let i = 0; i < mesh.place.length; i++) {
      const at = start + i;
      place[at] = places + mesh.place[i]!;
      if (!border.has(mesh.place[i]!)) continue;
      const name = nameOf(mesh, i);
      const known = shared.get(name);
      if (!known) shared.set(name, { place: place[at]!, mesh: m, corner: at });
      else {
        place[at] = known.place;
        // The simplifier only knows a border when both sides have exactly the same numbers.
        corners.copyWithin(at * CORNER, known.corner * CORNER, known.corner * CORNER + 3);
        if (known.mesh !== m) seam[known.corner] = seam[at] = 1;
      }
    }
    places += mesh.places;
  }
  const onSeam = new Uint8Array(places);
  for (let i = 0; i < count; i++) if (seam[i]) onSeam[place[i]!] = 1;
  return { mesh: { index, corners, place, places, source }, starts, seam: seam.map((_, i) => onSeam[place[i]!]!) };
}

/** The triangles of one surface: three corners each. A `stray` is a place in this list whose corner must lie where a corner of another surface lies. */
export interface Share {
  corners: number[];
  strays: { at: number; place: number }[];
}

/**
 * Gives each surface of a body its triangles. At a border the simplifier can join corners of two surfaces in one triangle, and it goes as a whole
 * to the surface that has more of it: its foreign corner becomes the own one at the same place, or takes only its place from the foreign one.
 */
export function shareOut(index: ArrayLike<number>, { place }: Welded, starts: readonly number[]): Share[] {
  const shares = starts.slice(1).map((): Share => ({ corners: [], strays: [] }));
  const sideOf = (corner: number) => starts.findIndex((start, k) => k > 0 && corner < start) - 1;
  const twins = new Map<number, number>();
  const twinOf = (side: number, corner: number): number | undefined => {
    if (twins.size === 0) for (let i = 0; i < place.length; i++) twins.set(place[i]! * shares.length + sideOf(i), i);
    return twins.get(place[corner]! * shares.length + side);
  };
  for (let i = 0; i < index.length; i += 3) {
    const three = [index[i]!, index[i + 1]!, index[i + 2]!];
    const [a, b, c] = three.map(sideOf) as [number, number, number];
    const side = b === c ? b : a;
    const { corners, strays } = shares[side]!;
    if (a === b && b === c) {
      corners.push(...three);
      continue;
    }
    const own = three.find((corner) => sideOf(corner) === side)!;
    for (const corner of three) {
      const twin = sideOf(corner) === side ? corner : twinOf(side, corner);
      if (twin === undefined) strays.push({ at: corners.length, place: corner });
      corners.push(twin ?? own);
    }
  }
  return shares;
}
