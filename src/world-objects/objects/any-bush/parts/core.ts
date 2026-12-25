import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { clamp, type Form, type V } from "./form.ts";
import type { Tone } from "./leaves.ts";

export interface CoreOptions {
  /** Distance between two corners. */
  cell: number;
  dark: number;
  ends: number;
  /** Depth of the hollows between two clumps of leaves, in metres. */
  rough: number;
}

/** Hollows deeper than the bush is thick would fold its skin. */
const depthOf = ({ half }: Form, wished: number) => Math.min(wished, half.x * 0.2, half.y * 0.2, half.z * 0.2);
/** The underside is pressed flat on the ground. Pulled up, it would come through the top of a low bush. */
const fallen = (y: number, middle: number, hollow: number) => (y > middle ? middle + (y - middle) * hollow : y);

/** The dense inside: one closed skin of drawn leaves, darker than the real leaves that grow out of it. Returns its bounds. */
export function addCore(form: Form, tone: Tone, { cell, dark, ends, rough: wished }: CoreOptions, skin: Skin): MATHS.Box3 {
  const rough = depthOf(form, wished);
  const box = new MATHS.Box3();
  const { half } = form;
  const steps = (length: number) => clamp(Math.round((length * 2) / cell), 3, 22);
  const [nx, ny, nz] = [steps(half.x), steps(half.y), steps(half.z)];
  for (let side = 0; side < 6; side++) {
    const [columns, rows] = side < 2 ? [nx, ny] : side < 4 ? [nz, ny] : [nx, nz];
    // Measured on the real form, so the drawn leaves keep their size on a cone and round a corner.
    const grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c) => form.onSide(side, (c / columns) * 2 - 1, (r / rows) * 2 - 1)));
    const middle = Math.floor(columns / 2);
    const across = grid.map((row) => {
      const sums = row.map(() => 0);
      for (let c = middle + 1; c <= columns; c++) sums[c] = sums[c - 1]! + row[c]!.distanceTo(row[c - 1]!);
      for (let c = middle - 1; c >= 0; c--) sums[c] = sums[c + 1]! - row[c]!.distanceTo(row[c + 1]!);
      return sums;
    });
    const along = [0];
    for (let r = 1; r <= rows; r++) along.push(along[r - 1]! + grid[r]![middle]!.distanceTo(grid[r - 1]![middle]!));
    const corners: { p: V; n: V; uv: [number, number]; tint: Tint }[] = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= columns; c++) {
        const p = grid[r]![c]!.clone();
        const flat = (side === 2 || side === 3) && ends > 0.5;
        const n = flat ? new MATHS.Vector3(side === 2 ? 1 : -1, 0, 0) : form.normalAt(p);
        const dead = tone.deadAt(p);
        // A dead part falls in, and its hollow is brown.
        // Hollows between the clumps. The same place on two sides of an edge falls in by the same amount.
        const pit = flat ? 0 : (0.5 + 0.5 * Math.sin(p.x * 61 + p.y * 37 + 1) * Math.sin(p.z * 53 - p.y * 29 + 2) + 0.35 * Math.sin((p.x - p.z) * 97 + p.y * 71)) * (1 - ends * clamp(Math.abs(p.x) / half.x - 0.8) * 5);
        const reach = p.distanceTo(form.centre);
        const hollow = (1 - dead * 0.3 * (1 - ends)) * (1 - (clamp(pit) * rough) / Math.max(reach, rough * 2));
        p.set(p.x * (ends > 0.5 ? 1 : hollow), fallen(p.y, form.centre.y, hollow), p.z * hollow);
        box.expandByPoint(p);
        const deep = 1 - 0.38 * clamp(pit);
        const [red, green, blue] = tone.at(grid[r]![c]!, n, null);
        const light = dark * (0.86 + 0.2 * n.y) * (1 - dead * 0.3) * deep;
        const flip = side === 1 || side === 3 ? 1.7 : side * 0.31;
        corners.push({ p, n, uv: [across[r]![c]! + flip, along[r]! + flip * 0.6], tint: [red * light, green * light, blue * light] });
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const i = r * (columns + 1) + c;
        const square = [corners[i]!, corners[i + 1]!, corners[i + columns + 2]!, corners[i + columns + 1]!] as const;
        for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]] as const) {
          const face = [square[a], square[b], square[d]] as const;
          skin.triangle([face[0].p, face[1].p, face[2].p], face.map(({ uv }) => uv), { normals: face.map(({ n }) => n), tints: face.map(({ tint }) => tint) });
        }
      }
    }
  }
  return box;
}
