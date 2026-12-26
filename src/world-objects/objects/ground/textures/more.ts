/** More kinds of natural ground: other grass, moss, needles, clay, other snow, ice, lava, a ploughed field and a beach with shells. */
import type { Pixel } from "../../../kit/draw.ts";
import { bladeAt, bladeBed } from "./blades.ts";
import { meadow as short } from "./grown.ts";
import { once, stoneAt, stoneBed } from "./laid.ts";
import { chips } from "./loose.ts";
import { drawing, noise, num, type Num, when } from "../../../kit/drawing.ts";

const TURN = Math.PI * 2;
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

const tall = once(() => bladeBed({ tufts: 760, perTuft: 24, wide: 34, length: [34, 72], half: [1.5, 2.6], bend: 13, order: 0.72, seed: 31 }));
const clover = once(() => stoneBed({ sizes: [{ from: 6, to: 9, tries: 1500 }], broken: 0, crowded: 0.3, seed: 33 }));
/** Long grass that wind and rain laid down, with round leaves of clover in patches. */
export const meadow: Pixel = (x, y, noise, [r, g, b]) => {
  const patch = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 60, up: 60, octaves: 3 });
  const herbs = smooth(0.08, 0.2, noise.fbm(x + 600, y + 200, { across: 5, up: 5, octaves: 2 }));
  const leaf = herbs > 0 ? stoneAt(clover(), x, y, grain * 0.1) : null;
  const inside = leaf?.stone ? leaf.inside : 0;
  const { height, along, blade } = bladeAt(tall(), x, y);
  if (inside > 0 && 0.55 * herbs > height * 0.8) {
    const light = 0.9 + smooth(0, 0.4, inside) * 0.08 + (leaf!.stone!.id - 0.5) * 0.12;
    return [r * light * 0.9, g * light * 0.99, b * light * 0.96, 0.5 + leaf!.height * 0.12];
  }
  if (!blade) return [r * (0.8 + grain * 0.05), g * (0.76 + grain * 0.05), b * 0.76, 0.16 + grain * 0.04];
  const dry = blade.id > 0.9 ? 0.24 : 0;
  const light = 0.84 + along * 0.17 + (blade.id - 0.5) * 0.12 + (blade.tuft - 0.5) * 0.12 + patch * 0.08;
  const warm = (blade.tuft - 0.5) * 0.12 + patch * 0.1 + dry;
  return [r * light * (1 + warm), g * light * (1 + warm * 0.2), b * light * (1 + warm * 0.3), 0.3 + height * 0.6];
};

/** Grass after a dry summer: pale stalks that lie anyhow, and bare soil between the tufts. */
export const dryGrass: Pixel = (x, y, noise, [r, g, b]) => {
  const patch = noise.fbm(x + 90, y, { across: 5, up: 5, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 64, up: 64, octaves: 4 });
  const stalk = bladeAt(tall(), y, x);
  const { height, along, blade } = stalk.blade ? stalk : bladeAt(short(), x, y);
  if (!blade || height < 0.2 + patch * 0.3) return [r * (0.74 + grain * 0.08), g * (0.7 + grain * 0.08), b * (0.68 + grain * 0.07), 0.16 + grain * 0.06];
  const green = blade.tuft > 0.8 ? 0.07 : 0;
  const light = 0.88 + along * 0.13 + (blade.id - 0.5) * 0.14 + (blade.tuft - 0.5) * 0.08 + patch * 0.06;
  return [r * light * (1 - green), g * light * (1 + green * 0.3), b * light * (1 - green), 0.28 + height * 0.56];
};

const pads = once(() => stoneBed({ sizes: [{ from: 60, to: 96, tries: 260 }, { from: 34, to: 58, tries: 900 }, { from: 16, to: 32, tries: 3000 }], broken: 0, crowded: 0.42, seed: 41 }));
/** Moss: soft round cushions that touch, each one made of thousands of tiny shoots. */
export const moss: Pixel = (x, y, noise, [r, g, b]) => {
  const bend = noise.fbm(x, y, { across: 20, up: 20, octaves: 3 });
  const shoots = noise.fbm(x, y, { across: 150, up: 150, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const { height, inside, stone } = stoneAt(pads(), x, y, bend * 0.22);
  const dome = stone ? height : 0;
  const tip = smooth(0, 0.6, inside);
  const own = stone ? stone.id - 0.5 : 0;
  const light = 0.84 + tip * 0.15 + own * 0.1 + patch * 0.07 + shoots * 0.09;
  const warm = tip * 0.05 + own * 0.08 + patch * 0.05;
  return [r * light * (1 + warm), g * light * (1 + warm * 0.25), b * light * (1 - warm * 0.5), 0.16 + dome * 0.62 + bend * 0.1 + shoots * 0.06];
};

const fir = once(() => bladeBed({ tufts: 2600, perTuft: 11, wide: 30, length: [18, 40], half: [0.7, 1.15], bend: 4, order: 0, seed: 51 }));
const bits = once(() => stoneBed({ sizes: [{ from: 9, to: 15, tries: 46 }, { from: 3, to: 6, tries: 700 }], broken: 0.5, crowded: 0, seed: 52 }));
/** The floor under firs and pines: brown needles in a thick layer, with flakes of bark. */
export const needles: Pixel = (x, y, noise, [r, g, b]) => {
  const heap = noise.fbm(x, y, { across: 9, up: 9, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 4 });
  const { height, along, blade } = bladeAt(fir(), x, y);
  const bed = 0.36 + heap * 0.3;
  const flake = stoneAt(bits(), x, y, grain * 0.3);
  if (flake.stone && flake.height > height) {
    const light = 0.72 + (flake.stone.id - 0.5) * 0.12 + grain * 0.08;
    return [r * light, g * light * 0.98, b * light * 0.96, bed + 0.06 + flake.height * 0.14];
  }
  if (!blade) return [r * (0.7 + grain * 0.08), g * (0.67 + grain * 0.08), b * (0.66 + grain * 0.07), bed - 0.06];
  const fresh = blade.id > 0.86 ? 0.12 : 0;
  const light = 0.86 + (blade.id - 0.5) * 0.18 + along * 0.05 + heap * 0.09 + height * 0.09;
  return [r * light * (1 + fresh), g * light * (1 + fresh * 0.6), b * light, bed + height * 0.18];
};

/** Heavy clay: smooth where it was pressed, torn where it stuck to something, with a few cracks from drying. */
export const clay = drawing(({ x, y, base: [r, g, b] }) => {
  const bend = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 }).times(70);
  const slab = noise.cells(x.plus(bend), y.minus(bend), 6, 7);
  const torn = noise.fbm(x.plus(300), y, { across: 8, up: 8, octaves: 3 }).soft(0.05, 0.3);
  const rough = noise.fbm(x, y, { across: 34, up: 34, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 80, up: 80, octaves: 3 });
  const line = noise.cells(x.plus(bend.times(0.5)).plus(rough.times(9)), y.plus(rough.times(9)), 9, 9);
  const crack = num(1).minus(line.edge.soft(0.012, 0.05)).times(noise.fbm(x, y.plus(700), { across: 5, up: 5, octaves: 2 }).soft(0, 0.3));
  const lump = slab.edge.soft(0, 0.5).times(0.16).plus(slab.id.minus(0.5).times(0.12));
  const light = slab.id.minus(0.5).times(0.08).plus(1).plus(torn.times(rough).times(0.18)).plus(grain.times(0.04)).minus(crack.times(0.24));
  return [r.times(light), g.times(light).times(num(1).minus(torn.times(0.02))), b.times(light).times(num(1).minus(torn.times(0.05))), lump.plus(0.46).plus(rough.times(torn.times(0.24).plus(0.05))).plus(grain.times(0.02)).minus(crack.times(0.3))];
});

const steps = once(() => stoneBed({ sizes: [{ from: 44, to: 62, tries: 240 }, { from: 24, to: 40, tries: 420 }], broken: 0.1, crowded: 0.3, seed: 61 }));
/** Snow that many feet went over: flat pressed hollows, broken rims, and a little dirt. */
export const troddenSnow: Pixel = (x, y, noise, [r, g, b]) => {
  const broad = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const crumbs = noise.fbm(x, y, { across: 36, up: 36, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const { inside, stone } = stoneAt(steps(), x, y, crumbs * 0.16);
  const pressed = stone ? smooth(0, 0.22, inside) * (0.5 + stone.id * 0.5) : 0;
  const rim = stone ? smooth(0.12, 0.02, inside) * 0.08 : 0;
  const light = 0.985 + broad * 0.03 + crumbs * 0.035 * (1 - pressed) + grain * 0.02 - pressed * 0.055;
  return [r * light * (1 - pressed * 0.025), g * light * (1 - pressed * 0.008), b * light, 0.62 + broad * 0.12 + rim + crumbs * 0.16 * (1 - pressed * 0.75) - pressed * 0.34 + grain * 0.03];
};

/** Old snow on wet soil. The sun eats round holes into it, and the last of it is grey and coarse. */
export const meltingSnow = drawing(({ x, y, base: [r, g, b] }) => {
  const broad = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const holes = noise.fbm(x.plus(100), y.plus(40), { across: 13, up: 13, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const thick = broad.times(0.62).plus(0.24).plus(holes.times(0.5));
  const cover = thick.soft(-0.015, 0.03);
  const soil = holes.times(0.1).plus(0.42).plus(grain.times(0.06));
  const light = thick.soft(0, 0.35).times(0.05).plus(0.95).plus(holes.times(0.03)).plus(grain.times(0.035));
  const mix = (snow: Num, wet: Num) => wet.plus(snow.minus(wet).times(cover));
  return [mix(r.times(light), soil.times(196)), mix(g.times(light), soil.times(178)), mix(b.times(light).times(1.005), soil.times(158)), holes.times(0.06).plus(0.2).plus(grain.times(0.03)).plus(cover.times(thick.clamp(0, 0.7).times(0.6).plus(0.2)))];
});

/** Ice on still water: smooth and dark, with white cracks, frozen bubbles, and a breath of snow. */
export const ice = drawing(({ x, y, base: [r, g, b] }) => {
  const deep = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 80, up: 80, octaves: 3 });
  const [bx, by] = [noise.fbm(x, y, { across: 6, up: 6, octaves: 4 }).times(50), noise.fbm(x.plus(500), y, { across: 6, up: 6, octaves: 4 }).times(50)];
  const wide = noise.cells(x.plus(bx), y.plus(by), 3, 3);
  const fine = noise.cells(x.plus(by), y.plus(bx).plus(200), 8, 8);
  const crack = num(1).minus(wide.edge.soft(0.004, 0.022)).times(0.8);
  const veil = wide.edge.soft(0.14, 0.01).times(0.25).times(deep.plus(0.5));
  const hair = num(1).minus(fine.edge.soft(0.003, 0.02)).times(0.3).times(deep.soft(-0.1, 0.25));
  const bubble = noise.cells(x, y, 40, 40);
  const round = when(bubble.id.above(0.9), bubble.edge.soft(0.35, 0.7).times(0.2), 0);
  const snow = noise.fbm(x.plus(800), y.plus(300), { across: 5, up: 4, octaves: 5 }).soft(0.12, 0.4).times(0.55);
  const white = crack.plus(veil).plus(hair).plus(round).plus(snow).min(1);
  const light = deep.times(0.12).plus(0.93).plus(grain.times(0.025)).plus(wide.id.minus(0.5).times(0.06));
  const to = (value: Num, bright: number) => value.times(light).plus(num(bright).minus(value.times(light)).times(white).times(0.75));
  return [to(r, 226), to(g, 234), to(b, 240), deep.times(0.06).plus(0.5).plus(wide.id.minus(0.5).times(0.12)).plus(snow.times(0.22)).plus(grain.times(0.03)).minus(crack.times(0.2))];
});

/** Cooled lava: the skin was pushed together into ropes while it was soft, and then broke into plates. `glow` lights the cracks. */
export const lava = drawing(({ x, y, base: [r, g, b], setting }) => {
  const [bx, by] = [noise.fbm(x, y, { across: 5, up: 5, octaves: 4 }).times(60), noise.fbm(x.plus(400), y, { across: 5, up: 5, octaves: 4 }).times(60)];
  const plate = noise.cells(x.plus(bx), y.plus(by), 5, 5);
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 4 });
  const pore = noise.cells(x, y, 90, 90);
  const flow = noise.fbm(x.plus(plate.id.times(700)), y.plus(plate.id.times(300)), { across: 3, up: 3, octaves: 3 });
  const rope = num(1).minus(flow.times(9).plus(plate.id.times(5)).times(Math.PI).sin().abs());
  const folded = plate.id.soft(0.3, 0.75);
  const wide = flow.soft(-0.3, 0.4).times(0.05).plus(0.02);
  const open = num(1).minus(plate.edge.soft(wide.times(0.4), wide.times(1.7)));
  const pit = when(pore.id.above(0.75), pore.edge.soft(0.2, 0.6), 0);
  const light = plate.id.minus(0.5).times(0.16).plus(0.95).plus(num(1).minus(rope).times(folded).times(0.12)).plus(grain.times(0.12)).minus(pit.times(0.1)).minus(open.times(0.25));
  const height = plate.id.minus(0.5).times(0.14).plus(0.6).plus(num(1).minus(rope.times(rope)).times(folded).times(0.2)).plus(grain.times(0.07)).minus(pit.times(0.04)).minus(open.times(0.5));
  const hot = setting("glow", 0).times(num(1).minus(plate.edge.soft(wide.times(0.6), wide.times(3.4)))).times(grain.times(0.5).plus(0.75));
  const to = (value: Num, warm: number) => value.times(light).plus(num(warm).minus(value.times(light)).times(hot.min(1)));
  return [to(r, 226), to(g, 106), to(b, 44), height];
});

const clods = once(() => stoneBed({ sizes: [{ from: 22, to: 38, tries: 420 }, { from: 11, to: 21, tries: 2600 }, { from: 5, to: 10, tries: 7000 }], broken: 0.62, crowded: 0.3, seed: 71 }));
/** Ridges of the plough across the tile. The mesh makes their form, see `waveOf` in kinds.ts. */
export const RIDGES = 3;
/** Ploughed soil: clods that broke, darker and damp down in the furrow, with some old straw. */
export const field: Pixel = (x, y, noise, [r, g, b]) => {
  const grain = noise.fbm(x, y, { across: 56, up: 56, octaves: 5 });
  const patch = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const top = 0.5 + 0.5 * Math.cos((x / 1024) * RIDGES * TURN);
  const { height, inside, stone } = stoneAt(clods(), x, y, grain * 0.3);
  const lump = stone ? height * smooth(0, 0.2, inside) : 0;
  const straw = bladeAt(short(), x, y);
  const isStraw = straw.blade !== null && straw.blade.tuft > 0.93 && straw.blade.id > 0.72 && straw.height > lump * 0.7;
  if (isStraw) return [r * 1.42, g * 1.38, b * 1.24, 0.34 + lump * 0.4 + 0.08];
  const light = 0.9 + top * 0.12 + (stone ? (stone.id - 0.5) * 0.1 : -0.05) + patch * 0.08 + grain * 0.09;
  return [r * light, g * light * (1 - (1 - top) * 0.015), b * light * (1 - (1 - top) * 0.03), 0.24 + lump * 0.56 + grain * 0.08 + patch * 0.06];
};

const wrap = (value: number) => value - Math.round(value / 1024) * 1024;
const shells = once(() => stoneBed({ sizes: [{ from: 13, to: 20, tries: 130 }, { from: 6, to: 12, tries: 420 }], broken: 0, crowded: 0, seed: 81 }));
/** The line where waves leave shells: coarse damp sand with ribbed shells and broken pieces of them. */
export const shellBeach: Pixel = (x, y, noise, [r, g, b]) => {
  const soft = noise.fbm(x, y, { across: 10, up: 12, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const bed = 0.36 + soft * 0.24 + grain * 0.05;
  const { height, inside, stone } = stoneAt(shells(), x, y, 0);
  if (stone) {
    // The ribs of a shell spread from its hinge.
    const [dx, dy] = [x - stone.x, y - stone.y];
    const [u, v] = [(wrap(dx) * stone.cos + wrap(dy) * stone.sin) / stone.a, (wrap(dy) * stone.cos - wrap(dx) * stone.sin) / stone.b];
    const rib = Math.cos(Math.atan2(v, u + 1.05) * 26);
    const ring = Math.cos(Math.hypot(u + 1.05, v) * 14);
    const light = 1.13 + rib * 0.045 + ring * 0.03 + (stone.id - 0.5) * 0.16;
    const warm = (stone.hue - 0.35) * 0.09;
    return [r * light * (1 + warm), g * light * (1 - warm * 0.3), b * light * (1.06 - warm), bed + 0.05 + height * smooth(0, 0.3, inside) * 0.34 + rib * 0.025];
  }
  const { stone: chip, height: high } = stoneAt(chips(), y, x, 0.25);
  const isChip = chip !== null && chip.id > 0.9;
  const light = 1 + soft * 0.08 + grain * 0.07 + (isChip ? 0.13 : 0);
  return [r * light, g * light, b * light, isChip ? bed + high * 0.1 : bed];
};
