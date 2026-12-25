/** Bracket fungus, young shoots, and the iron band of the themes. */
import * as MATHS from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Skin } from "../../../kit/shape.ts";
import anyTree from "../../any-tree/generator.ts";
import { type Plan, rimAt } from "./form.ts";
import { addSheet, clamp, lerp, type Grid } from "./sheet.ts";

const TURN = Math.PI * 2;
const outOf = (angle: number) => new MATHS.Vector3(Math.cos(angle), 0, Math.sin(angle));

/** Shelves that grow out of the bark in groups, one above the other. */
export function addFungi(skin: Skin, plan: Plan, amount: number, thick: number, detail: number, rng: Rng): void {
  const groups = Math.ceil(amount * 4);
  for (let g = 0; g < groups; g++) {
    const at = plan.front + rng.range(-1.5, 1.5) + g * 1.3;
    const many = 1 + Math.round(amount * rng.range(1, 4));
    const wide = Math.min(plan.R * rng.range(0.16, 0.26) * (0.6 + amount * 0.6), 0.1);
    for (let i = 0; i < many; i++) {
      const angle = at + rng.range(-0.3, 0.3) * Math.min(i, 1);
      const size = wide * (i === 0 ? 1 : rng.range(0.45, 0.85));
      const top = rimAt(plan, angle) - 0.05;
      const height = lerp(Math.min(plan.spread + 0.02, top), top, clamp(0.25 + i * 0.3 * rng.range(0.7, 1.3)));
      const centre = outOf(angle).multiplyScalar(plan.radius(angle, height) + thick * 0.8 + size * 0.12).setY(height);
      const lumpy = rng.range(0, TURN);
      const bands = [[0.02, -0.16], [0.6, -0.15], [0.9, -0.08], [0.985, -0.01], [1, 0.05], [0.95, 0.11], [0.84, 0.16], [0.8, 0.165], [0.66, 0.22], [0.62, 0.222], [0.45, 0.29], [0.2, 0.35], [0.02, 0.36]] as const;
      skin.lathe(centre, new MATHS.Vector3(outOf(angle).x * 0.12, 1, outOf(angle).z * 0.12).normalize(), bands.map(([r, h]) => [r * size, h * size] as const), {
        sides: detail > 0.5 ? 34 : 10, up: outOf(angle), crease: 60,
        shape: (_, a) => (0.92 + 0.08 * Math.cos(a * 3 + lumpy)) * (Math.cos(a) < 0 ? 0.75 : 1),
        tint: (_, t) => (t < 0.3 ? [1.12, 1.1, 1.06] : t < 0.45 ? [1.16, 1.12, 1.04] : [lerp(0.98, 0.62, (t - 0.45) / 0.55), lerp(0.9, 0.5, (t - 0.45) / 0.55), lerp(0.78, 0.42, (t - 0.45) / 0.55)]),
      });
    }
  }
}

/** Young trees from the shared generator. They come from sleeping buds under the bark, close to the edge of the cut. */
export function shootsOf(use: BuildContext["use"], plan: Plan, look: { amount: number; long: number; bark: string; leaves: string }, detail: number, rng: Rng): MATHS.Group {
  const group = new MATHS.Group();
  const many = Math.round(look.amount * (detail > 0.5 ? 11 : 5));
  const start = rng.range(0, TURN);
  for (let i = 0; i < many; i++) {
    const angle = start + ((i + rng.range(-0.35, 0.35)) / many) * TURN * 0.8;
    const height = Math.round(look.long * rng.range(0.55, 1) * 10) / 10;
    const shoot = use(anyTree, {
      ...anyTree.presets.birch, height: Math.max(height, 0.4), width: 0.5, clear: 0.12, girth: 0.012, flare: 0, crook: 0.5, leader: 1, boughs: 7, forks: 2, weep: 0, angle: 42, curve: 0.4,
      leaf: 0.06, leafWidth: 0.55, cover: 0.12, bark: look.bark, foliage: look.leaves,
    }, 1 + (i % 2));
    const isHigh = rng.chance(0.75);
    const y = isHigh ? rimAt(plan, angle) - plan.ragged(angle) - rng.range(0.03, 0.09) : Math.max(plan.spread * 0.7, 0.03);
    shoot.position.copy(outOf(angle).multiplyScalar(plan.radius(angle, y) + plan.shape.barkThick * 0.4)).setY(y - 0.03);
    shoot.quaternion.setFromUnitVectors(new MATHS.Vector3(0, 1, 0), outOf(angle).multiplyScalar(rng.range(0.22, 0.5)).setY(1).normalize());
    group.add(shoot);
  }
  return group;
}

/** An iron band around the trunk with a bolted lock, studs for ornament, and a ring to tie something to. */
export function addBand(skin: Skin, plan: Plan, thick: number, { machinery, ornament }: { machinery: number; ornament: number }, detail: number): void {
  const lowest = Math.min(...Array.from({ length: 24 }, (_, i) => rimAt(plan, (i / 24) * TURN) - plan.ragged((i / 24) * TURN)));
  const tall = Math.min(0.05, plan.shape.height * 0.1);
  const middle = Math.max(lowest - tall * 1.2, plan.spread * 0.8 + tall * 0.4, tall);
  const sides = Math.round(lerp(28, 120, detail));
  const reach = (angle: number, y: number) => plan.radius(angle, y) + thick;
  const tint = machinery > 0 ? [1, 1, 1] as const : [1.25, 1.05, 0.72] as const;
  const section = [[-0.012, -0.5], [0.004, -0.5], [0.0065, -0.4], [0.0072, 0], [0.0065, 0.4], [0.004, 0.5], [-0.012, 0.5]] as const;
  const grid: Grid = section.toReversed().map(([out, up]) => Array.from({ length: sides }, (_, c) => {
    const angle = (c / sides) * TURN;
    return outOf(angle).multiplyScalar(reach(angle, middle) + out).setY(middle + up * tall);
  }));
  addSheet(skin, grid, { wrap: true, uv: (r, c) => [(c / sides) * TURN * plan.R, r * tall * 0.25], tint: () => tint });
  const stud = (angle: number, y: number, size: number) => skin.lathe(outOf(angle).multiplyScalar(reach(angle, middle) + 0.003).setY(y), outOf(angle), [[size, 0], [size * 0.96, size * 0.4], [size * 0.7, size * 0.8], [size * 0.3, size], [0.0005, size * 1.03]], { sides: detail > 0.5 ? 14 : 6, crease: 60, tint: () => tint });
  if (ornament > 0) for (let i = 0; i < 16; i++) stud(plan.front + ((i + 0.5) / 16) * TURN, middle, tall * 0.16);
  const lock = plan.front;
  const face = reach(lock, middle);
  if (machinery > 0) {
    // Two ears that a bolt pulls together.
    const side = new MATHS.Vector3(-Math.sin(lock), 0, Math.cos(lock));
    for (const s of [-1, 1]) {
      const at = outOf(lock).multiplyScalar(face - 0.004).addScaledVector(side, s * 0.016).setY(middle);
      skin.bar([at, at.clone().addScaledVector(outOf(lock), 0.02), at.clone().addScaledVector(outOf(lock), 0.04)], { width: 0.007, height: tall * 0.94, bevel: 0.0015, tint: () => tint });
    }
    const bolt = outOf(lock).multiplyScalar(face + 0.022).setY(middle);
    skin.tube([-0.034, -0.026, 0.026, 0.034].map((d) => bolt.clone().addScaledVector(side, d)), (t) => (t < 0.2 || t > 0.8 ? 0.009 : 0.006), { sides: 12, crease: 40, tint: () => tint });
  }
  if (ornament > 0) {
    const angle = lock + (3 / 16) * TURN;
    const eye = outOf(angle).multiplyScalar(reach(angle, middle) + 0.014).setY(middle);
    skin.tube([eye.clone().addScaledVector(outOf(angle), -0.022), eye.clone(), eye.clone().addScaledVector(outOf(angle), 0.006)], 0.007, { sides: 12, tint: () => tint });
    const size = tall * 0.75;
    const side = new MATHS.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const turns = detail > 0.5 ? 40 : 14;
    const ring: Grid = Array.from({ length: turns + 1 }, (_, i) => Array.from({ length: 10 }, (__, k) => {
      const [a, b] = [((i % turns) / turns) * TURN, (k / 10) * TURN];
      const from = size + Math.cos(b) * 0.0045;
      return eye.clone().addScaledVector(side, Math.cos(a) * from).addScaledVector(outOf(angle), Math.sin(b) * 0.0045).add(new MATHS.Vector3(0, Math.sin(a) * from - size, 0));
    }));
    addSheet(skin, ring, { wrap: true, flip: true, uv: (r, c) => [c * 0.0028, (r / turns) * TURN * size], tint: () => tint });
  }
}
