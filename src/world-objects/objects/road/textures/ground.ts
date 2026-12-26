import type { Draw, Pixel } from "../../../kit/draw.ts";
import { drawing, noise, num, type Num, when } from "../../../kit/drawing.ts";

const rise = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
type Colour = readonly [number, number, number];
const shade = ([r, g, b]: Colour, light: number, warm = 0): Colour => [r * light * (1 + warm * 0.5), g * light, b * light * (1 - warm)];
const shadeDrawn = ([r, g, b]: readonly [Num, Num, Num], light: Num, warm: Num): [Num, Num, Num] => [r.times(light).times(warm.times(0.5).plus(1)), g.times(light), b.times(light).times(num(1).minus(warm))];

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
export const asphaltPixel = drawing(({ x, y, base, setting }) => {
  const [age, cracks] = [setting("age"), setting("cracks")];
  const cloud = noise.fbm(x, y, { across: 3, up: 2, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 14, up: 11, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const stone = noise.cells(x.plus(grain.times(2)), y, 230, 230);
  const top = stone.edge.soft(0.05, 0.4).times(stone.id.times(0.65).plus(0.35));
  const pale = when(stone.id.above(0.86), age.times(0.16).plus(0.2), 0);
  const bend = noise.fbm(x, y, { across: 20, up: 20, octaves: 4 }).times(26);
  const web = noise.cells(x.plus(bend), y.minus(bend), 11, 9);
  const open = cracks.times(noise.fbm(x, y, { across: 4, up: 3, octaves: 3 }).plus(cracks.times(0.34)).minus(0.2).soft(0.02, 0.14));
  const crack = open.times(num(1).minus(web.edge.soft(0.006, 0.03)));
  const light = cloud.times(0.13).plus(0.94).plus(patch.times(0.11)).plus(grain.times(0.13)).plus(top.minus(0.3).times(0.17)).plus(pale).minus(crack.times(0.3));
  const [r, g, b] = shadeDrawn(base, light, cloud.times(0.03).plus(0.03));
  return [r, g, b, top.times(0.24).plus(0.45).plus(grain.times(0.14)).plus(patch.times(0.1)).plus(cloud.times(0.05)).minus(crack.times(0.26))];
});

/** Cast slabs with a brushed face and a filled joint around each one. */
export const concretePixel = drawing(({ x, y, base, setting }) => {
  const [age, cracks] = [setting("age"), setting("cracks")];
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 17, up: 13, octaves: 4 });
  const brush = noise.fbm(x, y, { across: 10, up: 190, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const pore = noise.cells(x, y, 120, 120);
  const pit = when(pore.id.above(0.8), num(1).minus(pore.edge.soft(0.1, 0.5)), 0);
  const wander = noise.fbm(x, y, { across: 40, up: 40, octaves: 3 }).times(2.4);
  const away = x.min(num(1024).minus(x)).min(y.min(num(1024).minus(y))).plus(wander);
  const joint = num(1).minus(away.soft(2.4, 5));
  const rim = num(1).minus(away.soft(5, 26));
  const bend = noise.fbm(x, y, { across: 14, up: 14, octaves: 4 }).times(34);
  const web = noise.cells(x.plus(bend), y.minus(bend), 5, 4);
  const crack = cracks.times(num(1).minus(web.edge.soft(0.004, 0.014))).times(cloud.plus(cracks.times(0.3)).minus(0.1).soft(-0.1, 0.1));
  const light = cloud.times(age.times(0.09).plus(0.08)).plus(0.97).plus(patch.times(age.times(0.08).plus(0.07))).plus(brush.times(0.07)).plus(grain.times(0.1)).minus(pit.times(0.08)).minus(joint.times(0.26)).minus(rim.times(age).times(0.09)).minus(crack.times(0.4));
  const [r, g, b] = shadeDrawn(base, light, patch.times(0.04).plus(0.02).plus(joint.times(0.05)));
  return [r, g, b, brush.times(0.1).plus(0.62).plus(grain.times(0.12)).plus(patch.times(0.08)).plus(cloud.times(0.05)).minus(pit.times(0.12)).minus(joint.times(0.18)).minus(crack.times(0.26))];
});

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
export const gravelPixel = drawing(({ x, y, base, setting }) => {
  const age = setting("age");
  const cloud = noise.fbm(x, y, { across: 3, up: 2, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 12, up: 9, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const push = noise.fbm(x, y, { across: 60, up: 60, octaves: 2 }).times(7);
  const large = noise.cells(x.plus(push), y.minus(push), 58, 58);
  const small = noise.cells(x.minus(push), y.plus(push), 130, 130);
  const isLarge = large.id.above(num(0.62).minus(patch.times(0.3)));
  const big = when(isLarge, large.edge.soft(0.04, 0.42), 0);
  const little = small.edge.soft(0.04, 0.4).times(small.id.times(0.6).plus(0.4));
  const own = when(big.above(0.15), large.id.minus(0.6).times(0.75).plus(0.84).plus(big.times(0.12)), small.id.times(0.3).times(little).plus(0.74).plus(little.times(0.08)));
  const light = own.plus(cloud.times(0.12)).plus(patch.times(0.1)).plus(grain.times(0.15)).minus(age.times(0.03));
  const [r, g, b] = shadeDrawn(base, light, when(big.above(0.15), large.id, small.id).minus(0.5).times(0.12).plus(0.03));
  return [r, g, b, big.times(0.62).max(little.times(0.3)).plus(0.22).plus(grain.times(0.12)).plus(patch.times(0.06))];
});

/** Trodden earth: hard and pale where it is dry, with small stones in it and fine cracks. */
export const dirtPixel = drawing(({ x, y, base, setting }) => {
  const cracks = setting("cracks");
  const cloud = noise.fbm(x, y, { across: 3, up: 2, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 13, up: 8, octaves: 5 });
  const clod = noise.fbm(x, y, { across: 45, up: 38, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const push = noise.fbm(x, y, { across: 50, up: 50, octaves: 2 }).times(8);
  const pebble = noise.cells(x.plus(push), y.minus(push), 64, 64);
  const isStone = when(pebble.id.above(0.87), pebble.edge.soft(0.08, 0.4), 0);
  const web = noise.cells(x.plus(patch.times(30)), y.minus(patch.times(30)), 22, 20);
  const crack = cracks.times(0.8).times(num(1).minus(web.edge.soft(0.01, 0.05))).times(cloud.soft(0, 0.2));
  const light = cloud.times(0.17).plus(0.96).plus(patch.times(0.17)).plus(clod.times(0.16)).plus(grain.times(0.14)).plus(isStone.times(0.24)).minus(crack.times(0.3));
  const [r, g, b] = shadeDrawn(base, light, patch.times(0.08).plus(0.03).minus(isStone.times(0.12)));
  return [r, g, b, patch.times(0.16).plus(0.42).plus(clod.times(0.24)).plus(grain.times(0.12)).plus(isStone.times(0.24)).minus(crack.times(0.25))];
});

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
