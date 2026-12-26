/** Leather, plastic, concrete and woven cloth, by their own structure. */
import { UNITS, type Pixel } from "../draw.ts";
import { clamp, count, MOST_CELLS, setting, step } from "./shapes.ts";
import { drawing, noise } from "../drawing.ts";

/** Skin has small plates with creases between them, larger folds where it bends, and pores. `size`: plates in a metre, `worn` 0 to 1. */
export const leather: Pixel = (x, y, noise, base, vars) => {
  const size = count(setting(vars.size, 230), vars.metres, MOST_CELLS / 2);
  const bent = noise.fbm(x, y, { across: 9, up: 9, octaves: 2 }) * 14;
  const { edge, id } = noise.cells(x + bent, y + bent * 0.7, size, size);
  const plate = step(0.02, 0.3, edge);
  const small = step(0, 0.25, noise.cells(x, y, size * 2, size * 2).edge);
  const fold = step(0.88, 0.99, noise.ridged(x, y, { across: 4, up: 6, octaves: 1 }));
  const rubbed = step(0, 0.55, noise.fbm(x, y, { across: 3, up: 3, octaves: 3 })) * setting(vars.worn, 0.3);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 });
  const tone = 0.93 + plate * 0.06 + small * 0.02 + (id - 0.5) * 0.05 + cloud * 0.08 - fold * 0.08 + rubbed * plate * 0.3;
  return [base[0] * (tone + rubbed * 0.05), base[1] * tone, base[2] * (tone - rubbed * 0.04), clamp(0.45 + plate * 0.16 + small * 0.04 - fold * 0.14)];
};

/** Moulded plastic: an even, fine grain from the mould, and grey scuffs where things rubbed on it. `grain` 0 to 1, `worn` 0 to 1. */
export const mouldedPlastic: Pixel = (x, y, noise, base, vars) => {
  const [grain, worn] = [setting(vars.grain, 0.6), setting(vars.worn, 0.2)];
  const size = count(700, vars.metres, MOST_CELLS);
  const pebble = step(0, 0.45, noise.cells(x, y, size, size).edge);
  const slope = noise.fbm(x, y, { across: 2, up: 2, octaves: 1 });
  const place = step(0.25, 0.6, noise.fbm(x, y, { across: 4, up: 4, octaves: 2 }));
  const scuff = step(0.3, 0.55, noise.fbm(x + y * 0.4, y, { across: 8, up: 130, octaves: 2 })) * place * worn;
  const tone = 0.985 + (pebble - 0.6) * 0.022 * grain + slope * 0.025;
  const light = scuff * 46;
  return [base[0] * tone + light, base[1] * tone + light, base[2] * tone + light, 0.55 + (pebble - 0.6) * 0.16 * grain - scuff * 0.05];
};

/** Concrete from a mould of boards: their joints and their wood stay on it, with holes of air, and rain that ran down. `boards` in a metre: 0 for a smooth mould. */
export const castConcrete: Pixel = (x, y, noise, base, vars) => {
  const boards = vars.boards === 0 ? 0 : count(setting(vars.boards, 7), vars.metres);
  const row = (y / UNITS) * boards;
  const [number, inRow] = [Math.floor(row), row - Math.floor(row)];
  const joint = boards === 0 ? 0 : step(0.022, 0.006, Math.min(inRow, 1 - inRow));
  const print = boards === 0 ? 0 : noise.fbm(x, y + number * 137, { across: 2, up: 64, octaves: 2 });
  const holes = count(34, vars.metres, MOST_CELLS);
  const { edge, id } = noise.cells(x, y, holes, holes);
  const hole = id > 0.8 ? step(0.5 + (1 - id) * 1.6, 0.62 + (1 - id) * 1.6, edge) : 0;
  const sand = noise.fbm(x, y, { across: 200, up: 200, octaves: 2 });
  const cloud = noise.fbm(x, y, { across: 3, up: 4, octaves: 3 });
  const rain = step(0.05, 0.55, noise.fbm(x, y, { across: 17, up: 1, octaves: 3 })) * setting(vars.rain, 0.4);
  const board = boards === 0 ? 0 : ((number * 7) % 5) / 5 - 0.4;
  const tone = 1 + cloud * 0.1 + board * 0.07 + print * 0.03 + sand * 0.05 - joint * 0.1 - hole * 0.34 - rain * 0.2;
  return [base[0] * tone, base[1] * tone, base[2] * (tone - rain * 0.01), clamp(0.62 + print * 0.05 + sand * 0.07 + board * 0.06 - joint * 0.12 - hole * 0.4)];
};

/** Threads that go over and under each other, no two of the same thickness. `threads` in a metre, `twill` 1 for the slanted lines of denim. */
export const wovenCloth: Pixel = (x, y, noise, base, vars) => {
  const threads = Math.max(Math.round(count(setting(vars.threads, 900), vars.metres, 256) / 4), 1) * 4;
  const [u, v] = [(x / UNITS) * threads, (y / UNITS) * threads];
  const [i, k] = [Math.floor(u), Math.floor(v)];
  const isUp = setting(vars.twill, 0) > 0.5 ? (((i + k) % 4) + 4) % 4 < 2 : (i + k) % 2 === 0;
  const [side, along] = isUp ? [u - i, v - k] : [v - k, u - i];
  const thick = noise.fbm(isUp ? x : y, isUp ? 0 : 400, { across: threads, up: 1, octaves: 1 });
  const round = Math.sqrt(Math.max(1 - ((side - 0.5) * (2.05 - thick * 0.3)) ** 2, 0));
  const over = round * (0.6 + 0.4 * Math.sin(along * Math.PI));
  const hair = noise.fbm(x, y, { across: 240, up: 240, octaves: 1 });
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 });
  const tone = 0.82 + over * 0.2 + (isUp ? 0.03 : -0.03) + thick * 0.22 + hair * 0.05 + wide * 0.07;
  return [base[0] * tone, base[1] * tone, base[2] * tone, clamp(0.4 + over * 0.26 + thick * 0.1 + hair * 0.04)];
};

/** Plastic and rubber out of a mould: a very fine, even grain, a little shine lost where a hand held it, and grey scuffs. */
export const fineMould = drawing(({ x, y, base, setting }) => {
  const [grain, worn] = [setting("grain", 0.6), setting("worn", 0.2)];
  const fine = noise.fbm(x, y, { across: 210, up: 210, octaves: 2 });
  const slow = noise.fbm(x, y, { across: 2, up: 2, octaves: 2 });
  const scuff = noise.fbm(x.plus(y.times(0.35)), y, { across: 7, up: 110, octaves: 2 }).soft(0.3, 0.6).times(slow.plus(noise.fbm(x, y, { across: 5, up: 5, octaves: 2 }).times(0.6)).soft(0.1, 0.55)).times(worn);
  const tone = fine.times(0.012).times(grain).plus(1).plus(slow.times(0.02));
  return [base[0].times(tone).plus(scuff.times(40)), base[1].times(tone).plus(scuff.times(40)), base[2].times(tone).plus(scuff.times(40)), slow.times(0.1).plus(0.55).plus(fine.times(0.045).times(grain)).minus(scuff.times(0.06))];
});
