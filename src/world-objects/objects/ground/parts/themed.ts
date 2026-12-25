/** What other worlds leave in the ground: a cable with its cover, and round slabs with a carved ring. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import { findSpots, type Scene } from "./scatter.ts";

/** How much higher the ground is around a flat thing than under its middle. */
const bumpAt = (field: Scene["field"], x: number, z: number, radius: number): number =>
  Math.max(...Array.from({ length: 8 }, (_, i) => field.height(x + Math.cos((i / 4) * Math.PI) * radius, z + Math.sin((i / 4) * Math.PI) * radius) - field.height(x, z)), 0);
/** Thin parts end above the lower side of the piece. */
const LOWEST = -0.03;
const roundOf = (detail: number) => (detail > 0.45 ? Math.round(64 * detail) : 12);
const UP = new MATHS.Vector3(0, 1, 0);

/** An iron cover on a buried pipe, and a cable that comes out beside it and goes into the ground again. */
export function addCover(skin: Skin, scene: Scene, amount: number, scale: number, rng: Rng): void {
  const { field, detail } = scene;
  const radius = 0.085 * scale * (0.8 + 0.4 * amount);
  const [spot] = findSpots(scene, 1, () => radius, 1, rng);
  if (!spot) return;
  const { x, z } = spot;
  const bump = bumpAt(field, x, z, radius);
  const y = field.height(x, z) + bump;
  const sides = roundOf(detail);
  const s = scale;
  const rise = 0.02 * s;
  skin.lathe(new MATHS.Vector3(x, y, z), UP, [[radius * 0.9, Math.max(-0.03 - bump * 2, LOWEST - y)], [radius, Math.max(-0.026 - bump * 2, LOWEST - y + 0.004)], [radius, rise * 0.7], [radius * 0.96, rise], [radius * 0.84, rise], [radius * 0.81, rise * 0.72], [radius * 0.45, rise * 0.8], [radius * 0.41, rise * 1.25], [radius * 0.12, rise * 1.4], [0.001, rise * 1.42]], { sides, crease: 34 });
  for (let i = 0; i < 4; i++) {
    const turn = (i / 4) * Math.PI * 2 + 0.4;
    const at = new MATHS.Vector3(x + Math.cos(turn) * radius * 0.63, y + rise * 0.6, z + Math.sin(turn) * radius * 0.63);
    skin.lathe(at, UP, [[0.012 * s, 0], [0.012 * s, 0.008 * s], [0.009 * s, 0.011 * s], [0.001, 0.0115 * s]], { sides: 6, crease: 30 });
  }
  // On a wide piece the cable would lie too flat on the ground to be told apart from it.
  if (Math.max(field.settings.width, field.settings.depth) > 20) return;
  const out = Math.atan2(-z, -x) + rng.range(-0.5, 0.5);
  const long = Math.min(0.42 * s, Math.min(field.settings.width, field.settings.depth) * 0.3);
  const steps = Math.max(Math.round(18 * detail), 5);
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const [along, side] = [radius * 0.85 + long * t, Math.sin(t * 5) * 0.035 * s];
    const [px, pz] = [x + Math.cos(out) * along - Math.sin(out) * side, z + Math.sin(out) * along + Math.cos(out) * side];
    return new MATHS.Vector3(px, field.height(px, pz) + 0.004 - 0.028 * t ** 6, pz);
  });
  skin.tube(path, 0.011 * s, { sides: Math.max(Math.round(12 * detail), 5), tint: () => [0.55, 0.55, 0.58] });
}

/** Flat round stones with a turned ring, sunk into the ground like the steps of an old garden. */
export function addSlabs(skin: Skin, scene: Scene, amount: number, scale: number, rng: Rng): void {
  const { field, detail } = scene;
  const size = 0.12 * scale;
  for (const { x, z } of findSpots(scene, 1 + Math.round(amount * 3), () => size, 1.15, rng)) {
    const radius = size * rng.range(0.8, 1);
    const rise = 0.016 * scale + rng.range(0, 0.004);
    const bump = bumpAt(field, x, z, radius);
    const y = field.height(x, z) + bump;
    const tone = rng.range(0.92, 1.12);
    const [turn, worn] = [rng.range(0, 7), rng.range(0.008, 0.02)];
    skin.lathe(
      new MATHS.Vector3(x, y, z), UP,
      [[radius * 0.9, Math.max(-0.032 - bump * 2, LOWEST - y)], [radius, Math.max(-0.024 - bump * 2, LOWEST - y + 0.008)], [radius, rise * 0.55], [radius * 0.965, rise * 0.92], [radius * 0.9, rise], [radius * 0.78, rise], [radius * 0.75, rise * 0.68], [radius * 0.66, rise * 0.68], [radius * 0.63, rise], [radius * 0.24, rise * 1.03], [radius * 0.2, rise * 0.72], [0.002, rise * 0.7]],
      { sides: roundOf(detail), crease: 38, shape: (_, angle) => 1 + worn * Math.sin(angle * 3 + turn), tint: () => [tone * 1.02, tone, tone * 0.96], shift: [rng.range(0, 2), rng.range(0, 2)] }
    );
  }
}
