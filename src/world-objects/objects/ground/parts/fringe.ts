/** A thin strip along the border of two kinds, on which the second kind thins out over the first one. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { STRIPS } from "../textures/fringe.ts";
import type { createField } from "./field.ts";
import { TILE } from "./kinds.ts";
import { createMeeting, createTint, normalAt } from "./sheet.ts";

type Field = ReturnType<typeof createField>;
type Place = [number, number];

const inside = (value: number, side: number) => Math.min(Math.max(value, -side / 2), side / 2);

/** Follows the line where the field is 0, through a grid of squares. Each line is a list of places. */
function traceBorder(field: Field, cell: number): Place[][] {
  const { width, depth } = field.settings;
  const [columns, rows] = [Math.max(Math.round(width / cell), 4), Math.max(Math.round(depth / cell), 4)];
  const at = (column: number, row: number): Place => [(column / columns - 0.5) * width, (row / rows - 0.5) * depth];
  const values = new Float64Array((columns + 1) * (rows + 1));
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) values[row * (columns + 1) + column] = field.secondNear(...at(column, row)) || 1e-9;
  const next = new Map<string, string>();
  const places = new Map<string, Place>();
  /** The place where the line crosses the side between two corners. */
  const cross = (a: Place, b: Place): string => {
    const [p, q] = a[1] < b[1] || (a[1] === b[1] && a[0] < b[0]) ? [a, b] : [b, a];
    const key = `${p.join(" ")} ${q.join(" ")}`;
    if (!places.has(key)) {
      const [vp, vq] = [p, q].map(([c, r]) => values[r * (columns + 1) + c]!) as Place;
      const t = vp / (vp - vq);
      const [[px, pz], [qx, qz]] = [at(...p), at(...q)];
      places.set(key, [px + (qx - px) * t, pz + (qz - pz) * t]);
    }
    return key;
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      for (const corners of [[[column, row], [column, row + 1], [column + 1, row + 1]], [[column, row], [column + 1, row + 1], [column + 1, row]]] as [Place, Place, Place][]) {
        const isAbove = corners.map(([c, r]) => values[r * (columns + 1) + c]! > 0);
        // The second kind is always on the same side of the line, so all pieces point the same way.
        const alone = isAbove.findIndex((above) => above !== isAbove[0]!);
        if (alone < 0) continue;
        const k = isAbove[1] === isAbove[2] ? 0 : isAbove[0] === isAbove[2] ? 1 : 2;
        const [a, b, c] = [corners[k]!, corners[(k + 1) % 3]!, corners[(k + 2) % 3]!];
        const [first, last] = [cross(a, b), cross(a, c)];
        if (isAbove[k]) next.set(first, last);
        else next.set(last, first);
      }
    }
  }
  const lines: Place[][] = [];
  const ends = new Set(next.values());
  const starts = Array.from(next.keys());
  const follow = (start: string) => {
    const line: Place[] = [];
    let key: string | undefined = start;
    while (key !== undefined) {
      line.push(places.get(key)!);
      const after: string | undefined = next.get(key);
      next.delete(key);
      key = after;
    }
    lines.push(line);
  };
  for (const key of starts) if (!ends.has(key)) follow(key);
  for (const key of starts) if (next.has(key)) follow(key);
  return lines;
}

/** Takes away the tight bends, in which the strip would fold. A line that is closed stays closed. */
function soften(line: Place[]): Place[] {
  const last = line.length - 1;
  const isClosed = line[0]![0] === line[last]![0] && line[0]![1] === line[last]![1];
  let now = line;
  for (let round = 0; round < 4; round++) {
    const from = now;
    now = from.map(([x, z], i): Place => {
      if (!isClosed && (i === 0 || i === last)) return [x, z];
      const [a, b] = [from[i === 0 ? last - 1 : i - 1]!, from[i === last ? 1 : i + 1]!];
      return [x * 0.5 + (a[0] + b[0]) * 0.25, z * 0.5 + (a[1] + b[1]) * 0.25];
    });
  }
  return now;
}

export function addFringe(skin: Skin, field: Field, detail: number, shift: number): void {
  const { width, depth, isPatch } = field.settings;
  const size = Math.min(width, depth);
  const wide = Math.min(Math.max(size * 0.15, 0.14), 0.32);
  const step = Math.max(size / 26, Math.sqrt(width * depth) / 60, 0.05) / Math.min(detail * 1.4, 1);
  const [tintAt, meet] = [createTint(field), createMeeting(field)];
  // From a little inside the second kind to the last blade.
  const rows = [-0.32, 0, 0.4, 1];
  const strip = TILE / STRIPS;
  // On a narrow strip the drawing is smaller, also along the border.
  const dense = Math.max(Math.sqrt(strip / (wide * 1.32)), 1);
  for (const line of traceBorder(field, step).map(soften)) {
    // Round a small spot the strip would only be a fan.
    const long = line.reduce((sum, [x, z], i) => (i === 0 ? 0 : sum + Math.hypot(x - line[i - 1]![0], z - line[i - 1]![1])), 0);
    if (long * 0.11 < wide) continue;
    let along = shift * TILE;
    let before: { at: MATHS.Vector3; normal: MATHS.Vector3; uv: Place; tint: Tint }[] | null = null;
    line.forEach(([x, z], i) => {
      if (i > 0) along += Math.hypot(x - line[i - 1]![0], z - line[i - 1]![1]) * dense;
      const by = step * 0.6;
      const [dx, dz] = [field.secondNear(x + by, z) - field.secondNear(x - by, z), field.secondNear(x, z + by) - field.secondNear(x, z - by)];
      const slope = Math.hypot(dx, dz) || 1;
      const row = rows.map((out) => {
        let [px, pz] = [inside(x - (dx / slope) * out * wide, width), inside(z - (dz / slope) * out * wide, depth)];
        // On a patch it stays inside the rim.
        const r = isPatch ? field.rim(px, pz) : 0;
        if (r > 0.97) [px, pz] = [px * (0.97 / r), pz * (0.97 / r)];
        const at = new MATHS.Vector3(px, field.height(px, pz) + (out < 0 ? 0.003 : 0.0065), pz);
        const [tint, near] = [tintAt(px, pz), meet(0, true)];
        const share = 0.5 + 0.7 * Math.max(out, 0);
        return { at, normal: normalAt(field, px, pz, 0.03), uv: [along, (0.005 + ((out + 0.32) / 1.32) * 0.99) * strip] as Place, tint: tint.map((value, c) => value * near[c]! ** share) as [number, number, number] };
      });
      if (before) {
        for (let k = 0; k < row.length - 1; k++) {
          const [a, b, c, d] = [before[k]!, row[k]!, row[k + 1]!, before[k + 1]!];
          for (const all of [[a, b, c], [a, c, d]] as const) {
            const across = new MATHS.Vector3().subVectors(all[1].at, all[0].at).cross(new MATHS.Vector3().subVectors(all[2].at, all[0].at));
            const [[u0, v0], [u1, v1], [u2, v2]] = [all[0].uv, all[1].uv, all[2].uv];
            const share = Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) / Math.max(across.length(), 1e-9);
            // In a tight bend the strip folds or opens like a fan. There it would show smeared blades, so it has a gap.
            if (share < 0.28 || share > 3.4) continue;
            const turned = across.y < 0;
            const [p, q, s] = turned ? [all[0], all[2], all[1]] : all;
            skin.triangle([p.at, q.at, s.at], [p.uv, q.uv, s.uv], { normals: [p.normal, q.normal, s.normal], tints: [p.tint, q.tint, s.tint] });
          }
        }
      }
      before = row;
    });
  }
}
