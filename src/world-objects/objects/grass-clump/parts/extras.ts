import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { grow } from "./blade.ts";
import { leaning } from "./sheet.ts";

export interface Site {
  /** Radius of the crown and height of the leaves. */
  radius: number;
  height: number;
  detail: number;
  wind: MATHS.Vector3;
}
const sidesFor = (detail: number, full: number) => Math.max(4, Math.round(full * (0.4 + 0.6 * detail)));
const UP = new MATHS.Vector3(0, 1, 0);

/** Drip hose around the crown, a soil probe, and thin sensor stalks that stand between the leaves. */
export function addMachinery(metal: Skin, rng: Rng, amount: number, { radius, height, detail, wind }: Site): void {
  const ring = radius * 1.25 + 0.012;
  const pipe = 0.0042 + radius * 0.012;
  const points = Math.max(12, Math.round(44 * detail));
  const wobble = rng.range(0, 6);
  const onRing = (turn: number) => {
    const reach = ring * (1 + 0.05 * Math.sin(turn * 2 + wobble) + 0.025 * Math.sin(turn * 5));
    return new MATHS.Vector3(Math.cos(turn) * reach, pipe * 0.8 + 0.002 * (1 + Math.sin(turn * 3 + wobble)), Math.sin(turn) * reach);
  };
  const hose = Array.from({ length: points + 1 }, (_, i) => onRing((i / points) * Math.PI * 1.9));
  metal.tube(hose, pipe, { sides: sidesFor(detail, 8), tint: () => [0.42, 0.44, 0.47] });
  const drips = Math.max(2, Math.round(3 + amount * 5));
  for (let i = 0; i < drips; i++) {
    const at = onRing(((i + 0.5) / drips) * Math.PI * 1.9);
    const r = pipe * 1.45;
    metal.lathe(at.clone().setY(at.y - r * 0.76), UP, [[r * 0.8, 0], [r * 1.1, r * 0.3], [r * 1.1, r * 1.5], [r * 0.6, r * 1.8], [r * 0.5, r * 2.8], [r * 0.25, r * 3]], { sides: sidesFor(detail, 10) });
  }

  const probe = onRing(Math.PI * 1.9);
  const tall = Math.min(height * 0.45, 0.34) * (0.6 + 0.4 * amount) + 0.03;
  const w = 0.006 + tall * 0.022;
  metal.lathe(probe.clone().setY(-0.004), new MATHS.Vector3(0.09, 1, 0.05), [
    [w * 0.5, 0], [w * 0.5, tall * 0.62], [w * 0.8, tall * 0.64], [w * 0.8, tall * 0.68], [w * 1.7, tall * 0.7], [w * 1.8, tall * 0.74],
    [w * 1.8, tall * 0.92], [w * 1.5, tall * 0.96], [w * 0.4, tall], [w * 0.3, tall * 1.3],
  ], { sides: sidesFor(detail, 14), tint: (_, t) => (t > 0.45 && t < 0.7 ? [1.2, 1.2, 1.15] : [0.8, 0.8, 0.82]) });

  const stalks = Math.round(2 + amount * 5);
  for (let i = 0; i < stalks; i++) {
    const turn = i * 2.4 + rng.range(-0.3, 0.3);
    const path = grow({
      root: new MATHS.Vector3(Math.cos(turn) * radius * 0.6, 0.002, Math.sin(turn) * radius * 0.6),
      direction: leaning(rng.range(0.12, 0.45), turn), length: height * rng.range(0.75, 1.15), steps: Math.max(4, Math.round(12 * detail)),
      droop: 0.9, wind: wind.clone().multiplyScalar(0.5), floor: 0.006,
    });
    const thin = 0.0011 + height * 0.0012;
    metal.tube(path, thin, { sides: sidesFor(detail, 6), tint: () => [0.55, 0.57, 0.6] });
    const end = path.at(-1)!;
    const onward = end.clone().sub(path.at(-2)!).normalize();
    metal.lathe(end.clone().addScaledVector(onward, -thin * 5), onward, [[thin * 0.5, 0], [thin * 3, thin * 2], [thin * 3.2, thin * 9], [thin * 2.2, thin * 11], [thin * 0.5, thin * 12]], { sides: sidesFor(detail, 8) });
  }
}

/** A cord of plaited straw around the crown, with loose ends and small bells: a charm for the harvest. */
export function addOrnament(straw: Skin, metal: Skin, rng: Rng, amount: number, { radius, detail }: Site): void {
  const ring = radius * 1.02 + 0.006;
  const lift = 0.016 + radius * 0.14;
  const thick = 0.0028 + radius * 0.022;
  const points = Math.max(14, Math.round(90 * detail));
  const turns = Math.round(12 + radius * 60);
  const strands = detail < 0.4 ? 1 : 3;
  const at = (turn: number) => new MATHS.Vector3(Math.cos(turn) * ring, lift + Math.sin(turn * 2) * thick * 0.6, Math.sin(turn) * ring);
  for (let k = 0; k < strands; k++) {
    const path = Array.from({ length: points + 1 }, (_, i) => {
      const turn = 0.9 + (i / points) * Math.PI * 2;
      const phase = turn * turns * Math.min(detail * 1.4, 1) * 0.6 + k * 2.2;
      const wide = strands === 1 ? 0 : thick * 0.62;
      const p = at(turn);
      return p.setLength(p.length() + Math.cos(phase) * wide).setY(p.y + Math.sin(phase) * wide);
    });
    const tone = 1 + (k - 1) * 0.12;
    straw.tube(path, strands === 1 ? thick * 1.2 : thick * (0.6 + 0.05 * k), { sides: sidesFor(detail, 6), tint: () => [tone, tone * 0.94, tone * 0.8] });
  }
  const knot = at(0.9);
  straw.lathe(knot.clone().setY(knot.y - thick * 1.7), UP, [[thick * 0.6, 0], [thick * 1.7, thick * 0.7], [thick * 2, thick * 1.8], [thick * 1.5, thick * 2.9], [thick * 0.5, thick * 3.5]], {
    sides: sidesFor(detail, 12), shape: (t, angle) => 1 + 0.13 * Math.cos(angle * 3 + t * 5), tint: () => [0.95, 0.88, 0.72],
  });
  for (const side of [-1, 1]) {
    const tail = grow({ root: knot, direction: leaning(1.1, 0.9 + side * 0.45), length: 0.03 + radius * 0.55, steps: Math.max(4, Math.round(9 * detail)), droop: 2.4, wind: new MATHS.Vector3(), floor: thick * 0.6 });
    straw.tube(tail, (t) => thick * (0.62 + 0.35 * t * t), { sides: sidesFor(detail, 7), shape: (_, angle) => 1 + 0.12 * Math.cos(angle * 3) });
  }
  const bells = Math.max(2, Math.round(1 + amount * 6));
  for (let i = 0; i < bells; i++) {
    const place = at(0.9 + ((i + 0.5) / bells) * Math.PI * 2 + rng.range(-0.1, 0.1));
    const out = place.clone().setY(0).normalize();
    const r = thick * 1.5;
    const tilt = out.clone().multiplyScalar(0.55).setY(-1);
    metal.lathe(place.clone().addScaledVector(out, thick * 1.1), tilt, [[r * 0.25, 0], [r * 0.4, r * 0.4], [r * 0.8, r * 0.7], [r, r * 1.3], [r * 1.35, r * 2], [r * 1.1, r * 2.02], [r * 0.3, r * 1.6]], {
      sides: sidesFor(detail, 12), tint: () => [1.25, 0.98, 0.55],
    });
  }
}

/** Thin toadstools that live on the rotten crown. */
export function addToadstools(flesh: Skin, rng: Rng, amount: number, { radius, height, detail }: Site): void {
  const count = Math.round(2 + amount * 7);
  for (let i = 0; i < count; i++) {
    const turn = 0.9 + Math.floor(i / 3) * 2.2 + rng.range(-0.35, 0.35);
    const away = radius * rng.range(0.95, 1.25) + 0.004;
    const tall = (0.022 + Math.min(height, 0.7) * 0.07) * rng.range(0.55, 1.15);
    const root = new MATHS.Vector3(Math.cos(turn) * away, -0.003, Math.sin(turn) * away);
    const path = grow({ root, direction: leaning(rng.range(0.25, 0.6), turn), length: tall, steps: 5, droop: -1.1, wind: new MATHS.Vector3(), floor: -0.003 });
    const w = tall * 0.045;
    const pale: Tint = [0.92, 0.88, 0.86];
    flesh.tube(path, (t) => w * (1.5 - 0.6 * t), { sides: sidesFor(detail, 7), tint: () => pale });
    const cap = tall * rng.range(0.17, 0.27);
    const top = path.at(-1)!;
    const axis = top.clone().sub(path.at(-2)!);
    const phase = rng.range(0, 6);
    flesh.lathe(top.clone().addScaledVector(axis.clone().normalize(), -cap * 0.35), axis, [[w * 0.8, cap * 0.2], [cap * 0.7, cap * 0.02], [cap, -cap * 0.08], [cap * 1.02, cap * 0.08], [cap * 0.8, cap * 0.5], [cap * 0.42, cap * 0.82], [cap * 0.12, cap * 0.98]], {
      sides: sidesFor(detail, 14), shape: (t, angle) => 1 + 0.06 * Math.sin(angle * 3 + phase) * (1 - t), tint: (_, t) => (t < 0.25 ? [0.5, 0.42, 0.4] : [0.95 - t * 0.35, 0.72 - t * 0.3, 0.66 - t * 0.3]),
    });
  }
}
