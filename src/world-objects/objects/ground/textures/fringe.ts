/**
 * The loose edge of a kind of ground, for a strip along its border: dense near one side, where it lies on ground of its
 * own kind, and only single blades, stones or crumbs at the other. The strip has holes where the height is 0. Eight strips lie over each other in one picture.
 */
import { UNITS, type Pixel } from "../../../kit/draw.ts";
import type { Noise } from "../../../kit/noise.ts";
import { bladeAt } from "./blades.ts";
import { forestFloor, grass, meadow, rock } from "./grown.ts";
import { stoneAt, type Body } from "./laid.ts";
import { chips, gravel, pack, pebbles, snow } from "./loose.ts";
import { ash, cracked, earth, mud } from "./soil.ts";

export const STRIPS = 8;
const WIDE = UNITS / STRIPS;

/** How much of the ground is covered so far out, 1 to 0. A picture has its first row at the top, so out is up. `y` is the place of a pixel or of the whole body that it shows. */
function coverAt(y: number, at: number, noise: Noise, x: number): number {
  const off = ((at - y + UNITS * 1.5) % UNITS) - UNITS / 2;
  const out = 1 - Math.min(Math.max((y % WIDE) + off, 0), WIDE) / WIDE;
  const clouds = noise.fbm(x, at, { across: 22, up: 22, octaves: 3 });
  const start = Math.min(out / 0.26, 1);
  return (1.35 - out * 1.55 + clouds * 0.75) * start * start;
}

const HOLE: [number, number, number, number] = [0, 0, 0, 0];
const shown = ([r, g, b, height]: [number, number, number, number], isThere: boolean): [number, number, number, number] => [r, g, b, isThere ? 0.3 + height * 0.7 : HOLE[3]];
/** A whole blade or stone is there or not. */
const hasBody = (body: (Body & { id: number }) | null, x: number, y: number, noise: Noise) => body !== null && coverAt(y, body.y, noise, x) > 0.1 + body.id * 0.8;

export const grassFringe: Pixel = (x, y, noise, base, vars) => {
  const point = grass(x, y, noise, base, vars);
  return shown(point, hasBody(bladeAt(meadow(), x, y).blade, x, y, noise));
};
export const gravelFringe: Pixel = (x, y, noise, base, vars) => {
  const point = gravel(x, y, noise, base, vars);
  return shown(point, hasBody(stoneAt(chips(), x, y, 0).stone, x, y, noise));
};
export const pebbleFringe: Pixel = (x, y, noise, base, vars) => {
  const point = pebbles(x, y, noise, base, vars);
  return shown(point, hasBody(stoneAt(pack(), x, y, 0).stone, x, y, noise));
};

/** Fine ground thins out in small uneven spots. */
const crumbled = (x: number, y: number, noise: Noise, height: number) => coverAt(y, y, noise, x) + noise.fbm(x, y, { across: 70, up: 70, octaves: 4 }) * 0.5 + (height - 0.5) * 0.5 > 0.5;
export const earthFringe: Pixel = (x, y, noise, base, vars) => {
  const point = earth(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
export const mudFringe: Pixel = (x, y, noise, base, vars) => {
  const point = mud(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
export const sandFringe: Pixel = (x, y, noise, base) => {
  // Thin sand has no ripples.
  const soft = noise.fbm(x, y, { across: 18, up: 18, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 3 });
  const light = 1 + soft * 0.05 + grain * 0.055;
  return shown([base[0] * light, base[1] * light, base[2] * light, 0.5 + soft * 0.22 + grain * 0.05], crumbled(x, y, noise, 0.5));
};
export const leafFringe: Pixel = (x, y, noise, base, vars) => {
  const point = forestFloor(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
export const crackedFringe: Pixel = (x, y, noise, base, vars) => {
  const point = cracked(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
export const rockFringe: Pixel = (x, y, noise, base, vars) => {
  const point = rock(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
export const snowFringe: Pixel = (x, y, noise, base, vars) => {
  const point = snow(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
export const ashFringe: Pixel = (x, y, noise, base, vars) => {
  const point = ash(x, y, noise, base, vars);
  return shown(point, crumbled(x, y, noise, point[3]));
};
