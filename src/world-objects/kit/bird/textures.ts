/** Feathers as bodies: a round end, a shaft in the middle, and barbs that run out from it. Laid in rows on the skin, or cut out for a card. */
import type { Pixel } from "../draw.ts";
import { chance, Known } from "../known.ts";
import type { Rgb } from "./feathers.ts";
import { drawing, noise, num } from "../drawing.ts";

const UNITS = 1024;
/** One tile in metres, for the skin and for the cards. */
export const FEATHER_TILE = 0.2;
/** Where the drawings are on the tile of cards, in parts of it: two long flight feathers, and beside them 4 by 4 short ones. The last row is down. */
export const CELLS = { flight: 0.2, flights: 2, wide: 0.15, tall: 0.25, columns: 4, rows: 3 } as const;

const wrap = (value: number, period: number) => ((value % period) + period) % period;
const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const soft = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

interface Vane {
  /** 0 is a hole. */
  height: number;
  /** 0 in the middle, 1 at the rim. */
  rim: number;
  shaft: number;
  barb: number;
}
const HOLE: Vane = { height: 0, rim: 1, shaft: 0, barb: 0 };

/** One feather: `a` goes from -1 to 1 across it, and `t` from its root to its end. */
function vaneAt(a: number, t: number, id: number, { round, barbs, loose, off, frays = 1 }: { round: number; barbs: number; loose: number; off: number; /** How far the rim falls apart into single barbs. */ frays?: number }): Vane {
  if (t <= 0 || t >= 1) return HOLE;
  const bend = off + (chance(id, 1, 2) - 0.5) * 0.12 * t;
  const across = a - bend;
  const side = Math.abs(across) / (1 + (across > 0 ? -bend : bend));
  const end = t < round ? 1 : Math.sqrt(Math.max(1 - ((t - round) / (0.985 - round)) ** 2, 0));
  const wide = (0.24 + 0.7 * soft(0.02, 0.3, t)) * end;
  // Barbs go out and towards the end, a little bent.
  const way = t * barbs - side ** 1.3 * barbs * 0.2 + (across > 0 ? 0.37 : 0);
  const bundle = Math.floor(way / 5 + chance(id, across > 0 ? 1 : 2, 7) * 3);
  const split = chance(bundle, id, across > 0 ? 3 : 4);
  const fray = 1 - 0.07 * chance(Math.floor(way), id, 5) - (split < 0.2 ? 0.16 : 0.05) * split;
  const reach = wide * fray;
  const shaft = clamp(1 - Math.abs(across) / (0.045 * (1.2 - t * 0.8)));
  if (side > reach && shaft === 0) return HOLE;
  const line = Math.abs(way - Math.floor(way) - 0.5) * 2;
  const open = loose * soft(0.42, 0.05, t) + frays * (0.85 * soft(0.6, 1, side / Math.max(reach, 0.01)) + 0.6 * soft(0.8, 1, t));
  if (shaft === 0 && line > 1.12 - open * 0.8) return HOLE;
  const height = 0.42 + 0.2 * (1 - side * side) + (1 - line) * 0.2 + shaft * 0.24;
  return { height, rim: clamp(side / Math.max(wide, 0.01)), shaft, barb: line };
}

/** Soft down: thin threads that swing out from the root. */
function downAt(a: number, t: number, id: number): number {
  let height = 0;
  for (let k = 0; k < 34; k++) {
    const [p, q] = [chance(id, k, 3), chance(k, id, 8)];
    const end = 0.55 + 0.43 * q;
    if (t > end) continue;
    const middle = (p - 0.5) * 0.7 + (p - 0.5) * 1.2 * t + Math.sin(t * (3 + 4 * q) + k) * 0.1 * t;
    const thick = 0.052 * (1 - 0.75 * (t / end) ** 2);
    const far = Math.abs(a - middle) / thick;
    if (far < 1) height = Math.max(height, (0.4 + 0.5 * q) * Math.min((1 - far) * 2, 1));
  }
  return height;
}

/** Pattern: 1 speckled, 2 barred, 3 laced. `long` is 1 on a flight feather. */
function markOf(mode: number, amount: number, { t, a, id, long }: Spot, rim: number): number {
  if (mode === 1) return chance(id, 6, 1) < 0.25 + amount * 0.6 ? soft(0.86 - amount * 0.16, 0.92, t) * soft(0.9, 0.5, Math.abs(a) + (chance(id, 2, 9) - 0.5) * 0.4) : 0;
  if (mode === 2) {
    const wave = t * (long ? 9 : 3.6) + chance(id, 4, 4) * 0.25 - Math.abs(a) * 0.12;
    return amount * soft(0.36, 0.5, Math.abs(wave - Math.floor(wave) - 0.5) * 2 - 0.05);
  }
  if (mode === 3) return amount * Math.max(soft(0.6, 0.8, rim) * soft(0.2, 0.5, t), soft(0.84, 0.9, t));
  return 0;
}

/** A point on a feather: along it, across it, which feather, and if it is a long one. */
interface Spot {
  t: number;
  a: number;
  id: number;
  long: 0 | 1;
}
function paint(base: Rgb, vars: Readonly<Record<string, number | string>>, vane: Vane, { t, a, id, long }: Spot, tone: number): Rgb {
  const mark = markOf(Number(vars.mode), Number(vars.amount), { t, a, id, long }, vane.rim);
  const own = (chance(id, 9, 9) - 0.5) * 0.1;
  const light = 0.94 + own + tone * 0.1 + (1 - vane.barb) * 0.08 + vane.shaft * 0.1 + soft(0.45, 1, t) * 0.12 - soft(0.55, 0.95, vane.rim) * 0.07 - soft(0.35, 0, t) * 0.12;
  const over = [Number(vars.r), Number(vars.g), Number(vars.b)];
  return base.map((value, i) => (value + (over[i]! - value) * mark) * light) as unknown as Rgb;
}

/** Beside a coat that is only drawn, the barbs of a card must be as faint as those of the drawing. */
const faint = (vane: Vane): Vane => (vane.height > 0 ? { ...vane, height: vane.height - (1 - vane.barb) * 0.14, barb: 1 - (1 - vane.barb) * 0.4 } : vane);

/** Cards: every feather with holes between its barbs. */
export const featherPixel: Pixel = (x, y, noise, base, vars) => {
  const [u, v] = [x / UNITS, y / UNITS];
  const tone = noise.fbm(x, y, { across: 7, up: 7, octaves: 3 });
  const isHunter = Number(vars.plain ?? 0) > 0.5;
  const frays = isHunter ? 0.12 : 0.35;
  const { flight, flights, wide, tall, rows } = CELLS;
  if (u < flight * flights) {
    const column = Math.floor(u / flight);
    const a = (u / flight - column - 0.5) * 2.04;
    const vane = faint(vaneAt(a, v, column + 40, { round: 0.86, barbs: 190, loose: 0.2, off: column === 0 ? -0.3 : -0.06, frays }));
    return [...paint(base, vars, vane, { t: v, a, id: column + 40, long: 1 }, tone), vane.height];
  }
  const [column, row] = [Math.floor((u - flight * flights) / wide), Math.floor(v / tall)];
  const id = column * 7 + row * 31 + 3;
  const a = ((u - flight * flights) / wide - column - 0.5) * 2.04;
  const t = v / tall - row;
  if (row >= rows) {
    const height = downAt(a, t, id);
    const light = 0.93 + 0.1 * t + height * 0.1 + tone * 0.08;
    return [base[0] * light, base[1] * light, base[2] * light, height];
  }
  const isPlain = isHunter && row === rows - 1;
  const vane = faint(vaneAt(a, t, id, { round: 0.6, barbs: 62, loose: isPlain ? 0 : 0.75 * frays, off: 0, frays: isPlain ? 0 : frays }));
  return [...paint(base, isPlain ? { ...vars, mode: 0 } : vars, vane, { t, a, id, long: 0 }, tone), vane.height];
};

/** Laid feathers across the tile and rows along it: an even number, because every second row sits in the gaps of the one before it. */
export const LAID = [12, 14] as const;
/** How many rows long a feather is, half its width in columns, and how much of it is its round end. */
const [LONG, HALF, END] = [2.9, 0.7, 1];
const WAVES = 58;
const cast = (value: number) => 1 - soft(1, 1.75, value);

/** A feather of the coat under a point, the shade that others throw on it, and its number. */
interface Leaf {
  /** From the shaft (0) to the edge (1), and which side. */
  a: number;
  /** Rows to its end. */
  left: number;
  /** 1 at its outline. */
  rim: number;
  shade: number;
  id: number;
}
const numberOf = (column: number, row: number) => column * 13 + row * 5 + 2;
/** Of each feather: how far it reaches out of its row, how much it leans, how far it is moved, and half its width. */
const FEATHERS = new Known(LAID[0], LAID[1], 4, (column, row) => {
  const id = numberOf(column, row);
  return [chance(column, row, 6) * 0.75, (chance(id, 3, 3) - 0.5) * 0.2, (chance(id, 5, 8) - 0.5) * 0.18, HALF * (0.9 + 0.24 * chance(id, 7, 1))];
});
/** Which neighbour lies on top, for the columns of a tile and a few beside it. */
const BESIDE = 4;
const TURNS = new Known(LAID[0] + BESIDE * 2, LAID[1], 1, (column, row) => [chance(column - BESIDE, row, 1)]);
const [RIGHT_FIRST, LEFT_FIRST] = [[0, 1, -1], [0, -1, 1]] as const;
/** The feather on top at a place, in columns and rows. The one that ends first lies over the others. */
function leafAt(gx: number, gy: number): Leaf {
  const [across, along] = LAID;
  let shade = 0;
  let last: Leaf = { a: 0, left: LONG, rim: 0, shade: 0, id: 0 };
  for (let back = 3; back >= 0; back--) {
    const line = Math.floor(gy) - back;
    const row = wrap(line, along);
    const x = gx + (row % 2) * 0.5;
    const near = Math.floor(x);
    const steps = TURNS.values[TURNS.at(near + BESIDE, row)]! > 0.5 ? RIGHT_FIRST : LEFT_FIRST;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]!;
      const column = wrap(near + step, across);
      const at = FEATHERS.at(column, row);
      const left = line + LONG + FEATHERS.values[at]! - gy;
      if (left > LONG + 0.6) continue;
      const lean = FEATHERS.values[at + 1]! * (LONG - left);
      const a = (x - near - step - 0.5 - FEATHERS.values[at + 2]! - lean) / FEATHERS.values[at + 3]!;
      const rim = left >= END ? Math.abs(a) : Math.hypot(a, (END - left) / END);
      last = { a, left, rim, shade, id: numberOf(column, row) };
      if (rim < 1) return last;
      // Light comes from the head, so the shade lies under the end and hardly beside it.
      shade = Math.max(shade, cast(rim) * (0.3 + 0.7 * soft(END, 0.1, left)));
    }
  }
  return last;
}

/** The pattern of one feather of the coat. On a water bird a dark middle frays out into a pale rim, on a hen the rim is dark. */
function markOn({ a, left, rim, id }: Leaf, gy: number, { mode, amount, isFrayed }: { mode: number; amount: number; isFrayed: boolean }, thread: number): number {
  if (mode === 1) return chance(id, 6, 1) < 0.25 + amount * 0.6 ? soft(0.42, 0.26, left + thread * 0.08) * soft(0.85, 0.5, Math.abs(a) + (chance(id, 2, 9) - 0.5) * 0.3) : 0;
  if (mode === 2) {
    // The bars of neighbours meet, so they run across the whole bird.
    const wave = gy + chance(id, 4, 4) * 0.22 - Math.abs(a) * 0.14 + thread * 0.05;
    return amount * soft(0.36, 0.62, Math.abs(wave - Math.floor(wave) - 0.5) * 2);
  }
  if (mode !== 3) return 0;
  if (isFrayed) return amount * soft(0.95, 0.35, rim + thread * 0.7) * soft(LONG, 1.6, left) * (0.35 + 0.65 * chance(id, 2, 5));
  return amount * soft(0.74, 0.86, rim + thread * 0.05) * soft(LONG, 1.2, left);
}

/** The coat of feathers as it lies on the skin. `waves` are fine lines across the feathers of a water bird, whose coat is also smoother. `down` 1 is the coat of a chick. */
export const plumagePixel: Pixel = (x, y, noise, base, vars) => {
  const tone = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const swing = noise.fbm(x, y, { across: 6, up: 6, octaves: 2 });
  if (Number(vars.down) > 0.5) {
    const lie = swing * 40;
    const thread = noise.fbm(x + lie, y, { across: 110, up: 16, octaves: 2 });
    const tuft = noise.fbm(x + lie, y, { across: 26, up: 12, octaves: 2 });
    const light = 0.97 + tone * 0.08 + tuft * 0.14 + thread * 0.16;
    return [base[0] * light, base[1] * light, base[2] * light, 0.5 + tuft * 0.3 + thread * 0.3];
  }
  const waves = Number(vars.waves ?? 0);
  const thread = noise.fbm(x, y, { across: 150, up: 60, octaves: 2 });
  const leaf = leafAt((x / UNITS) * LAID[0] + swing * 0.3 + thread * 0.025, (y / UNITS) * LAID[1] + thread * 0.06);
  const { a, left, rim, shade, id } = leaf;
  const firm = waves > 0 ? 0.55 : 1;
  const side = Math.abs(a);
  const own = chance(id, 9, 9) - 0.5;
  // Barbs run out from the shaft and towards the end.
  const barb = Math.sin((left + side ** 1.2 * 0.5 + own) * 11 * Math.PI * 2) * soft(0.02, 0.2, side) * soft(1, 0.85, rim);
  const shaft = soft(0.06, 0.02, side) * soft(0.12, 0.5, left);
  const root = soft(0.7, 1.9, left);
  const wave = waves > 0 ? Math.sin(((y / UNITS) * WAVES + swing * 2.4 + side * side * 0.5) * Math.PI * 2) * waves : 0;
  const mark = markOn(leaf, (y / UNITS) * LAID[1], { mode: Number(vars.mode), amount: Number(vars.amount), isFrayed: waves > 0 }, thread);
  const over = [Number(vars.r), Number(vars.g), Number(vars.b)];
  const light = (1.02 + tone * 0.06 + firm * (own * 0.13 + soft(0.9, 0.1, left) * 0.05 - root * 0.07 + shaft * 0.15 + barb * 0.055) + thread * 0.09 + wave * 0.12) * (1 - 0.32 * firm * shade);
  const height = 0.62 - (left / LONG) * 0.34 * firm + (1 - Math.min(rim, 1) ** 4) * 0.12 * firm + shaft * 0.1 + barb * 0.05 + thread * 0.08;
  return [...(base.map((value, i) => (value + (over[i]! - value) * mark) * light) as unknown as Rgb), height];
};

/** Comb, wattles and bare face: small soft warts, close together, with fine folds. */
export const fleshPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const bend = noise.fbm(x, y, { across: 20, up: 20, octaves: 2 });
  const { edge } = noise.cells(x.plus(bend.times(14)), y.plus(bend.times(14)), 64, 64);
  const fine = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const wart = edge.times(1.7).min(1);
  // Folds run around the face, close together and never straight.
  const fold = noise.fbm(x.plus(bend.times(30)), y.plus(bend.times(18)), { across: 13, up: 24, octaves: 3 }).abs().soft(0.16, 0);
  const light = tone.times(0.16).plus(0.92).plus(wart.times(0.12)).plus(fine.times(0.12)).minus(fold.times(0.12));
  return [r.times(light), g.times(light).times(num(1).minus(fold.times(0.1))), b.times(light).times(num(1).minus(fold.times(0.08))), wart.times(0.32).plus(0.36).plus(fine.times(0.14)).plus(bend.times(0.1)).minus(fold.times(0.17))];
});

/** The skin of a leg: small flat scales with fine lines between them. The large plates are in the form. */
export const scalePixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const { edge, id } = noise.cells(x.plus(tone.times(14)), y, 40, 40);
  const fine = noise.fbm(x, y, { across: 80, up: 70, octaves: 3 });
  const plate = edge.times(3.2).min(1);
  const light = tone.times(0.14).plus(0.84).plus(plate.times(0.16)).plus(id.minus(0.5).times(0.07)).plus(fine.times(0.14));
  return [r.times(light), g.times(light), b.times(light).times(plate.times(0.06).plus(0.94)), plate.times(0.42).plus(0.25).plus(fine.times(0.14))];
});

/** Horn: smooth, with faint lines where it grew, and paler and darker layers along it. */
export const hornPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 3, octaves: 3 });
  const line = noise.fbm(x, y, { across: 5, up: 60, octaves: 2 });
  const fibre = noise.fbm(x, y, { across: 90, up: 7, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 70, up: 70, octaves: 3 });
  const light = cloud.times(0.045).plus(0.99).plus(line.times(0.012)).plus(fibre.times(0.012)).plus(fine.times(0.012));
  return [r.times(light), g.times(light.plus(cloud.times(0.02))), b.times(light), line.times(0.05).plus(0.5).plus(fibre.times(0.03)).plus(fine.times(0.03))];
});

/** Cere and lips: waxy skin, soft and calm, with shallow folds. */
export const cerePixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const fold = noise.fbm(x, y, { across: 16, up: 24, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 70, up: 70, octaves: 3 });
  const light = tone.times(0.07).plus(0.98).plus(fold.times(0.05)).plus(fine.times(0.03));
  return [r.times(light), g.times(light.plus(tone.times(0.03))), b.times(light), fold.times(0.22).plus(0.5).plus(fine.times(0.08)).plus(tone.times(0.08))];
});

/** The foot of a bird of prey: small round pads that lie close, each a little raised, without lines between them. The plates are in the form. */
export const padPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const bend = noise.fbm(x, y, { across: 12, up: 12, octaves: 2 });
  const { edge, id } = noise.cells(x.plus(bend.times(16)), y.plus(tone.times(10)), 44, 56);
  const fine = noise.fbm(x, y, { across: 80, up: 70, octaves: 3 });
  const pad = edge.soft(0, 0.55);
  const light = tone.times(0.12).plus(0.93).plus(pad.times(0.055)).plus(id.minus(0.5).times(0.05)).plus(fine.times(0.06));
  return [r.times(light), g.times(light.minus(num(1).minus(pad).times(0.015))), b.times(light.minus(num(1).minus(pad).times(0.03))), pad.times(0.24).plus(0.3).plus(fine.times(0.06)).plus(tone.times(0.06))];
});
