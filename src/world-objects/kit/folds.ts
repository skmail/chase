/** The sharp edges and open borders of a mesh: lines for drawings, and white cut edges for paper. */

/** Two faces that meet with more degrees than this have a sharp edge between them. */
const SHARP = 28;
/** Card bends on a round form, and is cut or folded only here. */
const FOLDED = 40;
const nameAt = (p: Float32Array, i: number) => `${Math.round(p[i]! * 10_000)},${Math.round(p[i + 1]! * 10_000)},${Math.round(p[i + 2]! * 10_000)}`;

/** Calls `use` for each triangle at a fold, with the place where it begins and its side: 0 from the first corner to the second. `isFirst` is true once for each fold. */
export function eachFold(position: Float32Array, use: (triangle: number, side: number, isFirst: boolean) => void, degrees = SHARP): void {
  const least = Math.cos((degrees * Math.PI) / 180);
  /** Each edge waits for the face on its other side, which goes along it the other way. */
  const waiting = new Map<string, { triangle: number; side: number }>();
  const normals = new Float32Array(position.length / 3);
  for (let i = 0; i < position.length; i += 9) {
    const names = [0, 3, 6].map((k) => nameAt(position, i + k));
    if (names[0] === names[1] || names[1] === names[2] || names[2] === names[0]) continue;
    const at = (k: number) => position[i + k]!;
    const [ux, uy, uz, vx, vy, vz] = [at(3) - at(0), at(4) - at(1), at(5) - at(2), at(6) - at(0), at(7) - at(1), at(8) - at(2)];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const long = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) normals[i / 3 + k] = n[k]! / long;
    for (let side = 0; side < 3; side++) {
      const [here, there] = [names[side]!, names[(side + 1) % 3]!];
      const other = waiting.get(`${there} ${here}`);
      if (!other) {
        if (!waiting.has(`${here} ${there}`)) waiting.set(`${here} ${there}`, { triangle: i, side });
        continue;
      }
      const o = other.triangle / 3;
      if (normals[i / 3]! * normals[o]! + normals[i / 3 + 1]! * normals[o + 1]! + normals[i / 3 + 2]! * normals[o + 2]! <= least) {
        use(i, side, true);
        use(other.triangle, other.side, false);
      }
      waiting.delete(`${there} ${here}`);
    }
  }
  for (const { triangle, side } of waiting.values()) use(triangle, side, true);
}

/** Sharp edges and open borders as pairs of points. */
export function creases(position: Float32Array): Float32Array {
  const lines: number[] = [];
  eachFold(position, (i, side, isFirst) => {
    if (!isFirst) return;
    for (const corner of [side, (side + 1) % 3]) for (let k = 0; k < 3; k++) lines.push(position[i + corner * 3 + k]!);
  });
  return Float32Array.from(lines);
}

/** For each corner of each triangle how far it lies from the fold on the other side, in metres. 0 is no fold. */
export function foldHeights(position: Float32Array): Float32Array {
  const heights = new Float32Array(position.length / 3);
  eachFold(position, (i, side) => {
    const [a, b, c] = [i + side * 3, i + ((side + 1) % 3) * 3, i + ((side + 2) % 3) * 3];
    const along = [0, 1, 2].map((k) => position[b + k]! - position[a + k]!);
    const out = [0, 1, 2].map((k) => position[c + k]! - position[a + k]!);
    const long = Math.hypot(...along) || 1;
    const on = along.reduce((sum, x, k) => sum + x * out[k]!, 0) / long;
    heights[c / 3] = Math.sqrt(Math.max(out.reduce((sum, x) => sum + x * x, 0) - on * on, 1e-12));
  }, FOLDED);
  return heights;
}
