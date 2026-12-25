/** The body of a cap: skin, edge, and gills or pores below it, in rings that share their edges. */
import { type Matrix4, Vector3 } from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Rng } from "../../../kit/rng.ts";
import { type Cap, clamp, mix, mixTint, shade, smooth } from "./form.ts";
import { addSheet, type Corner } from "./sheet.ts";

export interface CapLook {
  skin: Tint;
  edge: Tint;
  flesh: Tint;
  gill: Tint;
  /** How far the colour of the edge runs up the cap. */
  fade: number;
  zones: number;
  streaks: number;
  pleats: number;
  age: number;
}
export interface Below {
  pores: boolean;
  gills: number;
  gillDepth: number;
  /** Radius of the stem where it meets the cap. 0 for a bracket. */
  stem: number;
}
export interface CapPlan {
  /** Columns of the skin and of the gills, and rings of both. */
  columns: number;
  gills: number;
  rings: number;
  rows: number;
}

/** Shares the triangles that one mushroom may have. */
export function planOf(budget: number, cap: Cap, below: Below): CapPlan {
  const wanted = clamp(Math.min(Math.sqrt(budget) * 0.95, cap.radius * 8000), 12, 200);
  const rows = Math.round(clamp(wanted / 12, budget < 400 ? 3 : 4, 15));
  const rings = Math.round(clamp(wanted / 5, budget < 400 ? 4 : 5, 38));
  // Blades that stand nearer than half a millimetre are only noise.
  const most = Math.min((budget * 0.36) / (8 * rows), cap.radius * 3500);
  const gills = Math.floor(Math.min(below.gills, most) / 4) * 4;
  if (below.pores || gills < 13) return { columns: Math.round(wanted / 2) * 2, gills: 0, rings, rows };
  const step = [1, 2, 4].reduce((best, by) => (Math.abs((gills * 4) / by - wanted) < Math.abs((gills * 4) / best - wanted) ? by : best));
  return { columns: (gills * 4) / step, gills, rings, rows };
}

/** Where the flesh meets the stem, as a place on the skin. */
export function joinOf(cap: Cap, stem: number): number {
  const goal = stem > 0 ? stem * 0.97 : cap.radius * 0.02;
  let s = 0.02;
  while (s < 0.92 && cap.reachAt(s, cap.thick(s)) < goal) s += 0.01;
  return s;
}

/** Distance from the middle in the drawing of the lower side. It keeps the area, as `flat` does for the skin. */
function underSpread(cap: Cap, join: number): (s: number) => number {
  const steps = 48;
  const far = [cap.reachAt(join, cap.thick(join))];
  let area = far[0]! ** 2;
  for (let i = 1; i <= steps; i++) {
    const [a, b] = [mix(join, 1, (i - 1) / steps), mix(join, 1, i / steps)];
    const [ra, rb] = [Math.max(cap.reachAt(a, cap.thick(a)), 0), Math.max(cap.reachAt(b, cap.thick(b)), 0)];
    area += (ra + rb) * Math.hypot(rb - ra, cap.heightAt(b, cap.thick(b)) - cap.heightAt(a, cap.thick(a)));
    far.push(Math.sqrt(area));
  }
  return (s) => {
    const x = clamp((s - join) / (1 - join)) * steps;
    const i = Math.min(Math.floor(x), steps - 1);
    return s < join ? (far[0]! * s) / join : mix(far[i]!, far[i + 1]!, x - i);
  };
}

export function addCap(skins: { cap: Skin; gills: Skin }, cap: Cap, place: Matrix4, { look, below, plan: { columns, gills, rings, rows } }: { look: CapLook; below: Below; plan: CapPlan }, rng: Rng): void {
  const shift = [rng.range(0, 1), rng.range(0, 1)] as const;
  const toneRng = rng.fork("tones");
  const turns = [3, 5, 8, 13, 21, 34].map((count) => ({ count, turn: toneRng.range(0, 6.28), size: toneRng.range(0.5, 1) }));
  const cloud = (angle: number, from: number, to: number) => turns.slice(from, to).reduce((sum, { count, turn, size }) => sum + Math.sin(angle * count + turn) * size, 0) / (to - from);
  const zoneTurn = toneRng.range(0, 6.28);
  const flat = (s: number, angle: number): [number, number] => {
    const far = cap.flat(Math.max(s, 0));
    return [shift[0] + Math.cos(angle) * far, shift[1] + Math.sin(angle) * far];
  };
  // Soft grooves over every fourth gill, or a fixed number without gills.
  const grooves = Math.max(Math.round(gills > 0 ? gills / 4 : Math.min(columns / 6, 26)), 3);
  const groove = (s: number, angle: number) => look.pleats * cap.radius * 0.035 * smooth(0.35, 1, s) * (0.5 - 0.5 * Math.cos(angle * grooves));

  const skinTint = (s: number, sigma: number, angle: number): Tint => {
    const wide = mix(0.12, 0.85, look.fade);
    const rim = look.fade * smooth(1 - wide, 1.02, sigma + cloud(angle, 1, 4) * 0.05);
    let tone = mixTint(look.skin, look.edge, clamp(rim));
    tone = shade(tone, 1 - 0.16 * (1 - smooth(0, 0.5, s)) + 0.05 * cloud(angle, 0, 2) * s);
    if (look.zones > 0) {
      const wave = Math.sin(sigma ** 1.25 * 27 + zoneTurn + cloud(angle, 0, 3) * 0.7);
      tone = mixTint(tone, wave > 0 ? look.edge : shade(look.skin, 0.5), look.zones * Math.abs(wave) ** 0.8 * 0.6 * smooth(0.08, 0.3, sigma));
    }
    const line = look.streaks * smooth(0.15, 0.8, sigma) * (0.5 + 0.5 * cloud(angle, 2, 6));
    tone = shade(tone, 1 - line * 0.42);
    const old = look.age * smooth(0.55, 1, sigma + cloud(angle, 1, 4) * 0.12);
    tone = mixTint(tone, shade(mixTint(tone, look.edge, 0.3), 0.5), old * 0.7);
    return mixTint(tone, mixTint(look.flesh, look.skin, 0.4), smooth(0.93, 1, sigma) * smooth(0.12, 0.4, cap.wound(angle)) * 0.8);
  };

  const top: Corner[][] = [];
  const angles = Array.from({ length: columns }, (_, k) => (k / columns) * Math.PI * 2);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    // Rings lie closer at the edge, where the skin bends most.
    const sigma = mix(t, 1 - (1 - t) ** 1.7, 0.6);
    top.push(angles.map((angle) => {
      const s = cap.along(sigma, angle);
      return { at: cap.at(s, angle, groove(s, angle)).applyMatrix4(place), uv: flat(s, angle), tint: skinTint(s, sigma, angle) };
    }));
  }
  const bend = Math.round(clamp(columns / 22, 2, 7));
  for (let i = 1; i <= bend; i++) {
    const turn = (i / bend) * Math.PI;
    top.push(angles.map((angle) => {
      const s = cap.along(1, angle);
      const half = cap.thick(s) / 2;
      const depth = half * (1 - Math.cos(turn)) + groove(s, angle);
      const pale = mixTint(skinTint(s, 1, angle), look.flesh, smooth(0.45, 1, i / bend) * mix(0.85, 0.55, look.age));
      return { at: cap.at(s, angle, depth, half * Math.sin(turn)).applyMatrix4(place), uv: flat(s + (half * turn) / cap.length, angle), tint: pale };
    }));
  }
  addSheet(skins.cap, top);

  // Below: from the ring where the skin ends to the stem.
  const join = joinOf(cap, below.stem);
  const each = gills > 0 ? gills * 4 : columns;
  const wander = Array.from({ length: Math.max(gills, 1) }, () => rng.range(-0.13, 0.13));
  const deepest = below.gillDepth * cap.radius * 0.36;
  const depthAt = (s: number, u: number, full: number) => {
    const own = full * smooth(0, 0.32, u) * (1 - 0.55 * smooth(0.72, 1, u));
    const side = cap.sideways(s);
    // In a closed cap the blades stop before the stem.
    const free = (cap.reachAt(s, cap.thick(s)) - below.stem * 1.04) / Math.max(side, 0.05);
    return side > 0.05 ? Math.min(own, Math.max(free * 0.9, 0)) : own;
  };
  const under: Corner[][] = [];
  const spread = underSpread(cap, join);
  const inner = below.stem > 0 ? join * 0.75 : join;
  for (let i = 0; i <= rows; i++) {
    const u = (i / rows) ** 1.25;
    under.push(Array.from({ length: each }, (_, k) => {
      const blade = k >> 2;
      const corner = k % 4;
      const loose = smooth(0, 0.12, u);
      const even = (k / each) * Math.PI * 2;
      const angle = gills > 0 ? mix(even, ((blade + wander[blade]! * u + [0.24, 0.33, 0.5, 0.59][corner]!) / gills) * Math.PI * 2, loose) : even;
      const start = cap.along(1, angle);
      const s = mix(start, Math.min(inner, start), u);
      const thick = cap.thick(s) + groove(s, angle) * (1 - u);
      if (gills === 0) {
        const cushion = depthAt(s, u, deepest * 0.36);
        const tint = mixTint(look.flesh, shade(look.gill, 1 - 0.12 * look.age), smooth(0, 0.14, u));
        return { at: cap.at(s, angle, thick + cushion).applyMatrix4(place), uv: [shift[0] + Math.cos(angle) * spread(s), shift[1] + Math.sin(angle) * spread(s)], tint };
      }
      const kind = blade % 4;
      // Every fourth gill reaches the stem. The others start at the edge and end on the way.
      const [from, to] = kind === 0 ? [2, 3] : kind === 2 ? [0.5, 0.74] : [0.26, 0.46];
      const depth = depthAt(s, u, deepest * (kind === 0 ? 1 : kind === 2 ? 0.86 : 0.66)) * (1 - smooth(from, to, u));
      const tip = corner === 1 || corner === 2;
      const open = clamp(depth / (deepest * 0.5 + 1e-9));
      const base = mixTint(look.flesh, look.gill, smooth(0, 0.1, u));
      const tint = shade(base, tip ? 1 : 1 - 0.32 * open - 0.1 * smooth(0.1, 0.4, u));
      return { at: cap.at(s, angle, thick + (tip ? depth : 0)).applyMatrix4(place), uv: [0, 0], tint };
    }));
  }
  if (below.stem === 0) {
    // Without a stem the lower side closes in its middle.
    const ring = under.at(-1)!;
    const middle = ring.reduce((sum, { at }) => sum.add(at), new Vector3()).divideScalar(each);
    under.push(ring.map(({ tint }) => ({ at: middle.clone(), uv: shift, tint })));
  }
  if (gills > 0) {
    // Every blade gets the width in the drawing that it has halfway on its way.
    let along = shift[0];
    const widths = Array.from({ length: each }, (_, k) => {
      const at = along;
      let [sum, all] = [0, 0];
      for (let i = 1; i < rows; i++) {
        const far = under[i]![k]!.at.distanceTo(under[i]![(k + 1) % each]!.at);
        sum += far * far;
        all += far;
      }
      along += (0.75 * sum) / (all || 1);
      return at;
    });
    let down = shift[1];
    under.forEach((ring, i) => {
      if (i > 0) down += ring.reduce((sum, { at }, k) => sum + at.distanceTo(under[i - 1]![k]!.at), 0) / each;
      ring.forEach((corner, k) => (corner.uv = [widths[k]!, down]));
    });
  }
  addSheet(skins.gills, under);
}
