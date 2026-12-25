/** The mesh of one piece of rock. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { mix } from "./field.ts";
import { joined, type Mesh, type Triple } from "./mesh.ts";
import { createRockSurface, type Spot, type SurfaceSettings } from "./surface.ts";

export interface RockSettings extends SurfaceSettings {
  /** Squares along one side of a face of the grid. */
  grid: number;
  tint(spot: Spot): Triple;
}
export interface Rock {
  mesh: Mesh;
  spots: Spot[];
  /** The point of the surface that lies in the direction of a point in the world. */
  onto(point: MATHS.Vector3): Spot;
  /** The point in the world from which `onto` looks. */
  centre: MATHS.Vector3;
  /** Texture coordinates for three points in the form, near three `spots`. */
  drawnAs(corners: Triple, points: readonly MATHS.Vector3[]): [number, number][];
  spacing: number;
  /** A new point in the form for one in the world. */
  toForm(point: MATHS.Vector3): MATHS.Vector3;
}

/** Two edges close together can fold the grid. There the points go back to where they were before they snapped. */
function unfold(spots: Spot[], triangles: readonly number[], centre: MATHS.Vector3, again: (i: number, snap: number) => Spot): void {
  const [ab, ac] = [new MATHS.Vector3(), new MATHS.Vector3()];
  for (let pass = 0; pass < 8; pass++) {
    const folded = new Set<number>();
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
      const at = spots[a]!.local;
      ab.subVectors(spots[b]!.local, at).cross(ac.subVectors(spots[c]!.local, at));
      // Seen from the centre, every face looks away.
      if (ab.dot(ac.subVectors(at, centre)) <= 0) folded.add(a).add(b).add(c);
    }
    for (const i of folded) spots[i] = again(i, pass < 6 ? 0 : -1);
    if (folded.size === 0) return;
  }
}

/** The underside: rings of points that get narrower, up to one in the middle. A leaning rock needs them, because its foot may be a cone. */
function closeBelow(ring: readonly number[], plain: readonly MATHS.Vector3[], triangles: number[], add: (dir: MATHS.Vector3) => number): void {
  const foot = ring.reduce((sum, at) => sum.add(plain[at]!), new MATHS.Vector3()).normalize();
  let outer = ring;
  for (const share of [0.25, 0.5, 0.75]) {
    const inner = ring.map((at) => add(plain[at]!.clone().lerp(foot, share).normalize()));
    outer.forEach((a, i) => {
      const k = (i + 1) % ring.length;
      triangles.push(inner[i]!, a, outer[k]!, inner[i]!, outer[k]!, inner[k]!);
    });
    outer = inner;
  }
  const middle = add(foot);
  outer.forEach((a, i) => triangles.push(middle, a, outer[(i + 1) % ring.length]!));
}

/** A cube around the centre, stretched to the size of the rock, so its squares have about the same size. */
export function createRock(settings: RockSettings, rng: Rng): Rock {
  const { weathering, centre, place, size, warp: bent, grid: n } = settings;
  const { faces, depth, far, evaluate } = createRockSurface(settings, rng.fork("drawing"));
  const back = place.clone().invert();
  const [east, west, north, south, top] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].map(([x, y, z]) => Math.min(far(x!, y!, z!), size * 5)) as [number, number, number, number, number];
  const spacing = ((east + west + north + south) / 2 + top) / 2 / n;
  const spots: Spot[] = [];
  const plain: MATHS.Vector3[] = [];
  const known = new Int32Array((n + 1) ** 3).fill(-1);
  const warp = Array.from({ length: n + 1 }, (_, i) => Math.tan((i / n - 0.5) * (Math.PI / 2)));
  const direction = (i: number, j: number, k: number) => {
    const [x, y, z] = [warp[i]!, warp[j]!, warp[k]!];
    return new MATHS.Vector3(x * (x > 0 ? east : west), y * (y > 0 ? top : depth), z * (z > 0 ? north : south)).normalize();
  };
  const vertex = (i: number, j: number, k: number): number => {
    const key = (i * (n + 1) + j) * (n + 1) + k;
    if (known[key]! >= 0) return known[key]!;
    const dir = direction(i, j, k);
    const inner = (at: number) => (at > n / 2 ? at - 1 : at + 1);
    let gap = Infinity;
    // The next points on the cube. Away from its edges one of the three directions leads inside.
    const [flatX, flatY, flatZ] = [i % n === 0, j % n === 0, k % n === 0];
    const onEdge = Number(flatX) + Number(flatY) + Number(flatZ) > 1;
    if (onEdge || !flatX) gap = Math.min(gap, direction(inner(i), j, k).distanceTo(dir));
    if (onEdge || !flatY) gap = Math.min(gap, direction(i, inner(j), k).distanceTo(dir));
    if (onEdge || !flatZ) gap = Math.min(gap, direction(i, j, inner(k)).distanceTo(dir));
    known[key] = spots.length;
    plain.push(dir.clone());
    spots.push(evaluate(dir, gap * 0.42));
    return known[key];
  };
  const triangles: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => {
    // The shorter diagonal follows ridges and cracks.
    if (spots[a]!.at.distanceToSquared(spots[c]!.at) < spots[b]!.at.distanceToSquared(spots[d]!.at)) triangles.push(a, b, c, a, c, d);
    else triangles.push(a, b, d, b, c, d);
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      quad(vertex(n, j, i + 1), vertex(n, j, i), vertex(n, j + 1, i), vertex(n, j + 1, i + 1));
      quad(vertex(0, j, i), vertex(0, j, i + 1), vertex(0, j + 1, i + 1), vertex(0, j + 1, i));
      quad(vertex(i, j, n), vertex(i + 1, j, n), vertex(i + 1, j + 1, n), vertex(i, j + 1, n));
      quad(vertex(i + 1, j, 0), vertex(i, j, 0), vertex(i, j + 1, 0), vertex(i + 1, j + 1, 0));
      quad(vertex(i, n, j + 1), vertex(i + 1, n, j + 1), vertex(i + 1, n, j), vertex(i, n, j));
    }
  }
  const ring = Array.from({ length: n }, (_, i) => i).flatMap((i) => [vertex(i, 0, 0), vertex(n, 0, i), vertex(n - i, 0, n), vertex(0, 0, n - i)].map((at, side) => [side * n + i, at] as const)).toSorted((a, b) => a[0] - b[0]).map(([, at]) => at);
  closeBelow(ring, plain, triangles, (dir) => {
    plain.push(dir);
    return spots.push(evaluate(dir.clone(), 0)) - 1;
  });

  unfold(spots, triangles, centre, (i, snap) => evaluate(plain[i]!.clone(), snap));

  const [one, two] = [new MATHS.Vector3(), new MATHS.Vector3()];
  const toForm = (point: MATHS.Vector3) => bent.off(point.clone()).applyMatrix4(back);
  const drawnAs: Rock["drawnAs"] = (corners, points): [number, number][] => {
    const normal = one.subVectors(points[1]!, points[0]!).cross(two.subVectors(points[2]!, points[0]!)).normalize();
    // A triangle takes the drawing of the plane that it is most parallel to, so seams lie on edges.
    let best = spots[corners[0]]!.joint;
    let most = faces[best]!.normal.dot(normal);
    const offer = (joint: number) => {
      const facing = faces[joint]!.normal.dot(normal);
      if (facing > most) [best, most] = [joint, facing];
    };
    for (const corner of corners) offer(spots[corner]!.joint);
    if (most < 0.6) faces.forEach((_, joint) => offer(joint));
    const { u, v, shift } = faces[best]!;
    return points.map((point) => [point.dot(u) + shift[0], point.dot(v) + shift[1]]);
  };
  const locals = spots.map(({ local }) => local);
  const mesh = joined({ points: spots.map(({ at }) => at), triangles, crease: mix(34, 42, weathering), tints: spots.map((spot) => settings.tint(spot)), uvs: (corners) => drawnAs(corners, corners.map((corner) => locals[corner]!)) });
  // On an edge the mean of the faces is a better direction to grow in than that of one plane.
  spots.forEach((spot, i) => (spot.normal = mesh.normals[i]!));
  return { mesh, spots, drawnAs, spacing, toForm, centre: bent.on(centre.clone().applyMatrix4(place)), onto: (point) => evaluate(toForm(point).sub(centre).normalize(), 0) };
}
