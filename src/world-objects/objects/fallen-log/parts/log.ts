/** One log, built upright from its thick end at y = 0 to its thin end. When it lies, its upper side is the local -x side. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Skin } from "../../../kit/shape.ts";
import { addSheet, clamp, coatOf, createField, flowOf, lerp, normalsOf, smooth, type Field, type Grid } from "../../tree-stump/generator.ts";

export interface Shape {
  length: number; radius: number; taper: number; bend: number; lumps: number; flat: number; hollow: number;
  barkThick: number; loss: number; cracks: number; moss: number; fungi: number; age: number;
  branches: number; branchLength: number;
}
export type Skins = Record<"bark" | "cut" | "fibre" | "moss" | "fungus" | "iron", Skin>;
export interface Look { detail: number; columns: number; barkTile: number; ringTile: number; bands: boolean; studs: boolean;
  /** Metres between two rows of points along the log. */
  step: number }

const TURN = Math.PI * 2;
/** Radius at the height of the flat side, as a share of the radius. */
const levelOf = (flat: number) => lerp(1.2, 0.35, flat);

export interface Log { shape: Shape; field: Field; at(t: number, angle: number, wide?: number): MATHS.Vector3; centre(t: number): MATHS.Vector3 }

export function logOf(s: Shape, rng: Rng): Log {
  const field = createField(rng.int(1, 1e6));
  const [side, turn] = [rng.chance(0.5) ? 1 : -1, rng.range(0, TURN)];
  const knots = Array.from({ length: 4 }, () => ({ t: rng.range(0.1, 0.9), angle: rng.range(0, TURN), size: rng.range(0.08, 0.17) }));
  const centre = (t: number) => new MATHS.Vector3(Math.sin(t * 5 + turn) * s.bend * s.length * 0.008, t * s.length, side * (Math.sin(t * Math.PI) * 0.09 + Math.sin(t * TURN + turn) * 0.018) * s.bend * s.length);
  const at = (t: number, angle: number, wide = 1) => {
    const [x, z, y] = [Math.cos(angle), Math.sin(angle), t * s.length];
    let r = s.radius * lerp(1 + s.taper * 0.3, 1 - s.taper * 0.3, t) * (1 + s.taper * 0.22 * Math.exp(-t * 9));
    r *= 1 + s.lumps * (field(x * 1.2, y * 1.5, z * 1.2) * 0.12 + field(x * 2.8, y * 4, z * 2.8) * 0.035);
    for (const knot of knots) {
      const away = Math.hypot((t - knot.t) * s.length, (((((angle - knot.angle) % TURN) + TURN * 1.5) % TURN) - Math.PI) * s.radius) / (s.radius * 0.5);
      r *= 1 + knot.size * s.lumps * Math.exp(-away * away);
    }
    const p = centre(t);
    const across = Math.max(x * r * wide, -s.radius * levelOf(s.flat) * (s.flat > 0 ? wide : 9));
    return p.add(new MATHS.Vector3(across, 0, z * r * wide));
  };
  return { shape: s, field, at, centre };
}

function addBody({ shape: s, field, at }: Log, skins: Skins, look: Look): void {
  const { columns, detail, barkTile } = look;
  const rows = Math.round(clamp(s.length / look.step, 14, 70) * lerp(0.25, 1, detail ** 1.4));
  // The bark stops a little before both cuts, and its edges turn in to the wood.
  const ends = 0.006 / s.length;
  const steps = Array.from({ length: rows + 1 }, (_, r) => lerp(1 - ends, ends, r / rows));
  const grid: Grid = steps.map((t) => Array.from({ length: columns }, (_, c) => at(t, (c / columns) * TURN)));
  const normals = normalsOf(grid, true);
  const limit = lerp(0.95, -0.6, s.loss);
  const flatAt = -s.radius * levelOf(s.flat) + 0.002;
  const kept = grid.map((row) => row.map((p) => {
    if (s.flat > 0 && p.x < flatAt + 0.016) return smooth(0, 0.016, p.x - flatAt);
    return s.loss < 0.01 ? 1 : 1 - smooth(limit, limit + 0.08, field(p.x * 2.6, p.y * 1.2 + 3, p.z * 2.6) + field(p.x * 12, p.y * 6, p.z * 12) * 0.16);
  }));
  const coat = coatOf(grid, normals, (_, __, r, c) => lerp(-0.006, s.barkThick, kept[r]![c]!));
  const edge = (r: number, low: number) => [0, 0.5, 0.88].map((share, i) => grid[r]!.map((p, c) => {
    const k = kept[r]![c]!;
    return p.clone().addScaledVector(normals[r]![c]!, (share * s.barkThick - (i ? 0 : 0.004)) * k - (0.016 - i * 0.003) * (1 - k)).setY(p.y + low * (i ? 0.003 - share * 0.002 : -0.014));
  }));
  const outside = [...edge(0, 1), ...coat, ...edge(rows, -1).toReversed()];
  const around = (tile: number) => Math.max(1, Math.round((TURN * s.radius) / tile)) * tile;
  const old = [lerp(1, 0.9, s.age), lerp(1, 0.96, s.age), 1] as const;
  addSheet(skins.bark, outside, { wrap: true, uv: flowOf(outside, around(barkTile)), tint: (p) => {
    const light = 1 + field(p.x * 3, p.y * 1.5, p.z * 3) * 0.12;
    return [light * old[0], light * old[1], light];
  } });
  if (s.loss >= 0.01 || s.flat > 0) {
    addSheet(skins.fibre, grid, {
      wrap: true, normals, uv: flowOf(grid, around(0.5)),
      keep: (r, c) => Math.min(kept[r]![c]!, kept[r]![(c + 1) % columns]!, kept[r + 1]![c]!, kept[r + 1]![(c + 1) % columns]!) < 0.95,
      tint: (p) => grey(s.age, 0.97 + field(p.x * 5, p.y * 2, p.z * 5) * 0.09),
    });
  }
  if (s.moss < 0.02) return;
  const least = lerp(1.35, -0.35, s.moss);
  // Moss grows on the bark, and on the wood where the bark is gone.
  const base = coatOf(grid, normals, (_, __, r, c) => s.barkThick * kept[r]![c]!);
  const over = base.map((row, r) => row.map((p, c) => -normals[r]![c]!.x * 0.6 + normals[r]![c]!.z * 0.12 + field(p.x * 3, p.y * 2.4 + 30, p.z * 3) * 0.7 + field(p.x * 16, p.y * 16, p.z * 16) * 0.15 - least));
  const green = coatOf(base, normals, (p, _, r, c) => {
    const v = over[r]![c]!;
    return v < 0 ? -0.004 + Math.max(v, -0.05) * 0.06 : smooth(0, 0.3, v) * (0.008 + field(p.x * 22, p.y * 22, p.z * 22) * 0.004) + 0.007 * smooth(0, 0.05, v) - 0.004;
  });
  addSheet(skins.moss, green, {
    wrap: true, uv: flowOf(green, around(0.34)),
    keep: (r, c) => Math.max(over[r]![c]!, over[r]![(c + 1) % columns]!, over[r + 1]![c]!, over[r + 1]![(c + 1) % columns]!) > 0,
    tint: (p, r, c) => { const light = lerp(0.84, 1.05, smooth(0, 0.35, over[r]![c]!)) * (1 + field(p.x * 4, p.y * 4, p.z * 4) * 0.12); return [light * 1.03, light, light * 0.92]; },
  });
}

const grey = (age: number, light: number): [number, number, number] => [light * lerp(1, 0.7, age), light * lerp(1, 0.77, age), light * lerp(1, 0.92, age)];

/** A cut end with rings, cracks from the middle outwards, and the hole of a hollow log. */
/** The flat side must not cut into the hole. */
const holeOf = (s: Shape) => (s.hollow > 0.05 ? Math.min(lerp(0.3, 0.8, s.hollow), s.flat > 0 ? levelOf(s.flat) * 0.75 : 1) : 0);
/** A saw never cuts quite straight, and the edge of a hole is rotten. */
const sawnOf = ({ shape: s, field }: Log, t: number, p: MATHS.Vector3) =>
  clamp(0.5 + (p.x / s.radius) * 0.5) * s.radius * Math.abs(field(t * 7 + 0.5, 1.5, 2.5)) * 0.06 + (s.hollow > 0.05 ? clamp(field(p.x * 9, t * 5, p.z * 9)) * Math.min(0.03, s.length * 0.03) : 0);

function addEnd(log: Log, skins: Skins, { detail, columns, ringTile }: Look, isTop: boolean, rng: Rng): void {
  const { shape: s, field, at } = log;
  const cracks: { angle: number; crack: number; from: number }[] = Array.from({ length: columns }, (_, i) => ({ angle: (i / columns) * TURN, crack: 0, from: 1 }));
  const many = s.cracks > 0.03 && detail > 0.35 ? 2 + Math.round(s.cracks * 5) : 0;
  const start = rng.range(0, TURN);
  for (let i = 0; i < many; i++) {
    const angle = (start + ((i + rng.range(-0.3, 0.3)) / many) * TURN) % TURN;
    const strong = (i === 0 ? 1.4 : rng.range(0.35, 0.9)) * (0.35 + s.cracks * 0.65);
    const wide = 0.014 + 0.024 * strong;
    for (let k = cracks.length - 1; k >= 0; k--) if (Math.abs(((((cracks[k]!.angle - angle) % TURN) + TURN * 1.5) % TURN) - Math.PI) < wide * 1.35) cracks.splice(k, 1);
    for (const side of [-1, 0, 1]) cracks.push({ angle: (angle + side * wide + TURN) % TURN, crack: side ? 0 : strong, from: rng.range(0.1, 0.4) });
  }
  cracks.sort((a, b) => a.angle - b.angle);
  const [t, out] = [isTop ? 1 : 0, isTop ? 1 : -1];
  const middle = at(t, 0, 0).add(new MATHS.Vector3(rng.range(-0.14, 0.14), 0, rng.range(-0.14, 0.14)).multiplyScalar(s.radius));
  const hole = holeOf(s);
  const count = Math.max(3, Math.round(lerp(3, 16, detail ** 1.4)));
  const first = 1 - 0.008 / s.radius;
  const rows: { reach: number; down: number }[] = [{ reach: first, down: 0.026 }, { reach: 1.002, down: 0.007 }, { reach: 1 - 0.002 / s.radius, down: 0.002 }, ...Array.from({ length: count + 1 }, (_, i) => ({ reach: lerp(first, hole || 0.02, i / count), down: 0 }))];
  const deep = (reach: number, { crack, from }: { crack: number; from: number }) => crack * smooth(from, 0.75, reach) * Math.min(s.radius * 0.2, 0.05);
  const grid: Grid = rows.map(({ reach, down }) => cracks.map((column) => {
    const { angle } = column;
    const rim = at(t, angle);
    const p = hole ? at(t, angle, reach) : middle.clone().lerp(rim, reach);
    const depth = down + deep(reach, column) + sawnOf(log, t, p);
    return p.setY(rim.y - out * depth);
  }));
  const tint = (_: MATHS.Vector3, r: number, c: number) => grey(s.age, cracks[c]!.crack ? lerp(1, 0.4, smooth(cracks[c]!.from, 0.7, rows[r]!.reach)) : r < 2 ? 0.88 : 1);
  addSheet(skins.cut, grid, { wrap: true, flip: isTop, tint, uv: (r, c) => {
    const column = cracks[c % cracks.length]!;
    // The walls of a crack take their own part of the drawing.
    const angle = column.angle + deep(rows[r]!.reach, column) / Math.max(rows[r]!.reach * s.radius, 0.02);
    const reach = rows[r]!.reach * s.radius + rows[r]!.down * (r === 0 ? -1 : 0);
    return [ringTile / 2 + Math.cos(angle + start) * reach, ringTile / 2 + Math.sin(angle + start) * reach];
  } });
  if (!hole || !isTop) return;
  // The inside runs from one end to the other, so one looks through.
  const steps = Math.max(6, Math.round(lerp(6, 34, detail)));
  const inside: Grid = Array.from({ length: steps + 1 }, (_, r) => {
    const u = lerp(1 - 0.0015 / s.length, 0.0015 / s.length, r / steps);
    return Array.from({ length: columns }, (__, c) => {
      const angle = (c / columns) * TURN;
      return at(u, angle, hole * (1 + 0.012 + Math.min(field(Math.cos(angle) * 2, u * s.length * 3, Math.sin(angle) * 2), 0.5) * 0.12 * Math.sin(u * Math.PI)));
    });
  });
  // The cut goes a little deeper than the inside begins.
  for (const row of inside) for (const p of row) p.y = clamp(p.y, sawnOf(log, 0, p) + 0.001, s.length - sawnOf(log, 1, p) - 0.001);
  addSheet(skins.fibre, inside, { wrap: true, flip: true, uv: flowOf(inside, Math.max(1, Math.round((TURN * s.radius * hole) / 0.5)) * 0.5), tint: (_, r) => grey(s.age, lerp(0.85, 0.4, smooth(0, 0.22, Math.min(r / steps, 1 - r / steps)))) });
}

/** Broken branches: thick at the trunk, crooked, and torn at the tip. They grow only where they do not lift the log. */
function addBranches({ shape: s, field, at, centre }: Log, skins: Skins, { detail }: Look, rng: Rng): void {
  const many = Math.round(s.branches);
  for (let i = 0; i < many; i++) {
    const t = lerp(0.24, 0.93, (i + rng.range(0.2, 0.8)) / many);
    const angle = Math.PI + (i % 2 ? 1 : -1) * rng.range(0.25, 1.35);
    const [from, foot] = [centre(t), at(t, angle)];
    const away = foot.clone().sub(from).normalize();
    const thick = s.radius * rng.range(0.16, 0.3) * lerp(1.1, 0.75, t);
    const long = (0.05 + s.branchLength * rng.range(0.25, 1)) * (1 - t * 0.3);
    const grow = (start: MATHS.Vector3, along: MATHS.Vector3, radius: number, reach: number, rank: number) => {
      const steps = detail > 0.5 ? 14 : 5;
      const path = [start.clone()];
      const heading = along.clone();
      for (let k = 1; k <= steps; k++) {
        heading.add(new MATHS.Vector3(field(k * 0.4, i, rank) - 0.05, 0.1 + field(i, k * 0.4, rank) * 0.7, field(i, rank, k * 0.4)).multiplyScalar(2.4 / steps)).normalize();
        path.push(path[k - 1]!.clone().addScaledVector(heading, reach / steps));
      }
      const width = (u: number) => radius * (1 + (rank ? 0.3 : 0.9) * Math.exp((-u * reach) / (radius * 1.3))) * lerp(1, 0.5, u);
      skins.bark.tube(path, width, { sides: detail > 0.5 ? (rank ? 12 : 22) : 6, ends: [false, true], shift: [i * 0.37, i * 0.21] });
      const tip = [-0.4, 0, 1.2, 2.2].map((d) => path.at(-1)!.clone().addScaledVector(heading, d * radius * 0.5));
      skins.fibre.tube(tip, (u) => radius * 0.44 * (1 - u ** 1.5 * 0.96), { sides: detail > 0.5 ? 12 : 5, crease: 30, shape: (u, a) => 1 + 0.35 * u * Math.sin(a * 3 + i), tint: () => grey(s.age, 0.98) });
      if (rank < 1 && reach > 0.35 && detail > 0.35) for (const u of [0.4, 0.68]) {
        const k = Math.round(u * steps);
        const side = new MATHS.Vector3(rng.range(-1, 0.1), 0.6, rng.range(-1, 1)).normalize().addScaledVector(heading, 0.6).normalize();
        grow(path[k]!, side, width(u) * 0.55, reach * rng.range(0.25, 0.5), rank + 1);
      }
    };
    const lean = away.clone().add(new MATHS.Vector3(0, rng.range(0.4, 0.9), 0)).normalize();
    grow(from.lerp(foot, 0.6), lean, thick, long + s.radius * 0.4, 0);
  }
}

function addExtras({ shape: s, at }: Log, skins: Skins, { detail, bands, studs }: Look, rng: Rng): void {
  const many = Math.round(s.fungi * 7);
  const up = new MATHS.Vector3(-1, 0, 0);
  for (let i = 0; i < many; i++) {
    const angle = Math.PI + (rng.chance(0.7) ? 1 : -1) * rng.range(0.95, 1.5);
    const t = lerp(0.12, 0.88, (i + rng.range(0.2, 0.8)) / many);
    const [size, foot] = [Math.min(s.radius * rng.range(0.22, 0.4), 0.09), at(t, angle)];
    const away = foot.clone().sub(at(t, angle, 0.5)).normalize();
    const bands = [[0.02, -0.16], [0.6, -0.15], [0.92, -0.07], [1, 0.04], [0.95, 0.11], [0.8, 0.165], [0.6, 0.23], [0.4, 0.3], [0.02, 0.35]] as const;
    skins.fungus.lathe(foot.addScaledVector(away, s.barkThick * 0.8), up.clone().addScaledVector(away, 0.12).normalize(), bands.map(([r, h]) => [r * size, h * size] as const), {
      sides: detail > 0.5 ? 30 : 9, up: away, crease: 60, shape: (_, a) => 0.94 + 0.06 * Math.cos(a * 3 + i),
      tint: (_, u) => (u < 0.4 ? [1.14, 1.11, 1.05] : [lerp(0.98, 0.64, (u - 0.4) / 0.6), lerp(0.9, 0.52, (u - 0.4) / 0.6), lerp(0.78, 0.44, (u - 0.4) / 0.6)]),
    });
  }
  if (!bands && !studs) return;
  const sides = Math.round(lerp(20, 72, detail));
  const half = Math.min(0.022, s.length * 0.03);
  const tone = bands ? [1, 1, 1] as const : [1.25, 1.05, 0.72] as const;
  const section = [[-0.012, 1], [0.004, 1], [0.0068, 0.75], [0.0075, 0], [0.0068, -0.75], [0.004, -1], [-0.012, -1]] as const;
  for (const t of [0.16, 0.84]) {
    const on = (angle: number, out: number, along: number) => {
      const p = at(t, angle);
      const away = p.clone().sub(at(t, angle, 0.5)).setY(0).normalize();
      return p.addScaledVector(away, s.barkThick + out).setY(p.y + along * half);
    };
    addSheet(skins.iron, section.map(([out, along]) => Array.from({ length: sides }, (_, c) => on((c / sides) * TURN, out, along))), { wrap: true, uv: (r, c) => [(c / sides) * TURN * s.radius, r * half * 0.4], tint: () => tone });
    for (let i = 0; i < (studs ? 12 : 4); i++) {
      const angle = ((i + 0.5) / (studs ? 12 : 4)) * TURN;
      const base = on(angle, 0.004, 0);
      const size = half * 0.4;
      skins.iron.lathe(base, base.clone().sub(at(t, angle, 0.5)).setY(0).normalize(), [[size, 0], [size * 0.95, size * 0.5], [size * 0.6, size * 0.9], [0.0004, size * 1.05]], { sides: detail > 0.5 ? 12 : 5, crease: 60, tint: () => tone });
    }
  }
}

export function addLog(log: Log, look: Look, rng: Rng): Skins {
  const skins: Skins = { bark: new Skin(), cut: new Skin(), fibre: new Skin(), moss: new Skin(), fungus: new Skin(), iron: new Skin() };
  addBody(log, skins, look);
  addEnd(log, skins, look, true, rng.fork("thin end"));
  addEnd(log, skins, look, false, rng.fork("thick end"));
  addBranches(log, skins, look, rng.fork("branches"));
  addExtras(log, skins, look, rng.fork("extras"));
  return skins;
}
