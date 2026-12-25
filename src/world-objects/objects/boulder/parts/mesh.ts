/** Turns shared points and triangles into the arrays of a geometry, with hard and soft edges. */
import * as MATHS from "../../../maths/index.ts";

export type Triple = [number, number, number];
export interface MeshSource {
  points: readonly MATHS.Vector3[];
  /** Three numbers of points per triangle. */
  triangles: readonly number[];
  /** Edges with a sharper angle stay hard, in degrees. */
  crease: number;
  tints: readonly Triple[];
  uvs(corners: Triple, normal: MATHS.Vector3): [number, number][];
}
export interface Mesh {
  geometry: MATHS.BufferGeometry;
  /** The mean direction of the surface at every point. */
  normals: MATHS.Vector3[];
  triangles: readonly number[];
}

export function joined({ points, triangles, crease, tints, uvs }: MeshSource): Mesh {
  const count = triangles.length / 3;
  const [normals, areas] = [new Float64Array(count * 3), new Float64Array(count)];
  const starts = new Int32Array(points.length + 1);
  const [ab, ac] = [new MATHS.Vector3(), new MATHS.Vector3()];
  for (let t = 0; t < count; t++) {
    const a = points[triangles[t * 3]!]!;
    ab.subVectors(points[triangles[t * 3 + 1]!]!, a);
    ac.subVectors(points[triangles[t * 3 + 2]!]!, a);
    ab.cross(ac);
    areas[t] = ab.length();
    if (areas[t]! > 1e-10) ab.divideScalar(areas[t]!);
    else ab.set(0, 0, 0);
    normals.set([ab.x, ab.y, ab.z], t * 3);
    for (let k = 0; k < 3; k++) starts[triangles[t * 3 + k]! + 1]!++;
  }
  for (let i = 1; i < starts.length; i++) starts[i]! += starts[i - 1]!;
  const around = new Int32Array(triangles.length);
  const filled = starts.slice();
  for (let i = 0; i < triangles.length; i++) around[filled[triangles[i]!]!++] = Math.floor(i / 3);

  const kept = areas.reduce((sum, area) => sum + (area > 1e-8 ? 1 : 0), 0);
  const [position, normal, color] = [new Float32Array(kept * 9), new Float32Array(kept * 9), new Float32Array(kept * 9)];
  const uv = new Float32Array(kept * 6);
  const limit = Math.cos((crease * Math.PI) / 180);
  const own = new MATHS.Vector3();
  for (let t = 0, out = 0; t < count; t++) {
    if (areas[t]! <= 1e-8) continue;
    const corners: Triple = [triangles[t * 3]!, triangles[t * 3 + 1]!, triangles[t * 3 + 2]!];
    own.fromArray(normals, t * 3);
    const drawn = uvs(corners, own);
    for (let k = 0; k < 3; k++, out++) {
      const at = corners[k]!;
      points[at]!.toArray(position, out * 3);
      let [x, y, z] = [0, 0, 0];
      for (let i = starts[at]!; i < starts[at + 1]!; i++) {
        const other = around[i]!;
        const [nx, ny, nz] = [normals[other * 3]!, normals[other * 3 + 1]!, normals[other * 3 + 2]!];
        if (nx * own.x + ny * own.y + nz * own.z < limit) continue;
        x += nx * areas[other]!;
        y += ny * areas[other]!;
        z += nz * areas[other]!;
      }
      const length = Math.hypot(x, y, z);
      if (length > 1e-12) normal.set([x / length, y / length, z / length], out * 3);
      else own.toArray(normal, out * 3);
      color.set(tints[at]!, out * 3);
      uv.set(drawn[k]!, out * 2);
    }
  }
  const geometry = new MATHS.BufferGeometry();
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3]] as const) {
    geometry.setAttribute(name, new MATHS.BufferAttribute(values, size));
  }
  const means = points.map((_, at) => {
    const mean = new MATHS.Vector3();
    for (let i = starts[at]!; i < starts[at + 1]!; i++) {
      const t = around[i]!;
      mean.x += normals[t * 3]! * areas[t]!;
      mean.y += normals[t * 3 + 1]! * areas[t]!;
      mean.z += normals[t * 3 + 2]! * areas[t]!;
    }
    return mean.lengthSq() > 1e-20 ? mean.normalize() : mean.set(0, 1, 0);
  });
  return { geometry, triangles, normals: means };
}
