import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";

export type V = MATHS.Vector3;
export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

export interface FormSpec {
  width: number;
  height: number;
  depth: number;
  /** 0 is round seen from above, 1 is square. */
  plan: number;
  /** 0 is round seen from the side, 1 has a flat top and straight sides. */
  flat: number;
  /** -1 is a cone, 1 is wider at the top. */
  top: number;
  /** 1 cuts both ends in x flat, so pieces join. */
  ends: number;
  lumps: number;
  /** Where the foliage starts, as a part of the height. Below 0 the form is a dome that sits in the ground. */
  lift: number;
}
export interface Spot { at: V; normal: V }

/** The outline that the foliage fills. Everything else asks it where the outside is. */
export interface Form {
  half: V;
  centre: V;
  /** 0 in the middle, 1 on the outline. */
  depthAt(p: V): number;
  normalAt(p: V): V;
  /** The place on the outline for a place on one of the six sides of a box, with s and t from -1 to 1. */
  onSide(side: number, s: number, t: number): V;
  /** Well spread places over the outline. `under` and `end` say how many go below and on the flat ends. */
  spots(count: number, rng: Rng, share: { under: number; end: number }): Spot[];
  /** The same outline, `by` metres further in. Flat ends stay where they are. */
  inset(by: number): Form;
  area: number;
  /** 0 is round seen from above, 1 is square. */
  square: number;
}

/** Height below the ground is pressed together, so a dome closes just under it. */
const settle = (y: number) => (y < 0 ? y * 0.06 : y);

const norm = (a: number, b: number, k: number) => (a > b ? a * (1 + (b / a) ** k) ** (1 / k) : b < 1e-9 ? 0 : b * (1 + (a / b) ** k) ** (1 / k));

export function createForm(spec: FormSpec, waves: readonly number[], shrink = 0): Form {
  const foot = spec.lift * spec.height;
  const half = new MATHS.Vector3(spec.width / 2 - shrink * (1 - spec.ends), (spec.height - foot) / 2 - shrink * 0.8, spec.depth / 2 - shrink).max(new MATHS.Vector3(0.02, 0.02, 0.02));
  const centre = new MATHS.Vector3(0, (spec.height + foot) / 2, 0);
  const plan = lerp(2, 14, spec.plan ** 1.6);
  const profile = lerp(2, 12, spec.flat ** 1.6);
  const joint = lerp(2.4, 40, spec.ends);
  // The same for the core and the outline, so their lumps lie over each other.
  const size = Math.max(Math.min(spec.width / 2, spec.depth / 2, (spec.height - foot) * 0.8), Math.max(spec.width, spec.depth, spec.height) * 0.2);
  const wave = (x: number, y: number, z: number) => {
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      const [pitch, a, b, c] = [(2.1 + i * 1.5) / size, waves[i * 3]!, waves[i * 3 + 1]!, waves[i * 3 + 2]!];
      sum += (Math.sin(x * pitch + a) * Math.cos(z * pitch + b) + Math.sin(y * pitch * 1.2 + c + x * pitch * 0.5)) / (2 + i);
    }
    return sum * 0.55;
  };
  const slimAt = (v: number) => {
    const t = clamp((v + 1) / 2);
    return spec.top < 0 ? 1 + spec.top * 0.94 * t : lerp(1, lerp(0.32, 1, t), spec.top);
  };
  const measure = (x: number, y: number, z: number): number => {
    const v = y / half.y;
    const slim = slimAt(v);
    const across = Math.abs(z / (half.z * slim));
    const along = Math.abs(x / (half.x * lerp(slim, 1, spec.ends)));
    const free = norm(norm(along, across, plan), Math.abs(v), profile);
    const bound = norm(across, Math.abs(v), profile);
    const cut = spec.ends > 0.97 ? Math.max(bound, along) : norm(bound, along, joint);
    // Lumps end before a flat end, so the next piece meets the same section.
    const calm = lerp(1, smooth((1 - along) * 4), spec.ends);
    return lerp(free, cut, spec.ends) / (1 + spec.lumps * 0.17 * calm * wave(x, y, z));
  };
  const reach = (way: V): number => {
    let [low, high] = [0, 4];
    for (let i = 0; i < 17; i++) {
      const middle = (low + high) / 2;
      if (measure(way.x * middle, way.y * middle, way.z * middle) < 1) low = middle;
      else high = middle;
    }
    return low;
  };
  const even = (s: number, soft: number) => lerp(Math.tan((s * Math.PI) / 4), Math.sign(s) * (1 - (1 - Math.abs(s)) ** 1.35), soft);
  const onSide = (side: number, s: number, t: number): V => {
    const sign = side % 2 === 0 ? 1 : -1;
    const [a, b] = [even(s, Math.max(spec.plan, spec.ends)), even(t, spec.flat)];
    const [x, y, z] = side < 2 ? [a * sign, b, sign] : side < 4 ? [sign, b, -a * sign] : [a, sign, -b * sign];
    // Aims at the slope of a cone, so its point gets its own corners.
    const slim = slimAt(y);
    const way = new MATHS.Vector3(x * half.x * lerp(slim, 1, spec.ends), y * half.y, z * half.z * slim);
    const p = way.multiplyScalar(reach(way)).add(centre);
    p.y = settle(p.y);
    return p;
  };
  const depthAt = (p: V) => measure(p.x, p.y - centre.y, p.z);
  const normalAt = (p: V) => {
    const e = size * 0.03;
    const [x, y, z] = [p.x, p.y - centre.y, p.z];
    const n = new MATHS.Vector3(measure(x + e, y, z) - measure(x - e, y, z), measure(x, y + e, z) - measure(x, y - e, z), measure(x, y, z + e) - measure(x, y, z - e));
    return n.lengthSq() > 1e-12 ? n.normalize() : n.set(0, 1, 0);
  };

  const CELLS = 9;
  const cells: { side: number; s: number; t: number; area: number }[] = [];
  for (let side = 0; side < 6; side++) {
    const grid = Array.from({ length: (CELLS + 1) ** 2 }, (_, i) => onSide(side, ((i % (CELLS + 1)) / CELLS) * 2 - 1, (Math.floor(i / (CELLS + 1)) / CELLS) * 2 - 1));
    for (let r = 0; r < CELLS; r++) {
      for (let k = 0; k < CELLS; k++) {
        const c = r % 2 ? CELLS - 1 - k : k;
        const [a, b, d, e] = [grid[r * (CELLS + 1) + c]!, grid[r * (CELLS + 1) + c + 1]!, grid[(r + 1) * (CELLS + 1) + c]!, grid[(r + 1) * (CELLS + 1) + c + 1]!];
        cells.push({ side, s: c, t: r, area: e.clone().sub(a).cross(d.clone().sub(b)).length() / 2 });
      }
    }
  }
  const area = cells.reduce((sum, cell) => sum + (cell.side === 5 ? 0 : cell.area), 0);
  const spots = (count: number, rng: Rng, share: { under: number; end: number }): Spot[] => {
    const weights = cells.map((cell) => cell.area * (cell.side === 5 ? share.under : cell.side === 2 || cell.side === 3 ? lerp(1, share.end, spec.ends) : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    const found: Spot[] = [];
    let [cell, passed] = [0, weights[0]!];
    for (let i = 0; i < count; i++) {
      const wanted = ((i + rng.range(0.1, 0.9)) / count) * total;
      while (passed < wanted && cell < cells.length - 1) passed += weights[++cell]!;
      const { side, s, t } = cells[cell]!;
      const at = onSide(side, ((s + rng.range(0, 1)) / CELLS) * 2 - 1, ((t + rng.range(0, 1)) / CELLS) * 2 - 1);
      found.push({ at, normal: normalAt(at) });
    }
    return found;
  };
  return { half, centre, depthAt, normalAt, onSide, spots, area, square: Math.max(spec.plan, spec.ends), inset: (by) => createForm(spec, waves, by) };
}
