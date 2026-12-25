import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, pointAt, type V } from "./growth.ts";

/** How finely a blade is made. */
export interface Fineness {
  /** Strips from edge to edge: 1, 2 or 4. */
  columns: number;
  rows: number;
  /** Lobes on each side that fit in the rows. */
  fingers: number;
  /** With an own sheet for the paler underside. */
  under: boolean;
}
export interface BladeShape {
  path: readonly V[];
  /** Level direction, for the side of the leaf. */
  out: V;
  roll: number;
  /** Widest half width in metres. */
  half: number;
  tint: Tint;
  phase: number;
}
type Outline = Pick<Genes, "widest" | "tip" | "foot" | "heart" | "lobes" | "holes" | "teeth" | "fold" | "thick" | "stripes" | "thirst">;
const UP = new MATHS.Vector3(0, 1, 0);

/** Half width along the leaf, from 0 to 1, without lobes and teeth. */
function outline(t: number, { widest, tip, foot }: Outline): number {
  const peak = clamp(widest, 0.12, 0.88);
  if (t <= peak) return foot + (1 - foot) * Math.sin((t / peak) * Math.PI * 0.5) ** 0.75;
  const s = (t - peak) / (1 - peak);
  return Math.max(lerp(Math.sqrt(Math.max(1 - s * s, 0)), (1 - s) ** 1.15 * (1 + 0.55 * s), tip), 0);
}

interface Row {
  t: number;
  /** Part of the outline that is left between two lobes. */
  cut: number;
  hole: boolean;
}

function rowsOf(o: Outline, { rows, fingers }: Fineness): Row[] {
  if (fingers === 0) {
    return Array.from({ length: rows + 1 }, (_, i) => ({ t: (i / rows) ** 0.9, cut: i > 0 && i < rows && i % 2 === 0 ? 1 - o.teeth * 0.24 : 1, hole: false }));
  }
  const list: Row[] = [{ t: 0, cut: 1, hole: false }];
  // Pointed leaves have pointed lobes.
  const point = clamp((o.tip - 0.55) * 5, 0, 1);
  const place = (k: number) => 0.03 + 0.9 * (k / fingers) ** 0.92;
  for (let k = 0; k < fingers; k++) {
    const [a, b] = [place(k), place(k + 1)];
    if (k > 0) list.push({ t: a, cut: 1 - o.lobes * (0.95 - 0.25 * (k / fingers)), hole: false });
    list.push({ t: lerp(a, b, lerp(0.09, 0.24, point)), cut: 1 - o.lobes * lerp(0.1, 0.5, point), hole: k > 0 && o.holes > (k % 3) * 0.3 });
    list.push({ t: lerp(a, b, lerp(0.82, 0.58, point)), cut: 1 + o.teeth * 0.12 + point * 0.08, hole: false });
  }
  list.push({ t: 1, cut: 1, hole: false });
  return list;
}

const ACROSS: Record<number, number[]> = { 1: [-1, 1], 2: [-1, 0, 1], 4: [-1, -0.45, 0, 0.45, 1] };

/** One leaf: an outline with lobes, teeth and holes, laid along a bent midrib, with a cup and a thickness. */
export function addBlade(skin: Skin, o: Outline, { path, out, roll, half, tint, phase }: BladeShape, fineness: Fineness): void {
  const rows = rowsOf(o, fineness);
  const across = ACROSS[fineness.columns]!;
  const point = clamp((o.tip - 0.55) * 5, 0, 1);
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  const length = lengths.at(-1)!;
  const level = out.clone().cross(UP).normalize();
  const fold = clamp(o.fold + o.thirst * 0.35, 0, 1);
  const top: V[][] = [];
  const bottom: V[][] = [];
  const uvs: [number, number][][] = [];
  const tints: Tint[][] = [];
  for (const { t, cut } of rows) {
    const along = pointAt(path, Math.min(t + 0.07, 1)).sub(pointAt(path, Math.max(t - 0.07, 0))).normalize();
    const face = level.clone().cross(along).normalize();
    const turn = roll + Math.sin(phase + t * 3) * 0.16 * (1 + o.thirst * 2) * t;
    const side = level.clone().multiplyScalar(Math.cos(turn)).addScaledVector(face, Math.sin(turn));
    const normal = side.clone().cross(along).normalize();
    const full = half * outline(t, o);
    const here = pointAt(path, t);
    const [upper, lower, uv, colors]: [V[], V[], [number, number][], Tint[]] = [[], [], [], []];
    for (const u of across) {
      const reach = Math.abs(u);
      const x = full * u * lerp(1, cut, reach ** 0.5);
      // Lobes sweep towards the tip, and the lowest ones reach back behind the foot.
      const sweep = Math.abs(x) * (o.lobes * (0.25 + 0.75 * reach) * lerp(0.42, 0.9, point) + 0.12 - o.heart * 1.1 * Math.max(1 - t * 2.2, 0)) * (1 - t);
      const ripple = Math.sin(phase * 3 + t * 11 + u * 1.6) * 0.09 * full * reach * (1 - o.thick);
      const cup = Math.abs(x) * reach ** 0.5 * fold * 0.75 + ripple * (t > 0.02 && t < 0.98 ? 1 : 0);
      const body = full * o.thick * 0.42 * (1 - reach ** 2);
      const p = here.clone().addScaledVector(side, x).addScaledVector(along, sweep).addScaledVector(normal, cup);
      upper.push(p.clone().addScaledVector(normal, body * 0.55));
      lower.push(p.addScaledVector(normal, -body));
      uv.push([x, t * length + sweep]);
      const edge = o.stripes * Math.max(reach - 0.4, 0) * 1.1;
      colors.push([tint[0] * (1 + edge * 1.5), tint[1] * (1 + edge), tint[2] * (1 + edge * 0.2)]);
    }
    top.push(upper);
    bottom.push(lower);
    uvs.push(uv);
    tints.push(colors);
  }
  const holes = rows.map(({ hole }) => hole && fineness.columns === 4);
  addSheet(skin, top, uvs, tints, holes, false);
  if (fineness.under) addSheet(skin, bottom, uvs, tints.map((row) => row.map(([r, g, b]): Tint => [r * 1.32, g * 1.24, b * 1.45])), holes, true);
}

const at = <T>(table: readonly (readonly T[])[], [r, c]: [number, number]) => table[r]![c]!;

/** Two triangles for each field of a grid, with soft normals. */
export function addSheet(skin: Skin, grid: readonly (readonly V[])[], uvs: readonly (readonly [number, number][])[], tints: readonly (readonly Tint[])[], holes: readonly boolean[], turned: boolean): void {
  const normals = grid.map((row) => row.map(() => new MATHS.Vector3()));
  const faces: [number, number][][] = [];
  for (let r = 0; r < grid.length - 1; r++) {
    for (let c = 0; c < grid[r]!.length - 1; c++) {
      // The field beside the midrib stays open.
      if (holes[r] && (c === 0 || c === 3)) {
        const [a, b, d, e] = [grid[r]![c]!, grid[r]![c + 1]!, grid[r + 1]![c]!, grid[r + 1]![c + 1]!];
        const inner = c === 0 ? [b, e, d] : [a, d, e];
        if (inner.every((p, i) => p.distanceToSquared(inner[(i + 1) % 3]!) > 1e-10)) {
          faces.push(c === 0 ? [[r, c], [r + 1, c + 1], [r + 1, c]] : [[r, c + 1], [r + 1, c + 1], [r + 1, c]]);
          continue;
        }
      }
      faces.push([[r, c], [r, c + 1], [r + 1, c + 1]], [[r, c], [r + 1, c + 1], [r + 1, c]]);
    }
  }
  for (const face of faces) {
    const [a, b, c] = [at(grid, face[0]!), at(grid, face[1]!), at(grid, face[2]!)];
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    for (const corner of face) at(normals, corner).add(normal);
  }
  for (const row of normals) {
    for (const n of row) {
      if (n.lengthSq() < 1e-24) n.set(0, 1, 0);
      n.normalize();
      if (turned) n.negate();
    }
  }
  for (const face of faces) {
    const [a, b, c] = turned ? [face[0]!, face[2]!, face[1]!] : [face[0]!, face[1]!, face[2]!];
    skin.triangle([at(grid, a), at(grid, b), at(grid, c)], [at(uvs, a), at(uvs, b), at(uvs, c)], {
      normals: [at(normals, a), at(normals, b), at(normals, c)],
      tints: [at(tints, a), at(tints, b), at(tints, c)],
    });
  }
}
