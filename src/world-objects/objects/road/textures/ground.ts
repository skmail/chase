import type { Draw, Pixel } from "../../../kit/draw.ts";

const rise = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
type Colour = readonly [number, number, number];
const shade = ([r, g, b]: Colour, light: number, warm = 0): Colour => [r * light * (1 + warm * 0.5), g * light, b * light * (1 - warm)];

export const GROUNDS = ["asphalt", "concrete", "cobbles", "paving", "gravel", "dirt"] as const;
export type GroundName = (typeof GROUNDS)[number];
/** Side of one drawing in metres, and the height of its relief. */
export const GROUND_SIZES: Record<GroundName, { metres: number; reliefDepth: number }> = {
  asphalt: { metres: 3, reliefDepth: 0.006 },
  concrete: { metres: 3, reliefDepth: 0.006 },
  cobbles: { metres: 1.8, reliefDepth: 0.03 },
  paving: { metres: 2, reliefDepth: 0.012 },
  gravel: { metres: 2, reliefDepth: 0.02 },
  dirt: { metres: 3, reliefDepth: 0.018 },
};

/** Stones in tar. The wheels have worn the tar off their tops, and age opens fine cracks. */
export const asphaltPixel: Pixel = (x, y, noise, base, vars) => {
  const [age, cracks] = [Number(vars.age), Number(vars.cracks)];
  const cloud = noise.fbm(x, y, { across: 3, up: 2, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 14, up: 11, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const stone = noise.cells(x + grain * 2, y, 230, 230);
  const top = rise(0.05, 0.4, stone.edge) * (0.35 + 0.65 * stone.id);
  const pale = stone.id > 0.86 ? 0.2 + age * 0.16 : 0;
  const bend = noise.fbm(x, y, { across: 20, up: 20, octaves: 4 }) * 26;
  const web = noise.cells(x + bend, y - bend, 11, 9);
  const open = cracks * rise(0.02, 0.14, noise.fbm(x, y, { across: 4, up: 3, octaves: 3 }) + cracks * 0.34 - 0.2);
  const crack = open * (1 - rise(0.006, 0.03, web.edge));
  const light = 0.94 + cloud * 0.13 + patch * 0.11 + grain * 0.13 + (top - 0.3) * 0.17 + pale - crack * 0.3;
  const [r, g, b] = shade(base, light, 0.03 + cloud * 0.03);
  return [r, g, b, 0.45 + top * 0.24 + grain * 0.14 + patch * 0.1 + cloud * 0.05 - crack * 0.26];
};

/** Cast slabs with a brushed face and a filled joint around each one. */
export const concretePixel: Pixel = (x, y, noise, base, vars) => {
  const [age, cracks] = [Number(vars.age), Number(vars.cracks)];
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 17, up: 13, octaves: 4 });
  const brush = noise.fbm(x, y, { across: 10, up: 190, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const pore = noise.cells(x, y, 120, 120);
  const pit = pore.id > 0.8 ? 1 - rise(0.1, 0.5, pore.edge) : 0;
  const wander = noise.fbm(x, y, { across: 40, up: 40, octaves: 3 }) * 2.4;
  const away = Math.min(Math.min(x, 1024 - x), Math.min(y, 1024 - y)) + wander;
  const joint = 1 - rise(2.4, 5, away);
  const rim = 1 - rise(5, 26, away);
  const bend = noise.fbm(x, y, { across: 14, up: 14, octaves: 4 }) * 34;
  const web = noise.cells(x + bend, y - bend, 5, 4);
  const crack = cracks * (1 - rise(0.004, 0.014, web.edge)) * rise(-0.1, 0.1, cloud + cracks * 0.3 - 0.1);
  const light = 0.97 + cloud * (0.08 + age * 0.09) + patch * (0.07 + age * 0.08) + brush * 0.07 + grain * 0.1 - pit * 0.08 - joint * 0.26 - rim * age * 0.09 - crack * 0.4;
  const [r, g, b] = shade(base, light, 0.02 + patch * 0.04 + joint * 0.05);
  return [r, g, b, 0.62 + brush * 0.1 + grain * 0.12 + patch * 0.08 + cloud * 0.05 - pit * 0.12 - joint * 0.18 - crack * 0.26];
};

const chance = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const wrapped = (value: number, count: number) => ((value % count) + count) % count;

/**
 * Cut stones in rows across the road, with sand in the joints. `round` is how far traffic has worn their edges, 0 to 1.
 * Each stone has its own length, tone and height, and its sides stay straight.
 */
const stones = (courses: number, across: number, round: number): Pixel => (x, y, noise, base, vars) => {
  const age = Number(vars.age);
  const [px, py] = [wrapped(x / 1024, 1) * across, wrapped(y / 1024, 1) * courses];
  const row = Math.floor(py);
  // Joints between the stones of a row. Each one is moved a little from its even place.
  const start = px + chance(row, 3) * across;
  const joint = (k: number) => k + (chance(wrapped(k, across), row + 11) - 0.5) * 0.42;
  let cell = Math.floor(start);
  if (start < joint(cell)) cell -= 1;
  else if (start >= joint(cell + 1)) cell += 1;
  const id = chance(wrapped(cell, across) + 5, row + 2);
  const [wide, high] = [1024 / across, 1024 / courses];
  const chip = noise.fbm(x, y, { across: 46, up: 46, octaves: 4 });
  const [left, right] = [(start - joint(cell)) * wide, (joint(cell + 1) - start) * wide];
  const slip = (chance(cell, row + 7) - 0.5) * high * 0.05;
  const [low, top] = [(py - row) * high + slip, (row + 1 - py) * high - slip];
  // Rounded corners: the distance to the rim of a stone, measured around them.
  const soft = high * (0.1 + round * 0.16);
  const gap = high * (0.035 + round * 0.035);
  const [dx, dy] = [Math.max(soft + gap - Math.min(left, right), 0), Math.max(soft + gap - Math.min(low, top), 0)];
  const inside = soft - Math.hypot(dx, dy) + chip * high * 0.05;
  const face = rise(-high * 0.01, high * 0.035, inside);
  const dome = rise(0, high * (0.12 + round * 0.3), Math.min(left, right, low, top) - gap * 0.6);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const [ox, oy] = [x + id * 700, y + chance(row, cell) * 700];
  const grain = noise.fbm(ox, oy, { across: 110, up: 110, octaves: 4 });
  const speck = noise.fbm(ox, oy, { across: 30, up: 30, octaves: 3 });
  const sand = noise.fbm(x, y, { across: 170, up: 170, octaves: 3 });
  const light = 0.86 + (id - 0.5) * 0.24 + grain * 0.2 + speck * 0.14 + cloud * 0.11 + dome * 0.09;
  const filled = 0.88 + sand * 0.24 + cloud * 0.12 - age * 0.08;
  const tilt = ((low / high - 0.5) * (id - 0.5) + (left / (left + right) - 0.5) * (chance(cell, row) - 0.5)) * 0.2;
  const [r, g, b] = shade(base, light * face + filled * (1 - face), (id - 0.5) * 0.1 + (1 - face) * 0.1);
  return [r, g, b, (0.52 + dome * 0.22 + (id - 0.5) * 0.09 + tilt + speck * 0.08) * face + (0.47 + sand * 0.07) * (1 - face) + grain * 0.07];
};
export const cobblePixel = stones(16, 14, 1);
export const pavingPixel = stones(8, 5, 0.2);

/** Loose stones of many sizes, pressed into sand. */
export const gravelPixel: Pixel = (x, y, noise, base, vars) => {
  const age = Number(vars.age);
  const cloud = noise.fbm(x, y, { across: 3, up: 2, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 12, up: 9, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const push = noise.fbm(x, y, { across: 60, up: 60, octaves: 2 }) * 7;
  const large = noise.cells(x + push, y - push, 58, 58);
  const small = noise.cells(x - push, y + push, 130, 130);
  const isLarge = large.id > 0.62 - patch * 0.3;
  const big = isLarge ? rise(0.04, 0.42, large.edge) : 0;
  const little = rise(0.04, 0.4, small.edge) * (0.4 + small.id * 0.6);
  const own = big > 0.15 ? 0.84 + (large.id - 0.6) * 0.75 + big * 0.12 : 0.74 + small.id * 0.3 * little + little * 0.08;
  const light = own + cloud * 0.12 + patch * 0.1 + grain * 0.15 - age * 0.03;
  const [r, g, b] = shade(base, light, 0.03 + ((big > 0.15 ? large.id : small.id) - 0.5) * 0.12);
  return [r, g, b, 0.22 + Math.max(big * 0.62, little * 0.3) + grain * 0.12 + patch * 0.06];
};

/** Trodden earth: hard and pale where it is dry, with small stones in it and fine cracks. */
export const dirtPixel: Pixel = (x, y, noise, base, vars) => {
  const cracks = Number(vars.cracks);
  const cloud = noise.fbm(x, y, { across: 3, up: 2, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 13, up: 8, octaves: 5 });
  const clod = noise.fbm(x, y, { across: 45, up: 38, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const push = noise.fbm(x, y, { across: 50, up: 50, octaves: 2 }) * 8;
  const pebble = noise.cells(x + push, y - push, 64, 64);
  const isStone = pebble.id > 0.87 ? rise(0.08, 0.4, pebble.edge) : 0;
  const web = noise.cells(x + patch * 30, y - patch * 30, 22, 20);
  const crack = cracks * 0.8 * (1 - rise(0.01, 0.05, web.edge)) * rise(0, 0.2, cloud);
  const light = 0.96 + cloud * 0.17 + patch * 0.17 + clod * 0.16 + grain * 0.14 + isStone * 0.24 - crack * 0.3;
  const [r, g, b] = shade(base, light, 0.03 + patch * 0.08 - isStone * 0.12);
  return [r, g, b, 0.42 + patch * 0.16 + clod * 0.24 + grain * 0.12 + isStone * 0.24 - crack * 0.25];
};

export const GROUND_PIXELS: Record<GroundName, Pixel> = { asphalt: asphaltPixel, concrete: concretePixel, cobbles: cobblePixel, paving: pavingPixel, gravel: gravelPixel, dirt: dirtPixel };

/** Paint on the road. It lies on the tops of the stones and wears off there first, in flakes. The road shows through. */
const painted = (under: Pixel): Pixel => (x, y, noise, base, vars) => {
  const wear = Number(vars.paintWear);
  const road: Colour = [Number(vars.r), Number(vars.g), Number(vars.b)];
  const [r, g, b, height] = under(x, y, noise, road, vars);
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const flake = noise.fbm(x, y, { across: 34, up: 30, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const gone = rise(0.86 - wear * 0.86, 1.02 - wear * 0.72, 0.42 + flake * 0.75 + cloud * 0.42 + (height - 0.5) * 0.5 + grain * 0.12);
  const thin = 1 - gone * (0.55 + wear * 0.4);
  const light = 0.95 + cloud * 0.07 + flake * 0.07 + grain * 0.09 + (height - 0.5) * 0.16 - wear * 0.07;
  return [base[0] * light * thin + r * (1 - thin), base[1] * light * thin + g * (1 - thin), base[2] * light * 0.985 * thin + b * (1 - thin), height * 0.8 + 0.12 * thin + grain * 0.04];
};
export const PAINT_PIXELS: Record<GroundName, Pixel> = {
  asphalt: painted(asphaltPixel), concrete: painted(concretePixel), cobbles: painted(cobblePixel), paving: painted(pavingPixel), gravel: painted(gravelPixel), dirt: painted(dirtPixel),
};

export const nothing: Draw = () => {};
