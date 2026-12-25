import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Runner } from "./grow.ts";
import { clamp, mix, place, roomAt, smooth, type Site } from "./place.ts";

/** Where the leaves close to a mass, and how far it stands off the wall. */
export interface Mass {
  /** Metres to the edge of the mass. Positive is inside. */
  inside(s: number, h: number): number;
  /** Distance of the leaf surface from the wall. */
  depth(s: number, h: number): number;
  /** The largest depth. A leaf without a stalk starts below it, so it always grows out of the mass. */
  deepest: number;
}
interface Grid {
  columns: number;
  rows: number;
  cell: number;
  left: number;
  low: number;
  inside: Float32Array;
  deep: Float32Array;
  lift: Float32Array;
}

/** The nearest line of the grid. */
const span = (way: number, last: number) => clamp(Math.round(way), 0, last);

/** Evens out steep steps between neighbours that are both in the mass. */
function even(values: Float32Array, inside: Float32Array, columns: number): void {
  const old = values.slice();
  for (let i = 0; i < old.length; i++) {
    if (inside[i]! <= 0) continue;
    let [sum, count] = [old[i]! * 2, 2];
    for (const j of [i - 1, i + 1, i - columns, i + columns]) {
      if (j < 0 || j >= old.length || inside[j]! <= 0) continue;
      sum += old[j]!;
      count++;
    }
    values[i] = sum / count;
  }
}

function gridOf(site: Site, runners: readonly Runner[], options: MassOptions, rng: Rng): Grid {
  const [wide, high] = [site.right - site.left + 0.2, site.top];
  const { cell } = options;
  const [columns, rows] = [Math.ceil(wide / cell) + 1, Math.ceil(high / cell) + 1];
  const [left, low] = [site.left - 0.1, 0.03];
  const inside = new Float32Array(columns * rows).fill(-1);
  const deep = new Float32Array(columns * rows);
  /** How far the nearest runner is from the wall. The leaves are in front of it. */
  const lift = new Float32Array(columns * rows);
  const waves = Array.from({ length: 5 }, (_, i) => ({ x: rng.range(4, 8) * (1 + i * 0.55), y: rng.range(3, 6) * (1 + i * 0.55), at: rng.range(0, 6.3), size: 1 / (1 + i * 0.5) }));
  for (const { points, cover, kind } of runners) {
    if (cover <= 0) continue;
    points.forEach((from, k) => {
      const to = points[k + 1];
      if (!to) return;
      const taper = 1 - 0.55 * (k / points.length) ** 2;
      const reach = cover * (kind === "trunk" ? smooth(from.h / Math.max(options.bare, 0.02)) : smooth((from.h - options.bare * 0.6) / Math.max(options.bare * 0.6, 0.02))) * taper;
      if (reach < 0.03) return;
      const [dx, dy] = [to.s - from.s, to.h - from.h];
      const square = dx * dx + dy * dy || 1;
      for (let r = span((Math.min(from.h, to.h) - reach * 1.6 - low) / cell, rows - 1); r <= span((Math.max(from.h, to.h) + reach * 1.6 - low) / cell, rows - 1); r++) {
        for (let c = span((Math.min(from.s, to.s) - reach * 1.6 - left) / cell, columns - 1); c <= span((Math.max(from.s, to.s) + reach * 1.6 - left) / cell, columns - 1); c++) {
          const [x, y] = [left + c * cell - from.s, low + r * cell - from.h];
          const t = clamp((x * dx + y * dy) / square, 0, 1);
          const near = reach - Math.hypot(x - dx * t, y - dy * t);
          const i = r * columns + c;
          if (near > inside[i]!) [inside[i], lift[i]] = [near, mix(from.out, to.out, t)];
        }
      }
    });
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [s, h, i] = [left + c * cell, low + r * cell, r * columns + c];
      const wave = waves.reduce((sum, { x, y, at, size }) => sum + size * Math.sin(s * x + at + Math.sin(h * y * 0.6) * 1.3) * Math.sin(h * y + at * 2), 0);
      const room = Math.min(roomAt(site, s, h) - options.leaf * 0.35 - cell * 0.35, site.top - h, s - site.left, site.right - s);
      inside[i] = Math.min(inside[i]! * (1 + wave * 0.22) - options.leaf * 0.38, room);
      deep[i] = 0.008 + options.thick * smooth(inside[i]! / Math.max(options.cover * 0.85, 0.05)) * clamp(0.72 + wave * 0.42, 0.25, 1.5) * (0.65 + 0.35 * smooth(h / 0.5));
      deep[i] = Math.max(deep[i]!, lift[i]! + 0.006);
    }
  }
  for (const values of [deep, deep, lift, lift]) even(values, inside, columns);
  return { columns, rows, cell, left, low, inside, deep, lift };
}

export interface MassOptions {
  /** Distance between two points of the mass. */
  cell: number;
  thick: number;
  cover: number;
  leaf: number;
  /** false for a plant without enough leaves to close. */
  closed: boolean;
  /** Height up to which the stems are bare. */
  bare: number;
  /** Colour at a place: `light` is 0 in a hollow or at the edge, 1 on a hump. */
  tint(s: number, h: number, light: number): Tint;
}

/** One skin of drawn leaves over the runners, cut along its ragged edge. */
export function addMass(site: Site, runners: readonly Runner[], options: MassOptions, rng: Rng, skin: Skin): Mass {
  const grid = gridOf(site, runners, options, rng);
  const { columns, rows, cell, left, low, inside, deep, lift } = grid;
  if (!options.closed) return { inside: () => -1, depth: () => 0.006, deepest: 0.006 };
  const read = (values: Float32Array, s: number, h: number) => {
    const [x, y] = [clamp((s - left) / cell, 0, columns - 1.001), clamp((h - low) / cell, 0, rows - 1.001)];
    const [c, r] = [Math.floor(x), Math.floor(y)];
    const i = r * columns + c;
    return mix(mix(values[i]!, values[i + 1]!, x - c), mix(values[i + columns]!, values[i + columns + 1]!, x - c), y - r);
  };
  interface Corner { out: number; at: MATHS.Vector3; normal: MATHS.Vector3; uv: [number, number]; tint: Tint }
  const corners = new Map<number, Corner>();
  const cornerAt = (key: number, s: number, h: number, out: number, edge: boolean): Corner => {
    const known = corners.get(key);
    if (known) return known;
    const light = edge ? 0.35 : clamp((out - 0.008) / Math.max(options.thick, 0.01), 0, 1);
    const corner = { out, at: place(site, { s, h, out }), normal: new MATHS.Vector3(), uv: [s, h] as [number, number], tint: options.tint(s, h, light) };
    corners.set(key, corner);
    return corner;
  };
  const triangles: [Corner, Corner, Corner][] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const square = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]] as const;
      const polygon: Corner[] = [];
      square.forEach(([x, y], k) => {
        const [nx, ny] = square[(k + 1) % 4]!;
        const [i, j] = [y * columns + x, ny * columns + nx];
        const [a, b] = [inside[i]!, inside[j]!];
        if (a > 0) polygon.push(cornerAt(i * 3, left + x * cell, low + y * cell, deep[i]!, false));
        if (a > 0 === b > 0) return;
        const t = clamp(a / (a - b), 0.06, 0.94);
        const across = nx !== x;
        polygon.push(cornerAt(Math.min(i, j) * 3 + (across ? 1 : 2), left + mix(x, nx, t) * cell, low + mix(y, ny, t) * cell, 0.006 + 0.8 * lift[a > 0 ? i : j]!, true));
      });
      for (let k = 2; k < polygon.length; k++) triangles.push([polygon[0]!, polygon[k - 1]!, polygon[k]!]);
    }
  }
  for (const [a, b, c] of triangles) {
    const facing = b.at.clone().sub(a.at).cross(c.at.clone().sub(a.at));
    for (const corner of [a, b, c]) corner.normal.add(facing);
  }
  for (const { normal } of corners.values()) if (normal.lengthSq() > 1e-16) normal.normalize(); else normal.set(0, 0, 1);
  for (const face of triangles) {
    const [a, b, c] = face;
    skin.triangle([a.at, b.at, c.at], [a.uv, b.uv, c.uv], { normals: face.map(({ normal }) => normal), tints: face.map(({ tint }) => tint) });
  }
  let deepest = 0;
  for (const { out } of corners.values()) deepest = Math.max(deepest, out);
  return {
    deepest,
    inside: (s, h) => read(inside, s, h),
    depth: (s, h) => (read(inside, s, h) > 0 ? read(deep, s, h) : 0.006),
  };
}
