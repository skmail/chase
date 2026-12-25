/** What lies on the wood: bark with its own thickness, and moss. Both are the surface below, moved out along its normals. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin } from "../../../kit/shape.ts";
import { rimAt, type Body, type Plan } from "./form.ts";
import { addSheet, boxOf, clamp, coatOf, flowOf, lerp, normalsOf, smooth, type Field, type Grid } from "./sheet.ts";

/** Under this height nobody sees it. */
const HIDDEN = -0.015;
const isSeen = (grid: Grid, r: number, c: number) => {
  const next = (c + 1) % grid[0]!.length;
  return grid[r]![c]!.y > HIDDEN || grid[r]![next]!.y > HIDDEN || grid[r + 1]![c]!.y > HIDDEN || grid[r + 1]![next]!.y > HIDDEN;
};

export interface BarkLook { thick: number; loss: number; age: number; metres: number }

/** Bark, and smooth wood where the bark fell off. Returns the outside with the rim. */
export function addBark(bark: Skin, fibre: Skin, plan: Plan, { grid, angles, trunkRows, bunches }: Body, { thick, loss, age, metres }: BarkLook): Grid {
  const { field, R } = plan;
  const normals = normalsOf(grid, true);
  const around = Math.max(1, Math.round((Math.PI * 2 * R) / metres)) * metres;
  const limit = lerp(0.95, -0.75, loss);
  /** 1 on the bark, 0 where it is gone. */
  const stays = (p: MATHS.Vector3) => (loss < 0.01 ? 1 : 1 - smooth(limit, limit + 0.09, field(p.x * 2.6 + 3, p.y * 1.7, p.z * 2.6 + 8) + field(p.x * 11, p.y * 6, p.z * 11) * 0.16 + p.y * 0.12));
  const kept = grid.map((row) => row.map(stays));
  const thin = (r: number) => thick * (r <= trunkRows ? 1 : lerp(1, 0.35, (r - trunkRows) / (grid.length - trunkRows)));
  const coat = coatOf(grid, normals, (_, __, r, c) => lerp(-0.006, thin(r), kept[r]![c]!));
  const rims = ([[-0.004, 0.016, 0], [0.0016, 0.002, 0], [0.0005, 0, 0.5], [0.0003, 0.0002, 0.9]] as const).map(([out, down, share], i) => angles.map((angle, c) => {
    const k = kept[0]![c]!;
    return grid[0]![c]!.clone().addScaledVector(new MATHS.Vector3(Math.cos(angle), 0, Math.sin(angle)), (out + thick * share) * k - (0.018 - i * 0.004) * (1 - k)).setY(rimAt(plan, angle) - plan.ragged(angle) - down - thick * 0.12 * share);
  }));
  const outside = [...rims, ...coat];
  const flow = flowOf(outside, around, bunches && { each: bunches.each, from: bunches.from + rims.length });
  addSheet(bark, outside, {
    wrap: true, uv: flow, keep: (r, c) => isSeen(outside, r, c),
    tint: (p, r) => {
      const light = (r < 3 ? 0.8 : 1) * (1 + field(p.x * 3, p.y * 2, p.z * 3) * 0.12) * lerp(0.8, 1, smooth(-0.02, 0.12, p.y));
      return [light * lerp(1, 0.94, age), light, light * lerp(1, 1.03, age)];
    },
  });
  if (loss >= 0.01) {
    const under = flowOf(grid, Math.max(1, Math.round((Math.PI * 2 * R) / 0.5)) * 0.5, bunches);
    const columns = angles.length;
    addSheet(fibre, grid, {
      wrap: true, normals, uv: under,
      keep: (r, c) => isSeen(grid, r, c) && Math.min(kept[r]![c]!, kept[r]![(c + 1) % columns]!, kept[r + 1]![c]!, kept[r + 1]![(c + 1) % columns]!) < 0.95,
      tint: (p) => {
        const light = (1 + field(p.x * 5, p.y * 2, p.z * 5) * 0.1) * lerp(0.95, 0.76, age);
        return [light, light * lerp(0.97, 1.03, age), light * lerp(0.93, 1.2, age)];
      },
    });
  }
  return outside;
}

/** Moss grows where water stays: on flat places, at the foot, and more on one side. */
export function addMoss(moss: Skin, grid: Grid, { field, shape }: Plan, amount: number, flip: boolean, detail: number): void {
  if (amount < 0.02) return;
  const normals = normalsOf(grid, true, flip);
  const limit = lerp(1.35, -0.45, amount);
  const over = grid.map((row, r) => row.map((p, c) => {
    const n = normals[r]![c]!;
    return n.y * 0.42 + (n.x * 0.6 - n.z * 0.4) * 0.22 + field(p.x * 3.1, p.y * 3.1 + 40, p.z * 3.1) * 0.75 + field(p.x * 16, p.y * 16, p.z * 16) * 0.16 + (1 - clamp(p.y / shape.height)) * 0.34 - limit;
  }));
  const coat = coatOf(grid, normals, (p, _, r, c) => {
    const v = over[r]![c]!;
    if (v < 0) return -0.004 + Math.max(v, -0.05) * 0.06;
    return smooth(0, 0.3, v) * (0.008 + field(p.x * 22, p.y * 22, p.z * 22) * 0.0045) * clamp(shape.width / 0.45, 0.4, 1) + 0.007 * smooth(0, 0.05, v) - 0.004;
  });
  const columns = grid[0]!.length;
  addSheet(moss, coat, {
    wrap: true, flip, uv: boxOf(coat),
    keep: (r, c) => isSeen(grid, r, c) && Math.max(over[r]![c]!, over[r]![(c + 1) % columns]!, over[r + 1]![c]!, over[r + 1]![(c + 1) % columns]!) > (detail > 0.5 ? -0.01 : 0),
    tint: (p, r, c) => {
      const light = lerp(0.82, 1.06, smooth(0, 0.35, over[r]![c]!)) * (1 + (field as Field)(p.x * 4, p.y * 4, p.z * 4) * 0.12);
      return [light * 1.03, light, light * 0.92];
    },
  });
}
