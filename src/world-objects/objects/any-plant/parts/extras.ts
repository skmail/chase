import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import type { V } from "./growth.ts";

/** The stick of a climbing plant: a cane with knots, a little crooked, deep in the soil. */
export function addStick(wood: Skin, foot: V, height: number, radius: number, fine: boolean, rng: Rng): void {
  const steps = fine ? 12 : 3;
  const [dx, dz] = [rng.range(-0.012, 0.012) * height, rng.range(-0.012, 0.012) * height];
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return new MATHS.Vector3(foot.x + dx * Math.sin(t * 2.6), -0.03 * height + t * height * 1.03, foot.z + dz * Math.sin(t * 3.4));
  });
  wood.tube(path, (t) => radius * (1 - 0.22 * t) * (Math.round(t * steps) % 3 === 0 ? 1.12 : 0.97), { sides: fine ? 7 : 4 });
}

/** Beside the plant, and the foot of the plant itself. */
export interface Place {
  at: V;
  foot: V;
}

/** A sensor on a rod with a cable to the stem, for worlds with machines. */
export function addSensor(metal: Skin, { at, foot }: Place, size: number, amount: number, fine: boolean): void {
  const tall = size * (0.16 + amount * 0.12);
  const thick = size * 0.008;
  const top = at.clone().setY(tall);
  const sides = fine ? 8 : 5;
  metal.tube([at.clone().setY(-size * 0.03), at.clone().setY(tall * 0.5), top], thick, { sides: fine ? 6 : 4 });
  const head: [number, number][] = [[0.4, -1.6], [1, -1.3], [1.15, 0], [1, 1.5], [0.62, 2], [0.3, 2.1]];
  metal.lathe(top, new MATHS.Vector3(0, 1, 0), head.map(([r, d]) => [r * thick * 2.6, d * thick * 2.6]), { sides, crease: 35 });
  const middle = at.clone().lerp(foot, 0.5).setY(tall * 0.55);
  metal.tube([top.clone().setY(tall * 0.97), top.clone().lerp(middle, 0.5).setY(tall * 0.66), middle.clone().lerp(foot, 0.4).setY(tall * 0.3), at.clone().lerp(foot, 0.95).setY(tall * 0.22)], thick * 0.42, { sides: fine ? 5 : 3 });
}

/** A carved wooden name board on a pointed stake. */
export function addLabel(wood: Skin, { at, foot }: Place, size: number, amount: number, rng: Rng): void {
  const tall = size * (0.13 + amount * 0.1);
  const lean = new MATHS.Vector3(rng.range(-0.12, 0.12), 1, rng.range(-0.1, 0.02)).normalize();
  const on = (t: number) => at.clone().addScaledVector(lean, tall * t);
  const width = tall * 0.24;
  const tie = tall * 0.02 + size * 0.0008;
  wood.tube([on(0.45), on(0.42).lerp(foot.clone().setY(tall * 0.3), 0.5), foot.clone().setY(tall * 0.42)], tie, { sides: 4 });
  wood.bar([on(-0.2), on(0.3), on(0.66)], { width: (t) => width * (0.35 + 0.25 * t), height: width * 0.22, bevel: width * 0.05, up: new MATHS.Vector3(0, 0, 1) });
  wood.bar([on(0.52), on(0.6), on(0.85), on(1)], { width: (t) => width * 2 * (t > 0.9 ? 0.6 : 1 - 0.15 * Math.sin(t * 6)), height: width * 0.42, bevel: width * 0.1, up: new MATHS.Vector3(0, 0, 1) });
}

/** The root crown that holds all stems together, under the ground. */
export function addCrown(stem: Skin, feet: readonly V[], size: number): void {
  const middle = feet.reduce((sum, p) => sum.add(p), new MATHS.Vector3()).divideScalar(feet.length);
  const radius = Math.max(...feet.map((p) => Math.hypot(p.x - middle.x, p.z - middle.z))) + size * 0.01;
  middle.y = -size * 0.034;
  stem.lathe(middle, new MATHS.Vector3(0, 1, 0), [[radius * 0.5, 0], [radius, size * 0.012], [radius * 0.7, size * 0.026]], { sides: 7, shape: (_, angle) => 1 + 0.08 * Math.sin(angle * 3) });
}

/** Dead twigs of an earlier year, dry and broken off. */
export function addDeadTwigs(wood: Skin, foot: V, size: number, fine: boolean, rng: Rng): void {
  for (let i = 0; i < 4; i++) {
    const turn = i * 2.4 + rng.range(0, 1);
    const reach = size * rng.range(0.12, 0.26);
    const out = new MATHS.Vector3(Math.cos(turn), 0, Math.sin(turn));
    const at = (r: number, y: number) => out.clone().multiplyScalar(size * 0.015 + reach * r).setY(reach * y).add(foot);
    wood.tube([at(0, -0.1), at(0.12, 0.5), at(0.42, 0.85), at(0.5, 1.25)], (t) => size * 0.006 * (1 - 0.6 * t), { sides: fine ? 5 : 3 });
  }
}
