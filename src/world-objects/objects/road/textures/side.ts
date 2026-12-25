import type { Pixel } from "../../../kit/draw.ts";
import { asphaltPixel, cobblePixel, pavingPixel } from "./ground.ts";

const rise = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
const chance = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Kerb stones of cast concrete, one metre long. The joints stand across the kerb. */
export const kerbPixel: Pixel = (x, y, noise, base, vars) => {
  const age = Number(vars.age);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 15, up: 15, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const pore = noise.cells(x, y, 90, 90);
  const pit = pore.id > 0.72 ? 1 - rise(0.08, 0.42, pore.edge) : 0;
  const wander = noise.fbm(x, y, { across: 30, up: 30, octaves: 3 }) * 3;
  const away = Math.min(y, 1024 - y) + wander;
  const joint = 1 - rise(3, 8, away);
  const rim = 1 - rise(8, 34, away);
  const grime = Math.max(patch * 0.7 + cloud * 0.6, 0) * (0.15 + age * 0.3);
  const light = 0.98 + cloud * 0.1 + patch * 0.12 + grain * 0.12 - pit * 0.1 - joint * 0.18 - rim * 0.05 - grime * 0.5;
  return [base[0] * light, base[1] * light * (1 - grime * 0.05), base[2] * light * (1 - grime * 0.14), 0.64 + patch * 0.1 + grain * 0.14 + cloud * 0.06 - pit * 0.18 - joint * 0.1 - rim * 0.08];
};

/** Cast slabs of 60 cm, each with its own tone and a little out of level. Sand lies in the joints. */
export const slabPixel: Pixel = (x, y, noise, base, vars) => {
  const age = Number(vars.age);
  const [size, count] = [1024 / 3, 3];
  const wander = noise.fbm(x, y, { across: 40, up: 40, octaves: 3 }) * 1.2;
  const [px, py] = [(((x % 1024) + 1024) % 1024) / size, (((y % 1024) + 1024) % 1024) / size];
  const [cx, cy] = [Math.floor(px) % count, Math.floor(py) % count];
  const [ix, iy] = [(px - Math.floor(px)) * size, (py - Math.floor(py)) * size];
  const id = chance(cx + 1, cy + 1);
  const away = Math.min(ix, size - ix, iy, size - iy) + wander;
  const joint = 1 - rise(1.2, 3.6, away);
  const rim = 1 - rise(3.6, 11, away);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x + id * 300, y, { across: 16, up: 16, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const chip = noise.cells(x, y, 170, 170);
  const speck = (chip.id - 0.5) * rise(0.05, 0.4, chip.edge);
  const grime = Math.max(cloud * 0.8 + patch * 0.6, 0) * age;
  const tilt = ((ix / size - 0.5) * (chance(cy, cx + 5) - 0.5) + (iy / size - 0.5) * (chance(cx, cy + 9) - 0.5)) * 0.24 * (0.4 + age);
  const light = 0.93 + (id - 0.5) * (0.13 + age * 0.08) + cloud * 0.1 + patch * 0.11 + grain * 0.11 + speck * 0.12 - joint * 0.16 - rim * 0.02 - grime * 0.26;
  return [base[0] * light, base[1] * light * (1 - joint * 0.03), base[2] * light * (1 - joint * 0.1 - grime * 0.12), 0.64 + tilt + patch * 0.07 + grain * 0.1 + speck * 0.12 - joint * 0.17 - rim * 0.07 * (0.6 + age)];
};

export const PAVEMENTS = ["slabs", "blocks", "small stones", "asphalt"] as const;
export type PavementName = (typeof PAVEMENTS)[number];
export const PAVEMENT_PIXELS: Record<PavementName, { pixel: Pixel; reliefDepth: number }> = {
  slabs: { pixel: slabPixel, reliefDepth: 0.008 },
  blocks: { pixel: pavingPixel, reliefDepth: 0.012 },
  "small stones": { pixel: cobblePixel, reliefDepth: 0.016 },
  asphalt: { pixel: asphaltPixel, reliefDepth: 0.004 },
};

/** Earth with short grass on it, as thick as `grass` says. */
export const earthPixel: Pixel = (x, y, noise, base, vars) => {
  const grass = Number(vars.grass);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 11, up: 11, octaves: 5 });
  const clod = noise.fbm(x, y, { across: 48, up: 48, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 160, up: 160, octaves: 3 });
  const push = noise.fbm(x, y, { across: 36, up: 36, octaves: 3 }) * 16;
  const blades = noise.ridged(x + push, y + push * 0.6, { across: 88, up: 46, octaves: 3 });
  const cover = rise(-0.1, 0.16, patch * 0.8 + cloud * 0.45 + clod * 0.25 + (grass - 0.4) * 0.95);
  const pebble = noise.cells(x + push * 0.4, y, 70, 70);
  const stone = pebble.id > 0.86 ? rise(0.08, 0.4, pebble.edge) * (1 - cover) : 0;
  const soil = 0.95 + cloud * 0.14 + clod * 0.24 + grain * 0.14 + stone * 0.24;
  const green = 0.72 + blades * 0.42 + patch * 0.16 + cloud * 0.14 + grain * 0.12;
  const own = [Number(vars.r), Number(vars.g), Number(vars.b)] as const;
  const at = (i: 0 | 1 | 2, warm: number) => base[i] * soil * warm * (1 - cover) + own[i] * green * cover;
  return [at(0, 1), at(1, 0.99), at(2, 0.95 + stone * 0.1), 0.34 + clod * 0.22 * (1 - cover) + grain * 0.1 + stone * 0.24 + cover * (0.08 + blades * 0.34) + patch * 0.1];
};

/** Cast iron with small raised squares, rusty in the corners. */
export const ironPixel: Pixel = (x, y, noise, base, vars) => {
  const age = Number(vars.age);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 14, up: 14, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 100, up: 100, octaves: 3 });
  const size = 1024 / 10;
  const [px, py] = [Math.abs((((x % size) + size) % size) / size - 0.5), Math.abs((((y % size) + size) % size) / size - 0.5)];
  const raised = 1 - rise(0.26, 0.35, Math.max(px, py) + grain * 0.03);
  const rust = rise(0.1, 0.5, patch + cloud * 0.6 + age * 0.4 - raised * 0.14);
  const light = 0.9 + cloud * 0.12 + patch * 0.13 + grain * 0.15 + raised * 0.14;
  return [base[0] * light * (1 + rust * 0.14), base[1] * light * (1 + rust * 0.04), base[2] * light * (1 - rust * 0.18), 0.34 + raised * 0.4 + grain * 0.12 + patch * 0.08];
};
