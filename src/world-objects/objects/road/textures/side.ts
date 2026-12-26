import type { Pixel } from "../../../kit/draw.ts";
import { asphaltPixel, cobblePixel, pavingPixel } from "./ground.ts";
import { drawing, noise, num, type Num, when } from "../../../kit/drawing.ts";

const rise = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
const chance = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Kerb stones of cast concrete, one metre long. The joints stand across the kerb. */
export const kerbPixel = drawing(({ x, y, base, setting }) => {
  const age = setting("age");
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 15, up: 15, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const pore = noise.cells(x, y, 90, 90);
  const pit = when(pore.id.above(0.72), num(1).minus(pore.edge.soft(0.08, 0.42)), 0);
  const wander = noise.fbm(x, y, { across: 30, up: 30, octaves: 3 }).times(3);
  const away = y.min(num(1024).minus(y)).plus(wander);
  const joint = num(1).minus(away.soft(3, 8));
  const rim = num(1).minus(away.soft(8, 34));
  const grime = patch.times(0.7).plus(cloud.times(0.6)).max(0).times(age.times(0.3).plus(0.15));
  const light = cloud.times(0.1).plus(0.98).plus(patch.times(0.12)).plus(grain.times(0.12)).minus(pit.times(0.1)).minus(joint.times(0.18)).minus(rim.times(0.05)).minus(grime.times(0.5));
  return [base[0].times(light), base[1].times(light).times(num(1).minus(grime.times(0.05))), base[2].times(light).times(num(1).minus(grime.times(0.14))), patch.times(0.1).plus(0.64).plus(grain.times(0.14)).plus(cloud.times(0.06)).minus(pit.times(0.18)).minus(joint.times(0.1)).minus(rim.times(0.08))];
});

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
export const earthPixel = drawing(({ x, y, base, setting }) => {
  const grass = setting("grass");
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 11, up: 11, octaves: 5 });
  const clod = noise.fbm(x, y, { across: 48, up: 48, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 160, up: 160, octaves: 3 });
  const push = noise.fbm(x, y, { across: 36, up: 36, octaves: 3 }).times(16);
  const blades = noise.ridged(x.plus(push), y.plus(push.times(0.6)), { across: 88, up: 46, octaves: 3 });
  const cover = patch.times(0.8).plus(cloud.times(0.45)).plus(clod.times(0.25)).plus(grass.minus(0.4).times(0.95)).soft(-0.1, 0.16);
  const pebble = noise.cells(x.plus(push.times(0.4)), y, 70, 70);
  const stone = when(pebble.id.above(0.86), pebble.edge.soft(0.08, 0.4).times(num(1).minus(cover)), 0);
  const soil = cloud.times(0.14).plus(0.95).plus(clod.times(0.24)).plus(grain.times(0.14)).plus(stone.times(0.24));
  const green = blades.times(0.42).plus(0.72).plus(patch.times(0.16)).plus(cloud.times(0.14)).plus(grain.times(0.12));
  const own: [Num, Num, Num] = ([setting("r"), setting("g"), setting("b")] as [Num, Num, Num]);
  const at = (i: 0 | 1 | 2, warm: Num) => base[i]!.times(soil).times(warm).times(num(1).minus(cover)).plus(own[i]!.times(green).times(cover));
  return [at(0, num(1)), at(1, num(0.99)), at(2, stone.times(0.1).plus(0.95)), clod.times(0.22).times(num(1).minus(cover)).plus(0.34).plus(grain.times(0.1)).plus(stone.times(0.24)).plus(cover.times(blades.times(0.34).plus(0.08))).plus(patch.times(0.1))];
});

/** Cast iron with small raised squares, rusty in the corners. */
export const ironPixel = drawing(({ x, y, base, setting }) => {
  const age = setting("age");
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 14, up: 14, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 100, up: 100, octaves: 3 });
  const size = 1024 / 10;
  const [px, py] = [x.rest(size).plus(size).rest(size).over(size).minus(0.5).abs(), y.rest(size).plus(size).rest(size).over(size).minus(0.5).abs()];
  const raised = num(1).minus(px.max(py).plus(grain.times(0.03)).soft(0.26, 0.35));
  const rust = patch.plus(cloud.times(0.6)).plus(age.times(0.4)).minus(raised.times(0.14)).soft(0.1, 0.5);
  const light = cloud.times(0.12).plus(0.9).plus(patch.times(0.13)).plus(grain.times(0.15)).plus(raised.times(0.14));
  return [base[0].times(light).times(rust.times(0.14).plus(1)), base[1].times(light).times(rust.times(0.04).plus(1)), base[2].times(light).times(num(1).minus(rust.times(0.18))), raised.times(0.4).plus(0.34).plus(grain.times(0.12)).plus(patch.times(0.08))];
});
