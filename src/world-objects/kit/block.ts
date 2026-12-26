/** A block with soft edges: housings, doors, boards, cushions of foam, stones that were cut. Never a plain box. */
import * as MATHS from "../maths/index.ts";
import type { Skin, Tint } from "./shape.ts";

export interface BlockOptions {
  /** Radius of the edges and corners in metres. */
  radius: number;
  /** Steps in each round edge. 3 for a small edge, 6 to 8 for a large one that is seen from close by. */
  steps?: number;
  /** How far the middle of each face stands out, in metres. Pressed steel and plastic are never quite flat. */
  bulge?: number;
  /** Cells on the longest side of the flat part. More are only needed for `bend`. */
  cells?: number;
  /** Moves the finished points: a taper, a bend, dents. Normals follow. The place is told in metres around the middle. */
  bend?: (point: MATHS.Vector3) => void;
  tint?: (point: MATHS.Vector3) => Tint;
  shift?: readonly [number, number];
  /** Faces that nobody sees can stay away. */
  without?: readonly Face[];
}
export type Face = "left" | "right" | "bottom" | "top" | "back" | "front";

/** Which axis a face looks along, to which side, and the two axes of its pattern. */
const FACES: Record<Face, readonly [axis: number, side: number, across: number, up: number]> = {
  right: [0, 1, 2, 1], left: [0, -1, 2, 1], top: [1, 1, 0, 2], bottom: [1, -1, 0, 2], front: [2, 1, 0, 1], back: [2, -1, 0, 1],
};

/** Places along one side: closer together in the round edges. The angle goes to 45 degrees, where the next face starts. */
function placesOf(half: number, radius: number, steps: number, cells: number): number[] {
  const flat = half - radius;
  const curve = Array.from({ length: steps }, (_, i) => flat + radius * Math.tan(((i + 1) / steps) * (Math.PI / 4)));
  const inside = Array.from({ length: cells + 1 }, (_, i) => -flat + (2 * flat * i) / cells);
  return [...curve.map((value) => -value).reverse(), ...inside, ...curve];
}

/** Adds a block around the origin of `matrix`, `size` metres large in x, y and z. */
export function addBlock(skin: Skin, matrix: MATHS.Matrix4, size: readonly [number, number, number], options: BlockOptions): void {
  const { steps = 4, bulge = 0, cells = 1, bend, tint, shift = [0, 0], without = [] } = options;
  const half = size.map((value) => value / 2) as [number, number, number];
  const radius = Math.max(Math.min(options.radius, ...half.map((value) => value * 0.98)), 1e-4);
  const longest = Math.max(...size);
  const lines = half.map((value) => placesOf(value, radius, steps, Math.max(Math.round((cells * value * 2) / longest), bulge > 0 ? 4 : 1)));
  const turned = new MATHS.Matrix3().getNormalMatrix(matrix);
  const isMirrored = matrix.determinant() < 0;

  const place = (cube: [number, number, number]): MATHS.Vector3 => {
    const inner = cube.map((value, k) => Math.min(Math.max(value, radius - half[k]!), half[k]! - radius)) as [number, number, number];
    const out = new MATHS.Vector3(cube[0] - inner[0], cube[1] - inner[1], cube[2] - inner[2]).normalize();
    const point = new MATHS.Vector3(...inner).addScaledVector(out, radius);
    if (bulge > 0) {
      const [a, b, c] = [0, 1, 2].map((k) => 1 - (point.getComponent(k) / half[k]!) ** 2) as [number, number, number];
      point.x += out.x * bulge * b * c;
      point.y += out.y * bulge * a * c;
      point.z += out.z * bulge * a * b;
    }
    bend?.(point);
    return point;
  };

  for (const [name, [axis, side, across, up]] of Object.entries(FACES) as [Face, (typeof FACES)[Face]][]) {
    if (without.includes(name)) continue;
    const [us, vs] = [lines[across]!, lines[up]!];
    const cubeAt = (u: number, v: number): [number, number, number] => {
      const cube: [number, number, number] = [0, 0, 0];
      cube[axis] = side * half[axis]!;
      cube[across] = u;
      cube[up] = v;
      return cube;
    };
    const at = vs.map((v) => us.map((u) => place(cubeAt(u, v))));
    // The normal comes from the points close by, so every bend is seen in the light.
    const near = radius * 0.02;
    const isFlipped = new MATHS.Vector3().setComponent(across, 1).cross(new MATHS.Vector3().setComponent(up, 1)).getComponent(axis) * side < 0;
    const normals = vs.map((v) =>
      us.map((u) => {
        const across1 = place(cubeAt(u + near, v)).sub(place(cubeAt(u - near, v)));
        const up1 = place(cubeAt(u, v + near)).sub(place(cubeAt(u, v - near)));
        const normal = across1.cross(up1);
        return (isFlipped ? normal.negate() : normal).applyMatrix3(turned).normalize();
      })
    );
    const tints = at.map((row) => row.map((point) => tint?.(point) ?? ([1, 1, 1] as const)));
    const points = at.map((row) => row.map((point) => point.clone().applyMatrix4(matrix)));
    const patch = (corners: readonly (readonly [number, number])[]) => {
      const [a, b, c] = (isFlipped !== isMirrored ? [corners[0]!, corners[2]!, corners[1]!] : corners) as [readonly [number, number], readonly [number, number], readonly [number, number]];
      const each = <T>(read: (i: number, j: number) => T): [T, T, T] => [read(...a), read(...b), read(...c)];
      skin.triangle(each((i, j) => points[i]![j]!), each((i, j) => [shift[0] + us[j]!, shift[1] + vs[i]!] as const), {
        normals: each((i, j) => normals[i]![j]!), tints: each((i, j) => tints[i]![j]!),
      });
    };
    for (let i = 0; i < vs.length - 1; i++) {
      for (let j = 0; j < us.length - 1; j++) {
        patch([[i, j], [i, j + 1], [i + 1, j + 1]]);
        patch([[i, j], [i + 1, j + 1], [i + 1, j]]);
      }
    }
  }
}
