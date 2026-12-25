/** A surface through closed rings, with smooth normals and its own texture coordinates and colours for every point. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export interface Corner {
  at: MATHS.Vector3;
  uv: readonly [number, number];
  tint: Tint;
}

/** Rings run outwards from the top of a form, then round its edge and back below it. Columns turn from +x to +z. */
export function addSheet(skin: Skin, rings: readonly (readonly Corner[])[]): void {
  const columns = rings[0]!.length;
  const last = rings.length - 1;
  const corners = rings.flat();
  const normals = corners.map(() => new MATHS.Vector3());
  const [ab, ac] = [new MATHS.Vector3(), new MATHS.Vector3()];
  const collect = (a: number, b: number, c: number) => {
    const from = corners[a]!.at;
    ab.subVectors(corners[b]!.at, from).cross(ac.subVectors(corners[c]!.at, from));
    normals[a]!.add(ab);
    normals[b]!.add(ab);
    normals[c]!.add(ab);
  };
  const everyFace = (use: (a: number, b: number, c: number) => void) => {
    for (let r = 0; r < last; r++) {
      for (let k = 0; k < columns; k++) {
        const [own, next] = [r * columns + k, r * columns + ((k + 1) % columns)];
        use(own, next, next + columns);
        use(own, next + columns, own + columns);
      }
    }
  };
  everyFace(collect);
  // A ring that is a single point has one normal.
  for (const start of [0, last * columns]) {
    if (corners[start]!.at.distanceToSquared(corners[start + (columns >> 1)]!.at) > 1e-14) continue;
    const ring = normals.slice(start, start + columns);
    const sum = ring.reduce((all, normal) => all.add(normal), new MATHS.Vector3());
    for (const normal of ring) normal.copy(sum);
  }
  for (const normal of normals) if (normal.lengthSq() < 1e-26) normal.set(0, 1, 0); else normal.normalize();
  everyFace((a, b, c) => {
    const [p, q, s] = [corners[a]!, corners[b]!, corners[c]!];
    skin.triangle([p.at, q.at, s.at], [p.uv, q.uv, s.uv], { normals: [normals[a]!, normals[b]!, normals[c]!], tints: [p.tint, q.tint, s.tint] });
  });
}
