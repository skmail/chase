/** Loose ground: sand, snow, gravel and round pebbles. */
import type { Pixel } from "../../../kit/draw.ts";
import { once, stoneAt, stoneBed, type Stone } from "./laid.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

const TURN = Math.PI * 2;

/** Ripples of wind and water, a hand apart. They fork and fade, and one side is steeper. */
export const sand = drawing(({ x, y, base: [r, g, b] }) => {
  const sway = noise.fbm(x, y, { across: 3, up: 4, octaves: 3 });
  const fork = noise.fbm(x.plus(400), y.plus(100), { across: 6, up: 9, octaves: 2 });
  const phase = y.over(1024).times(15).plus(sway.times(1.5)).plus(fork.times(0.5));
  const wave = phase.times(TURN).plus(phase.times(TURN).sin().times(0.55)).sin();
  const strength = noise.fbm(x, y.plus(500), { across: 4, up: 4, octaves: 2 }).times(0.75).plus(0.55);
  const soft = noise.fbm(x, y, { across: 18, up: 18, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 3 });
  const height = wave.times(0.3).times(strength.clamp(0.12, 1)).plus(0.5).plus(soft.times(0.1)).plus(grain.times(0.05));
  const light = height.minus(0.5).times(0.07).plus(1).plus(soft.times(0.045)).plus(grain.times(0.055)).plus(sway.times(0.03));
  return [r.times(light), g.times(light), b.times(light.minus(soft.times(0.02))), height];
});

/** Snow a day old: the wind made it smooth, with low drifts and a fine crust. */
export const snow = drawing(({ x, y, base: [r, g, b] }) => {
  const sway = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 }).times(70);
  const drift = noise.fbm(x.plus(sway), y, { across: 5, up: 9, octaves: 3 });
  const crust = noise.fbm(x, y.plus(sway), { across: 26, up: 34, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const light = drift.times(0.035).plus(0.985).plus(crust.times(0.028)).plus(grain.times(0.028));
  // Hollows take the blue of the sky.
  return [r.times(light.plus(drift.times(0.02))), g.times(light.plus(drift.times(0.007))), b.times(light), drift.times(0.4).plus(0.5).plus(crust.times(0.13)).plus(grain.times(0.05))];
});

/** The colour of a stone: most are grey, some are warm, a few are light. */
function toneOf({ id, hue }: Stone, [r, g, b]: readonly [number, number, number], spread: number): [number, number, number] {
  const light = 1 + (id - 0.5) * spread + (hue > 0.93 ? spread * 0.45 : 0);
  const warm = (hue - 0.45) * 0.085;
  return [r * light * (1 + warm), g * light * (1 + warm * 0.25), b * light * (1 - warm)];
}

export const chips = once(() => stoneBed({ sizes: [{ from: 12, to: 18, tries: 700 }, { from: 7, to: 12, tries: 9000 }, { from: 4, to: 7, tries: 12000 }, { from: 2.2, to: 4, tries: 12000 }], broken: 0.85, crowded: 0.24, seed: 5 }));
export const pack = once(() => stoneBed({ sizes: [{ from: 34, to: 48, tries: 90 }, { from: 20, to: 33, tries: 2600 }, { from: 11, to: 19, tries: 7000 }, { from: 5, to: 10, tries: 14000 }], broken: 0.08, crowded: 0.13, seed: 8 }));

/** Broken stone from a quarry, one to four centimetres, with sand between. */
export const gravel: Pixel = (x, y, noise, base) => {
  const rough = noise.fbm(x, y, { across: 90, up: 90, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const { height, stone } = stoneAt(chips(), x, y, rough * 0.16);
  if (!stone) {
    const light = 0.88 + rough * 0.1 + patch * 0.06;
    return [base[0] * light * 1.02, base[1] * light, base[2] * light * 0.93, 0.16 + rough * 0.05];
  }
  const [r, g, b] = toneOf(stone, base, 0.19);
  const light = 0.97 + rough * 0.07 + patch * 0.06 + height * 0.05;
  return [r * light, g * light, b * light, 0.2 + height * 0.72 + rough * 0.035];
};

/** Stones that a river made round and smooth, three to ten centimetres, with coarse sand between. */
export const pebbles: Pixel = (x, y, noise, base) => {
  const rough = noise.fbm(x, y, { across: 64, up: 64, octaves: 5 });
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const { height, stone } = stoneAt(pack(), x, y, rough * 0.02);
  if (!stone) {
    const light = 0.87 + rough * 0.13 + patch * 0.05;
    return [base[0] * light * 1.05, base[1] * light, base[2] * light * 0.9, 0.1 + rough * 0.07];
  }
  const [r, g, b] = toneOf(stone, base, 0.24);
  // Some stones have soft bands from the rock that they come from.
  const along = ((x - stone.x) * stone.cos + (y - stone.y) * stone.sin) / stone.a;
  const band = stone.id > 0.72 ? Math.sin(along * 7 + rough * 3 + stone.hue * 6) * 0.045 : 0;
  const light = 0.97 + rough * 0.06 + band + patch * 0.05 + height * 0.05;
  return [r * light, g * light, b * light, 0.12 + height * 0.84 + rough * 0.012];
};
