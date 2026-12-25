/** Makes the surfaces of the cliff from its mesh: fewer triangles, hard and soft edges, the drawing on each face, and its tones. */
import * as MATHS from "../../../maths/index.ts";
import { simplifierOf } from "../../../kit/simplify.ts";
import { CORNER } from "../../../kit/weld.ts";
import type { Shell } from "./mesher.ts";
import { chance, clamp, cloud, mix, step } from "./noise.ts";
import type { Rock } from "./rock.ts";
import { parted, seamOf, trimmed, type Seam } from "./seam.ts";
import { runTone, type RunTones } from "./tone.ts";

export type Triple = [number, number, number];
/** The rock seen from the side, its level places, and loose stones. */
export const SURFACES = ["face", "level", "loose"] as const;
type SurfaceName = (typeof SURFACES)[number];
export interface Tones {
  stains: number;
  moss: number;
  damp: number;
  worn: number;
  /** Extra darkness of cracks for coarse styles. */
  seed: number;
  /** Only for a piece that joins everything. */
  run?: RunTones;
}
export interface Spot {
  s: number;
  y: number;
  z: number;
  area: number;
}
export interface Skinned {
  geometry: Partial<Record<SurfaceName, MATHS.BufferGeometry>>;
  /** Middles of level triangles, where plants can stand. */
  level: Spot[];
}
/** Puts a point or a direction of the straight cliff into the bent one. */
export interface Bent {
  point(s: number, y: number, z: number): MATHS.Vector3;
  turn(s: number): number;
}

/** Where a thin edge went flat, the same three points can have two triangles. */
function once(index: Uint32Array): Uint32Array {
  const known = new Set<string>();
  return index.filter((_, i, all) => {
    if (i % 3 > 0) return known.has(`keep ${i - (i % 3)}`);
    const key = [all[i]!, all[i + 1]!, all[i + 2]!].sort((a, b) => a - b).join(" ");
    if (known.has(key)) return false;
    known.add(key).add(`keep ${i}`);
    return true;
  });
}

/** Leaves the triangles that carry the form of the bent cliff. */
export function fewer({ points, index, fixed }: Shell, bent: Bent, most: number): Shell {
  const count = fixed.length;
  if (index.length / 3 <= most) return { points, index, fixed };
  const corners = new Float32Array(count * CORNER);
  for (let i = 0; i < count; i++) {
    bent.point(points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!).toArray(corners, i * CORNER);
    corners[i * CORNER + 4] = 1;
    // A wild tint holds the edge of an end in its place: to change it would cost more than any other point.
    for (let k = 8; k < CORNER; k++) corners[i * CORNER + k] = fixed[i] ? 4000 * chance(i, k, 1, 5) : 1;
  }
  const place = Uint32Array.from({ length: count }, (_, i) => i);
  return { points, fixed, index: once(simplifierOf({ index, corners, place, places: count, source: place }).to(index, 0.4, most)) };
}

/** The same for a piece that joins everything. What touches its ends stays, so that both sides of a seam have the same edges. */
export function fewerInside(whole: Shell, bent: Bent, most: number): Shell {
  const shell = trimmed(whole);
  const { caps, strip, rest } = parted(shell);
  const held = Uint8Array.from(shell.fixed);
  for (const vertex of strip) held[vertex] = 1;
  const to = (index: Uint32Array, count: number) => fewer({ points: shell.points, index, fixed: held }, bent, count).index;
  const inside = to(rest, Math.max(most - (strip.length + caps.length) / 3, 1200));
  const index = new Uint32Array(caps.length + strip.length + inside.length);
  index.set(caps);
  index.set(strip, caps.length);
  index.set(inside, caps.length + strip.length);
  return { points: shell.points, fixed: shell.fixed, index };
}

const turned = (a: Triple, b: Triple): Triple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Readonly<Triple>, b: Readonly<Triple>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The directions of the picture on a face that looks along one of the main directions. */
interface Drawn {
  surface: SurfaceName;
  u: Triple;
  v: Triple;
}
function drawnOn(rock: Rock): (normal: Triple, isLoose: boolean) => number {
  const across = rock.across as Triple;
  return (normal, isLoose) => {
    if (isLoose) return 6;
    const [s, , z] = normal;
    const flat = Math.abs(dot(normal, across));
    if (Math.abs(normal[1]) > 0.75 || (flat > 0.7 && Math.abs(normal[1]) > 0.45)) return normal[1] > 0 ? 4 : 5;
    if (Math.abs(z) >= Math.abs(s)) return z > 0 ? 0 : 1;
    return s > 0 ? 2 : 3;
  };
}
function drawings(rock: Rock): Drawn[] {
  const B = rock.across as Triple;
  const unit = (v: Triple): Triple => {
    const long = Math.hypot(...v);
    return [v[0] / long, v[1] / long, v[2] / long];
  };
  const sides = ([[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]] as Triple[]).map((out): Drawn => ({ surface: "face", u: unit(turned(B, out)), v: B }));
  return [
    ...sides,
    { surface: "level", u: [1, 0, 0], v: [0, 0, -1] },
    { surface: "level", u: [1, 0, 0], v: [0, 0, 1] },
    { surface: "loose", u: [1, 0, 0], v: [0, 0, -1] },
  ];
}

interface Faces {
  normals: readonly Triple[];
  kinds: Uint8Array;
  /** The triangles at each point. */
  around: readonly number[][];
  /** Cosine of the angle from which on an edge is sharp. */
  crease: number;
  seed: number;
}
/** Which piece of the picture each triangle takes. */
function patchesOf({ points, index, fixed }: Shell, { normals, kinds, around, crease, seed }: Faces): { patch: Int32Array; shifts: [number, number][] } {
  // Faces that run on without an edge share one piece of the picture. The next one takes another piece, so nothing repeats.
  const count = kinds.length;
  const patch = new Int32Array(count).fill(-1);
  const shifts: [number, number][] = [];
  for (let t = 0; t < count; t++) {
    if (patch[t]! >= 0) continue;
    const mine = shifts.length;
    const queue = [t];
    patch[t] = mine;
    let [left, right] = [false, false];
    while (queue.length > 0) {
      const now = queue.pop()!;
      for (let k = 0; k < 3; k++) {
        const vertex = index[now * 3 + k]!;
        if (fixed[vertex]) {
          if (points[vertex * 3]! < 0) left = true;
          else right = true;
        }
        for (const next of around[vertex]!) {
          if (patch[next]! >= 0 || kinds[next] !== kinds[t] || dot(normals[next]!, normals[now]!) < crease) continue;
          patch[next] = mine;
          queue.push(next);
        }
      }
    }
    // At an end the picture begins at its corner, so it goes on in the next piece.
    if (left || right) shifts.push([0, 0]);
    else shifts.push([1.7 * chance(mine, 1, 0, seed), 1.7 * chance(mine, 2, 0, seed)]);
  }
  return { patch, shifts };
}

interface Measured extends Omit<Faces, "crease" | "seed"> {
  areas: Float32Array;
  drawn: Drawn[];
}
/** How each triangle lies, and which picture it takes. */
function measure(rock: Rock, { points, index, fixed }: Shell, seam: Seam | null): Measured {
  const count = index.length / 3;
  const at = (i: number): Triple => [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
  const normals: Triple[] = [];
  const areas = new Float32Array(count);
  const kinds = new Uint8Array(count);
  const choose = drawnOn(rock);
  const isLoose = ([s, y, z]: Triple, up: number) => (rock.settings.scree > 0 || seam !== null) && rock.loose(s, y, z) > -0.09 && up > 0.4 && rock.loose(s, y, z) < 0.12;
  const around: number[][] = Array.from({ length: fixed.length }, () => []);
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [at(index[t * 3]!), at(index[t * 3 + 1]!), at(index[t * 3 + 2]!)];
    const n = turned([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const long = Math.hypot(...n);
    areas[t] = long / 2;
    normals.push(long > 1e-9 ? [n[0] / long, n[1] / long, n[2] / long] : [0, 0, 0]);
    const edge = seam?.edgeOf(t);
    const [middle, out] = edge ? [edge.middle, edge.out] : [[(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3] as Triple, normals[t]!];
    kinds[t] = choose(out, isLoose(middle, out[1]));
    for (let k = 0; k < 3; k++) around[index[t * 3 + k]!]!.push(t);
  }
  return { normals, areas, kinds, around, drawn: drawings(rock) };
}

/** The normal of a corner: of all faces round it that do not lie over a sharp edge. */
function smoothed(own: Triple, near: readonly number[], { normals, areas }: Measured, crease: number): Triple {
  let sum: Triple = [0, 0, 0];
  for (const next of near) {
    const other = normals[next]!;
    if (dot(other, own) < crease) continue;
    const weight = areas[next]!;
    sum = [sum[0] + other[0] * weight, sum[1] + other[1] * weight, sum[2] + other[2] * weight];
  }
  const long = Math.hypot(...sum) || 1;
  return [sum[0] / long, sum[1] / long, sum[2] / long];
}

export function skinOf(rock: Rock, shell: Shell, bent: Bent, tones: Tones): Skinned {
  const { points, index } = shell;
  const { settings: r } = rock;
  const count = index.length / 3;
  const at = (i: number): Triple => [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
  const seam = rock.run ? seamOf(shell) : null;
  const measured = measure(rock, shell, seam);
  const { normals, areas, kinds, around, drawn } = measured;

  const crease = Math.cos((mix(33, 62, tones.worn) * Math.PI) / 180);
  const { patch, shifts } = patchesOf(shell, { normals, kinds, around, crease, seed: tones.seed });

  const lists = SURFACES.map((): List => ({ position: [], normal: [], uv: [], color: [] }));
  const level: Spot[] = [];
  const fits = rock.run ? 1 : fitting(r);
  // A picture of the rock is 3 m wide and one of the ground 2 m, so 6 m have a whole number of both.
  const start = (tones.run?.start ?? 0) % 6;
  for (let t = 0; t < count; t++) {
    if (areas[t]! < 1e-7) continue;
    const kind = kinds[t]!;
    const { surface, u, v } = drawn[kind]!;
    const list = lists[SURFACES.indexOf(surface)]!;
    const own = normals[t]!;
    const corners = [0, 1, 2].map((k) => at(index[t * 3 + k]!)) as [Triple, Triple, Triple];
    const middle = seam?.edgeOf(t)?.middle ?? ([0, 1, 2].map((k) => (corners[0][k]! + corners[1][k]! + corners[2][k]!) / 3) as Triple);
    if (kind === 4 && own[1] > 0.86) level.push({ s: middle[0], y: middle[1], z: middle[2], area: areas[t]! });
    const [su, sv] = shifts[patch[t]!]!;
    for (let k = 0; k < 3; k++) {
      const p = corners[k]!;
      const vertex = index[t * 3 + k]!;
      const normal = seam?.normalAt(t, vertex, own, crease) ?? smoothed(own, around[vertex]!, measured, crease);
      const angle = bent.turn(p[0]);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      bent.point(...p).toArray(list.position, list.position.length);
      list.normal.push(normal[0] * cos + normal[2] * sin, normal[1], normal[2] * cos - normal[0] * sin);
      list.uv.push(dot(p, u) * (Math.abs(u[0]) > 0.7 ? fits : 1) + su + start * u[0], dot(p, v) + sv);
      list.color.push(...colorAt(rock, tones, { p, middle, normal, surface, isOnSeam: seam !== null && shell.fixed[vertex] === 1 }));
    }
  }
  return { geometry: Object.fromEntries(SURFACES.flatMap((name, i) => (lists[i]!.position.length > 0 ? [[name, geometryOf(lists[i]!)]] : []))), level };
}

/** Whole pictures between both ends, for pieces of one length. */
const fitting = ({ joins, length }: Rock["settings"]) => (joins ? (Math.max(Math.round(length / 3), 1) * 3) / length : 1);

type List = Record<"position" | "normal" | "uv" | "color", number[]>;
function geometryOf(list: List): MATHS.BufferGeometry {
  const made = new MATHS.BufferGeometry();
  for (const [key, width] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]] as const) made.setAttribute(key, new MATHS.Float32BufferAttribute(list[key], width));
  return made;
}

interface Place {
  p: Triple;
  middle: Triple;
  normal: Triple;
  surface: SurfaceName;
  isOnSeam: boolean;
}
function colorAt(rock: Rock, tones: Tones, { p, middle, normal, surface, isOnSeam }: Place): Triple {
  // A little towards the middle of its face, so that a tone does not run round the corner to the next layer.
  const q: Triple = isOnSeam ? p : [mix(p[0], middle[0], 0.2), mix(p[1], middle[1], 0.2), mix(p[2], middle[2], 0.2)];
  const tone = toneAt(rock, tones, q, normal, surface);
  if (!tones.run) return tone;
  const more = runTone(rock, tones.run, q, middle, surface === "loose");
  return [tone[0] * more[0], tone[1] * more[1], tone[2] * more[2]];
}

/** How light the rock is at a point, and how green. */
function toneAt(rock: Rock, tones: Tones, [s, y, z]: Triple, normal: Triple, surface: SurfaceName): Triple {
  const { settings: r, across, run } = rock;
  if (z < 0.02 - (run ? run.back(s) : r.depth) && normal[2] < -0.9) return [0.8, 0.8, 0.8];
  const end = r.joins ? step(0, 1.2, r.length / 2 - Math.abs(s)) : 1;
  const { stains } = tones;
  // At its ends every piece is as wet, as green and as old as all the others.
  const [moss, damp, worn] = run ? [mix(0.12, tones.moss, end), mix(0.25, tones.damp, end), mix(0.4, tones.worn, end)] : [tones.moss, tones.damp, tones.worn];
  // Hollows see less of the sky.
  let hidden = 0;
  for (const [far, weight] of [[0.14, 0.34], [0.4, 0.4], [1.1, 0.42]] as const) {
    const open = rock.solid(s + normal[0] * far, y + normal[1] * far + far * 0.25, z + normal[2] * far);
    hidden += weight * clamp(1 - open / (far * 0.75), 0, 1.3);
  }
  const q = s * across[0] + y * across[1] + z * across[2];
  let light = (1 + 0.1 * end * cloud(s, y, z, 2.7, 71) + 0.06 * end * cloud(s, y, z, 0.8, 72)) * (1 - 0.62 * clamp(hidden));
  const bed = r.kind === "sandstone" || r.kind === "slate" ? chance(Math.round(q / (r.layer * 0.8)), 3, 3, 73) : 0;
  light *= 1 + 0.07 * bed;
  let warm = 0.03 * bed + 0.05 * end * cloud(s, y * 0.7, z, 3.6, 74);
  const steep = 1 - Math.abs(normal[1]);
  // Water runs down from the top and from ledges, always in the same places.
  const wash = clamp(cloud(s * 1.7, y * 0.11, z * 1.7, 0.75, 75) * 1.5 + 0.35 * cloud(s, y * 0.1, z, 2.6, 76) - 0.25) * stains * steep * end;
  light *= 1 - 0.42 * wash;
  warm -= 0.05 * wash;
  if (surface === "face") light *= 0.96 + 0.08 * clamp(y / (run ? Math.max(run.crest(s), 1) : r.height));
  else light *= 1.04 - 0.05 * worn;
  const wet = damp * step(0.7 + 0.35 * cloud(s, 0, z, 1.1, 77) * end, 0.05, y) * (surface === "loose" ? 0.5 : 1);
  light *= 1 - 0.42 * wet;
  const shade = clamp(hidden * 1.4) * 0.5;
  const grown = moss * clamp((normal[1] - 0.5) * 1.7 + shade * 0.8 + wet * 0.7 + 0.8 * cloud(s, y, z, 0.9, 78) * end - 0.75 + moss * 0.9);
  const green = clamp(grown * 1.5);
  return [light * (1 + warm) * mix(1, 0.5, green), light * mix(1, 0.72, green), light * (1 - warm) * mix(1, 0.36, green)];
}
