/** More kinds of natural ground: other grass, moss, needles, clay, other snow, ice, lava, a ploughed field and a beach with shells. */
import type { Pixel } from "../../../kit/draw.ts";
import { bladeAt, bladeBed } from "./blades.ts";
import { meadow as short } from "./grown.ts";
import { once, stoneAt, stoneBed } from "./laid.ts";
import { chips } from "./loose.ts";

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
export const clay: Pixel = (x, y, noise, [r, g, b]) => {
  const bend = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 }) * 70;
  const slab = noise.cells(x + bend, y - bend, 6, 7);
  const torn = smooth(0.05, 0.3, noise.fbm(x + 300, y, { across: 8, up: 8, octaves: 3 }));
  const rough = noise.fbm(x, y, { across: 34, up: 34, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 80, up: 80, octaves: 3 });
  const line = noise.cells(x + bend * 0.5 + rough * 9, y + rough * 9, 9, 9);
  const crack = (1 - smooth(0.012, 0.05, line.edge)) * smooth(0, 0.3, noise.fbm(x, y + 700, { across: 5, up: 5, octaves: 2 }));
  const lump = smooth(0, 0.5, slab.edge) * 0.16 + (slab.id - 0.5) * 0.12;
  const light = 1 + (slab.id - 0.5) * 0.08 + torn * rough * 0.18 + grain * 0.04 - crack * 0.24;
  return [r * light, g * light * (1 - torn * 0.02), b * light * (1 - torn * 0.05), 0.46 + lump + rough * (0.05 + torn * 0.24) + grain * 0.02 - crack * 0.3];
};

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
export const meltingSnow: Pixel = (x, y, noise, [r, g, b]) => {
  const broad = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const holes = noise.fbm(x + 100, y + 40, { across: 13, up: 13, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const thick = 0.24 + broad * 0.62 + holes * 0.5;
  const cover = smooth(-0.015, 0.03, thick);
  const soil = 0.42 + holes * 0.1 + grain * 0.06;
  const light = 0.95 + smooth(0, 0.35, thick) * 0.05 + holes * 0.03 + grain * 0.035;
  const mix = (snow: number, wet: number) => wet + (snow - wet) * cover;
  return [mix(r * light, 196 * soil), mix(g * light, 178 * soil), mix(b * light * 1.005, 158 * soil), 0.2 + holes * 0.06 + grain * 0.03 + cover * (0.2 + Math.min(Math.max(thick, 0), 0.7) * 0.6)];
};

/** Ice on still water: smooth and dark, with white cracks, frozen bubbles, and a breath of snow. */
export const ice: Pixel = (x, y, noise, [r, g, b]) => {
  const deep = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 80, up: 80, octaves: 3 });
  const [bx, by] = [noise.fbm(x, y, { across: 6, up: 6, octaves: 4 }) * 50, noise.fbm(x + 500, y, { across: 6, up: 6, octaves: 4 }) * 50];
  const wide = noise.cells(x + bx, y + by, 3, 3);
  const fine = noise.cells(x + by, y + bx + 200, 8, 8);
  const crack = (1 - smooth(0.004, 0.022, wide.edge)) * 0.8;
  const veil = smooth(0.14, 0.01, wide.edge) * 0.25 * (0.5 + deep);
  const hair = (1 - smooth(0.003, 0.02, fine.edge)) * 0.3 * smooth(-0.1, 0.25, deep);
  const bubble = noise.cells(x, y, 40, 40);
  const round = bubble.id > 0.9 ? smooth(0.35, 0.7, bubble.edge) * 0.2 : 0;
  const snow = smooth(0.12, 0.4, noise.fbm(x + 800, y + 300, { across: 5, up: 4, octaves: 5 })) * 0.55;
  const white = Math.min(crack + veil + hair + round + snow, 1);
  const light = 0.93 + deep * 0.12 + grain * 0.025 + (wide.id - 0.5) * 0.06;
  const to = (value: number, bright: number) => value * light + (bright - value * light) * white * 0.75;
  return [to(r, 226), to(g, 234), to(b, 240), 0.5 + deep * 0.06 + (wide.id - 0.5) * 0.12 + snow * 0.22 + grain * 0.03 - crack * 0.2];
};

/** Cooled lava: the skin was pushed together into ropes while it was soft, and then broke into plates. `glow` lights the cracks. */
export const lava: Pixel = (x, y, noise, [r, g, b], vars) => {
  const [bx, by] = [noise.fbm(x, y, { across: 5, up: 5, octaves: 4 }) * 60, noise.fbm(x + 400, y, { across: 5, up: 5, octaves: 4 }) * 60];
  const plate = noise.cells(x + bx, y + by, 5, 5);
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 4 });
  const pore = noise.cells(x, y, 90, 90);
  const flow = noise.fbm(x + plate.id * 700, y + plate.id * 300, { across: 3, up: 3, octaves: 3 });
  const rope = 1 - Math.abs(Math.sin((flow * 9 + plate.id * 5) * Math.PI));
  const folded = smooth(0.3, 0.75, plate.id);
  const wide = 0.02 + 0.05 * smooth(-0.3, 0.4, flow);
  const open = 1 - smooth(wide * 0.4, wide * 1.7, plate.edge);
  const pit = pore.id > 0.75 ? smooth(0.2, 0.6, pore.edge) : 0;
  const light = 0.95 + (plate.id - 0.5) * 0.16 + (1 - rope) * folded * 0.12 + grain * 0.12 - pit * 0.1 - open * 0.25;
  const height = 0.6 + (plate.id - 0.5) * 0.14 + (1 - rope * rope) * folded * 0.2 + grain * 0.07 - pit * 0.04 - open * 0.5;
  const hot = Number(vars.glow ?? 0) * (1 - smooth(wide * 0.6, wide * 3.4, plate.edge)) * (0.75 + grain * 0.5);
  const to = (value: number, warm: number) => value * light + (warm - value * light) * Math.min(hot, 1);
  return [to(r, 226), to(g, 106), to(b, 44), height];
};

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
