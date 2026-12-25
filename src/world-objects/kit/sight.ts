/**
 * Finds faces that nobody can ever see: inside another part, or closed in between parts. The whole object is drawn from many
 * directions into a picture of distances. A face is seen when it wins one pixel, or when one of its points is not clearly
 * behind the picture. So all doubt keeps the face, and the time grows only with the number of triangles.
 */
import { CORNER, type Welded } from "./weld.ts";

export interface Body {
  mesh: Pick<Welded, "index" | "corners">;
  /** Glass, flames and hair hide nothing behind them, and are always kept. */
  isSolid: boolean;
  /** Seen from its back too. */
  bothSides: boolean;
}

export interface SightOptions {
  directions?: number;
  /** Pixels along each side of the pictures. */
  size?: number;
}

export type Triple = readonly [number, number, number];

/** Even over the whole ball. */
function directionsOf(count: number): Triple[] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * i + 1) / count;
    const ring = Math.sqrt(1 - y * y);
    const angle = i * Math.PI * (3 - Math.sqrt(5)) + 0.37;
    return [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
  });
}

/** To the right and up in a picture that looks against this direction. */
export function axesOf([x, y, z]: Triple): readonly [Triple, Triple] {
  const helper: Triple = Math.abs(y) < 0.8 ? [0, 1, 0] : [1, 0, 0];
  const right: Triple = [helper[1] * z - helper[2] * y, helper[2] * x - helper[0] * z, helper[0] * y - helper[1] * x];
  const length = Math.hypot(...right);
  const side: Triple = [right[0] / length, right[1] / length, right[2] / length];
  return [side, [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]]];
}

/** Shares of the three corners for each point of a face that is tested: its middle, near its corners, near its sides. */
const POINTS: readonly Triple[] = [
  [1 / 3, 1 / 3, 1 / 3], [0.9, 0.05, 0.05], [0.05, 0.9, 0.05], [0.05, 0.05, 0.9], [0.48, 0.48, 0.04], [0.04, 0.48, 0.48], [0.48, 0.04, 0.48],
];
/** A point this many pixels behind the picture is hidden. Surfaces that turn away from the eye need more. */
const BEHIND = 1.5;
const STEEPEST = 6;

/** One picture of the object from far away. */
export class View {
  /** The closeness at each pixel, and the face that is there. */
  readonly depth: Float32Array;
  readonly winner: Int32Array;
  private readonly size: number;
  constructor(size: number) {
    this.size = size;
    this.depth = new Float32Array(size * size);
    this.winner = new Int32Array(size * size);
  }
  clear(): void {
    this.depth.fill(-Infinity);
    this.winner.fill(-1);
  }

  /** `p` holds x, y in pixels and the closeness, for each corner. */
  draw(p: Float32Array, a: number, b: number, c: number, face: number): void {
    const { size, depth, winner } = this;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [p[a]!, p[a + 1]!, p[a + 2]!, p[b]!, p[b + 1]!, p[b + 2]!, p[c]!, p[c + 1]!, p[c + 2]!];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0) return;
    const [left, right] = [Math.max(Math.ceil(Math.min(ax, bx, cx)), 0), Math.min(Math.floor(Math.max(ax, bx, cx)), size - 1)];
    const [low, high] = [Math.max(Math.ceil(Math.min(ay, by, cy)), 0), Math.min(Math.floor(Math.max(ay, by, cy)), size - 1)];
    if (left > right || low > high) return;
    const over = 1 / area;
    // The share of each corner, and how it changes with one pixel to the right.
    const [stepB, stepC] = [(cy - ay) * over, -(by - ay) * over];
    const slope = stepB * (bz - az) + stepC * (cz - az);
    for (let y = low; y <= high; y++) {
      let shareB = ((left - ax) * (cy - ay) - (y - ay) * (cx - ax)) * over;
      let shareC = ((bx - ax) * (y - ay) - (by - ay) * (left - ax)) * over;
      let z = az + shareB * (bz - az) + shareC * (cz - az);
      for (let at = y * size + left, end = y * size + right; at <= end; at++, shareB += stepB, shareC += stepC, z += slope) {
        if (shareB < -1e-5 || shareC < -1e-5 || shareB + shareC > 1.00001 || z <= depth[at]!) continue;
        depth[at] = z;
        winner[at] = face;
      }
    }
  }

  markWinners(seen: Uint8Array): void {
    for (const face of this.winner) if (face >= 0) seen[face] = 1;
  }

  /** Whether any point of the face is as close as the picture there, within `slack`. */
  shows(p: Float32Array, a: number, b: number, c: number, slack: number): boolean {
    const { size, depth } = this;
    for (const [s, t, u] of POINTS) {
      const [x, y] = [p[a]! * s + p[b]! * t + p[c]! * u, p[a + 1]! * s + p[b + 1]! * t + p[c + 1]! * u];
      const z = p[a + 2]! * s + p[b + 2]! * t + p[c + 2]! * u + slack;
      const at = Math.floor(y) * size + Math.floor(x);
      if (z >= depth[at]! || z >= depth[at + 1]! || z >= depth[at + size]! || z >= depth[at + size + 1]!) return true;
    }
    return false;
  }
}

/** All bodies in one list. `corner` tells where the numbers of each corner start in `places`. */
function gather(bodies: readonly Body[]) {
  const starts: number[] = [];
  let [faces, count] = [0, 0];
  for (const { mesh } of bodies) {
    starts.push(faces);
    faces += mesh.index.length / 3;
    count += mesh.corners.length / CORNER;
  }
  const places = new Float32Array(count * 3);
  const corner = new Uint32Array(faces * 3);
  const kind = new Uint8Array(faces);
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  let first = 0;
  for (const [k, { mesh, isSolid, bothSides }] of bodies.entries()) {
    const { index, corners } = mesh;
    for (let i = 0; i < corners.length / CORNER; i++) for (let axis = 0; axis < 3; axis++) places[(first + i) * 3 + axis] = corners[i * CORNER + axis]!;
    for (let i = 0; i < index.length; i++) corner[starts[k]! * 3 + i] = (first + index[i]!) * 3;
    kind.fill((isSolid ? 1 : 0) + (bothSides ? 2 : 0), starts[k]!, starts[k]! + index.length / 3);
    first += corners.length / CORNER;
  }
  for (let i = 0; i < places.length; i++) {
    low[i % 3] = Math.min(low[i % 3]!, places[i]!);
    high[i % 3] = Math.max(high[i % 3]!, places[i]!);
  }
  const middle = low.map((value, k) => (value + high[k]!) / 2);
  const radius = Math.hypot(...low.map((value, k) => high[k]! - value)) / 2 || 1;
  return { starts, faces, places, corner, kind, middle, radius };
}

/** For each body, one number for each triangle: 1 when somebody can see it. */
export function findSeen(bodies: readonly Body[], { directions = 96, size = 768 }: SightOptions = {}): Uint8Array[] {
  const { starts, faces, places, corner, kind, middle, radius } = gather(bodies);
  const scale = (size - 5) / (2 * radius);
  const seen = new Uint8Array(faces);
  // Nothing hides behind glass, and glass itself always stays.
  for (let face = 0; face < faces; face++) if (!(kind[face]! & 1)) seen[face] = 1;
  const view = new View(size);
  const seenFrom = new Float32Array(places.length);
  const facing = new Int8Array(faces);
  const tilt = new Float32Array(faces);
  for (const direction of directionsOf(directions)) {
    const [side, up] = axesOf(direction);
    for (let i = 0; i < places.length; i += 3) {
      const [x, y, z] = [places[i]! - middle[0]!, places[i + 1]! - middle[1]!, places[i + 2]! - middle[2]!];
      seenFrom[i] = (x * side[0] + y * side[1] + z * side[2]) * scale + size / 2;
      seenFrom[i + 1] = (x * up[0] + y * up[1] + z * up[2]) * scale + size / 2;
      seenFrom[i + 2] = (x * direction[0] + y * direction[1] + z * direction[2]) * scale;
    }
    view.clear();
    for (let face = 0; face < faces; face++) {
      const [a, b, c] = [corner[face * 3]!, corner[face * 3 + 1]!, corner[face * 3 + 2]!];
      const [ux, uy, uz] = [seenFrom[b]! - seenFrom[a]!, seenFrom[b + 1]! - seenFrom[a + 1]!, seenFrom[b + 2]! - seenFrom[a + 2]!];
      const [vx, vy, vz] = [seenFrom[c]! - seenFrom[a]!, seenFrom[c + 1]! - seenFrom[a + 1]!, seenFrom[c + 2]! - seenFrom[a + 2]!];
      const area = ux * vy - uy * vx;
      facing[face] = area > 0 || kind[face]! & 2 ? 1 : 0;
      if (!facing[face] || !(kind[face]! & 1)) continue;
      tilt[face] = Math.min(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz) / Math.abs(area), STEEPEST);
      view.draw(seenFrom, a, b, c, face);
    }
    view.markWinners(seen);
    for (let face = 0; face < faces; face++) {
      if (seen[face] || !facing[face]) continue;
      if (view.shows(seenFrom, corner[face * 3]!, corner[face * 3 + 1]!, corner[face * 3 + 2]!, BEHIND * (1 + tilt[face]!))) seen[face] = 1;
    }
  }
  return bodies.map(({ mesh }, k) => seen.slice(starts[k]!, starts[k]! + mesh.index.length / 3));
}

export function keepSeen(index: Uint32Array, seen: Uint8Array): Uint32Array {
  let count = 0;
  const kept = new Uint32Array(index.length);
  for (let face = 0; face < seen.length; face++) {
    if (!seen[face]) continue;
    kept.set(index.subarray(face * 3, face * 3 + 3), count);
    count += 3;
  }
  return kept.slice(0, count);
}
