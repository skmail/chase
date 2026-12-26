/** Ground that something grows on or falls on: short grass, the floor of a forest, and bare rock with lichen. */
import type { Pixel } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import { bladeAt, bladeBed } from "./blades.ts";
import { lay, nearTo, once, type Body } from "./laid.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export const meadow = once(() => bladeBed({ tufts: 900, perTuft: 22, wide: 24, length: [20, 44], half: [1.3, 2.1], bend: 5.5, order: 0.8, seed: 3 }));
const under = once(() => bladeBed({ tufts: 1000, perTuft: 13, wide: 26, length: [20, 40], half: [1.5, 2.3], bend: 8, order: 0.2, seed: 4 }));

/** Short grass from above. Tufts lean over each other, and the blades below are darker and lie flat. */
export const grass: Pixel = (x, y, noise, [r, g, b]) => {
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 60, up: 60, octaves: 4 });
  const upper = bladeAt(meadow(), x, y);
  if (upper.blade) {
    const { id, tuft } = upper.blade;
    const dry = id > 0.95 ? 0.26 : 0;
    const light = 0.93 + upper.along * 0.12 + (id - 0.5) * 0.1 + (tuft - 0.5) * 0.09 + patch * 0.07 + grain * 0.03;
    const warm = (tuft - 0.5) * 0.1 + patch * 0.08 + dry;
    return [r * light * (1 + warm), g * light * (1 + warm * 0.18), b * light * (1 + warm * 0.3), 0.4 + upper.height * 0.5];
  }
  const lower = bladeAt(under(), x, y);
  const id = lower.blade?.id ?? 0.3;
  const light = 0.87 + lower.along * 0.07 + (id - 0.5) * 0.08 + patch * 0.06 + grain * 0.05;
  const warm = lower.blade ? patch * 0.06 + (id > 0.8 ? 0.22 : 0) : 0.12;
  return [r * light * (1 + warm), g * light * (1 + warm * 0.1), b * light, 0.2 + lower.height * 0.24 + grain * 0.03];
};

interface Leaf extends Body {
  cos: number;
  sin: number;
  length: number;
  half: number;
  curl: number;
  tilt: number;
  low: number;
  /** Lobes of an oak leaf, or 0 for the plain leaf of a beech. */
  lobes: number;
  id: number;
  hue: number;
}
function leafBed(count: number, seed: number) {
  const rng = createRng(seed);
  return lay(
    Array.from({ length: count }, (_, i): Leaf => {
      const [turn, length] = [rng.range(0, Math.PI * 2), rng.range(16, 48)];
      return {
        x: rng.range(0, 1024), y: rng.range(0, 1024), reach: length * 0.62, cos: Math.cos(turn), sin: Math.sin(turn), length,
        half: length * rng.range(0.24, 0.34), curl: rng.range(-0.05, 0.13), tilt: rng.range(-0.07, 0.07), low: 0.3 + 0.4 * (i / count),
        lobes: rng.chance(0.45) ? 1 : 0, id: rng.range(0, 1), hue: rng.range(0, 1),
      };
    })
  );
}
const fallen = once(() => leafBed(2300, 6));
const needles = once(() => bladeBed({ tufts: 700, perTuft: 5, wide: 30, length: [14, 34], half: [0.6, 1], bend: 4, order: 0, seed: 9 }));

/** Humus with old leaves that lie flat in layers. The lower ones are already dark and soft. */
export const forestFloor: Pixel = (x, y, noise, [r, g, b]) => {
  const grain = noise.fbm(x, y, { across: 56, up: 56, octaves: 5 });
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const crumbs = noise.fbm(x + 70, y, { across: 22, up: 22, octaves: 4 });
  let height = 0.3 + crumbs * 0.34 + grain * 0.06;
  let [red, green, blue] = [0.83 + crumbs * 0.12, 0.82 + crumbs * 0.12, 0.8 + crumbs * 0.1];
  for (const { body, x: left, y: top } of nearTo(fallen(), x, y)) {
    const [dx, dy] = [x - left, y - top];
    const along = (dx * body.cos + dy * body.sin) / body.length + 0.5;
    if (along <= 0 || along >= 1) continue;
    const side = dy * body.cos - dx * body.sin + Math.sin(along * 5 + body.id * 6) * body.half * 0.1;
    const form = Math.sin(Math.PI * along ** 0.85) ** 0.75 * (1 - body.lobes * 0.3 * (0.5 + 0.5 * Math.cos(along * 28)));
    const off = Math.abs(side) / (body.half * form + 0.01) + grain * 0.12;
    if (off >= 1) continue;
    const vein = smooth(1.1, 0.2, Math.abs(side)) * 0.5 + smooth(0.12, 0.02, Math.abs(((along * 8 - (Math.abs(side) / body.half) * 1.6) % 1) - 0.5)) * 0.16;
    const high = body.low + body.curl * off * off + body.tilt * (along - 0.5) * 2 + vein * 0.02 + patch * 0.5 + (body.hue - 0.5) * 0.1;
    if (high <= height) continue;
    height = high;
    const fresh = smooth(0.35, 0.7, body.low);
    const light = 0.86 + fresh * 0.16 + (body.id - 0.5) * 0.13 + vein * 0.05 + grain * 0.06;
    const warm = (body.hue - 0.4) * 0.11 * (0.4 + fresh);
    red = light * (1 + warm);
    green = light * (1 + warm * 0.1);
    blue = light * (1 - warm * 0.9);
  }
  const needle = bladeAt(needles(), x, y);
  if (needle.blade && 0.3 + needle.height * 0.36 > height) {
    height = 0.3 + needle.height * 0.36;
    red = 0.98 + (needle.blade.id - 0.5) * 0.12;
    green = red * 0.97;
    blue = red * 0.92;
  }
  const light = 1 + patch * 0.08;
  return [r * red * light, g * green * light, b * blue * light, height];
};

/** Bare rock that ice and rain wore down: shallow steps along the old layers, a few joints, and pale lichen. */
export const rock = drawing(({ x, y, base: [r, g, b] }) => {
  const bend = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const broad = noise.fbm(x, y, { across: 7, up: 7, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 64, up: 64, octaves: 5 });
  // Broken layers: the height goes up in steps with worn edges.
  const level = bend.times(1.5).plus(broad.times(0.75)).plus(2).times(2.6);
  const ledge = level.rest(1).soft(0.5, 0.95).times(level.rest(1).soft(1, 0.97));
  const step = level.floor().plus(level.rest(1).soft(0.78, 0.98));
  const line = noise.fbm(x.plus(bend.times(90)), y.minus(bend.times(40)), { across: 3, up: 2, octaves: 3 });
  const joint = line.abs().soft(0.05, 0).times(noise.fbm(x, y.plus(300), { across: 5, up: 5, octaves: 2 }).soft(-0.1, 0.12));
  const cover = noise.fbm(x.plus(500), y, { across: 11, up: 11, octaves: 5 });
  const lichen = cover.soft(0.2, 0.34).times(0.6);
  const light = broad.times(0.12).plus(1).plus(bend.times(0.05)).plus(grain.times(0.075)).plus(ledge.times(0.05)).minus(joint.times(0.1)).plus(lichen.times(0.07));
  const height = step.over(10.4).times(0.72).plus(0.14).plus(broad.times(0.2)).plus(grain.times(0.045)).minus(joint.times(0.08)).plus(lichen.times(0.015));
  return [r.times(light).times(bend.times(0.03).plus(1).minus(lichen.times(0.01))), g.times(light).times(lichen.times(0.03).plus(1)), b.times(light).times(num(1).minus(bend.times(0.03)).minus(lichen.times(0.07))), height];
});
