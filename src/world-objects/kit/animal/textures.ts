/** What animals are covered with: short hair, long hair, horn, eyes and the leather on them. */
import type { Draw, Pixel } from "../draw.ts";
import { chance, Known } from "../known.ts";

const UNITS = 1024;
/** Tufts across and along the tile, one line for each layer. The layers lie over each other like the hair of a real coat. */
const TUFTS = [[190, 26], [236, 31], [290, 37]] as const;
const wrap = (value: number, period: number) => ((value % period) + period) % period;
const SHIFTS = TUFTS.map(([across, along], layer) => new Known(across, 1, 1, (column) => [chance(column, layer, 1) * along]));
const OWNS = TUFTS.map(([across, along], layer) => new Known(across, along, 1, (column, row) => [chance(column, row, layer + 5)]));

/**
 * Short hair as bodies, not as lines: each tuft is round, comes out from under the one before it, and ends in a point that
 * stands off a little. The light does the rest. `id` is a number for the tuft that lies on top.
 */
function tuftAt(x: number, y: number, lie: number): { height: number; id: number } {
  let [height, id] = [0, 0.5];
  for (let layer = 0; layer < TUFTS.length; layer++) {
    const [across, along] = TUFTS[layer]!;
    const [shifts, owns] = [SHIFTS[layer]!, OWNS[layer]!];
    const gx = ((x + lie * (0.75 + layer * 0.3)) / UNITS) * across;
    const column = wrap(Math.floor(gx), across);
    // The points lie towards the tail, and that is where a tile begins.
    const gy = (-y / UNITS) * along + shifts.values[shifts.at(column, 0)]!;
    const row = wrap(Math.floor(gy), along);
    const own = owns.values[owns.at(column, row)]!;
    const t = gy - Math.floor(gy);
    const side = (gx - Math.floor(gx) - 0.5 + (own - 0.5) * 0.25 * t) / (0.5 * (1 - 0.85 * t ** 2.5));
    const round = Math.sqrt(Math.max(1 - side * side, 0));
    const here = round * (0.3 + 0.55 * t + own * 0.15);
    if (here > height) [height, id] = [here, own];
  }
  return { height, id };
}

/** Short hair that lies along the body. Its form is in the height, its colour is nearly even, with dapples or spots when `mode` asks for them. */
export const coatPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const mode = Number(vars.mode);
  const amount = Number(vars.amount);
  const lie = noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }) * 26;
  const tone = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const swirl = noise.fbm(x, y, { across: 14, up: 9, octaves: 2 });
  const { height, id: own } = tuftAt(x, y, lie * 1.6 + swirl * 7);
  const hair = own - 0.5;
  const light = 0.98 + tone * 0.06 + swirl * 0.03 + hair * 0.05;
  let color: [number, number, number] = [r * light, g * light, b * light];
  const over = (part: number, to: readonly [number, number, number]) => {
    const t = Math.min(Math.max(part, 0), 1);
    color = [color[0] + (to[0] * light - color[0]) * t, color[1] + (to[1] * light - color[1]) * t, color[2] + (to[2] * light - color[2]) * t];
  };
  const bend = noise.fbm(x, y, { across: 9, up: 9, octaves: 3 });
  const strand = hair * 0.12 + swirl * 0.03;
  if (mode === 1) {
    // Dapples: pale rounds in a darker net.
    const { edge } = noise.cells(x + bend * 30, y + bend * 22, 14, 14);
    over((0.5 - edge + strand * 2 + tone * 0.25) * 1.05 * amount, [r * 0.66, g * 0.67, b * 0.69]);
  } else if (mode === 2) {
    const { edge, id } = noise.cells(x + bend * 26, y + bend * 30, 12, 12);
    const small = 0.44 + ((id * 7.3) % 1) * 0.26;
    if (id < 0.15 + amount * 0.8) over((edge - small + strand + bend * 0.1) * 9, [Number(vars.r), Number(vars.g), Number(vars.b)]);
  }
  return [color[0], color[1], color[2], 0.12 + height * 0.72 + tone * 0.05];
};

/** The long hair of mane and tail. */
export const hairPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const lie = noise.fbm(x, y, { across: 3, up: 2, octaves: 2 }) * 34;
  const lock = noise.fbm(x + lie, y, { across: 14, up: 2, octaves: 2 });
  const strand = noise.fbm(x + lie, y, { across: 64, up: 3, octaves: 3 });
  const tone = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 });
  const light = 0.98 + lock * 0.2 + strand * 0.34 + tone * 0.12;
  return [r * light + strand * 7, g * light + strand * 6, b * light + strand * 5, 0.5 + lock * 0.25 + strand * 0.45];
};

/**
 * Where the bundles of hair are on a tile of fur, in parts of it: three long ones, and beside them two columns of short ones. All hairs
 * have the same width there, so short fur does not need thinner ones.
 */
export const BUNDLES = { long: 3, width: 0.25, short: 0.125 } as const;
/** Hairs lie in layers. The upper ones are lighter, and have fewer and looser wisps. */
const WISPS = [6, 6, 5, 5, 4, 4, 3] as const;
const HAIRS = 11;

/** What does not change in a whole wisp. */
interface Wisp {
  layer: number;
  count: number;
  start: number;
  /** Where its longest hair ends. */
  reach: number;
  a: number;
  c: number;
  d: number;
  /** A number for each hair. The first and the last one swing out of the wisp. */
  ids: number[];
}
/** The wisps of a bundle that are still there at one height, and where they are. The same for all points of a row. */
interface WispRow {
  t: number;
  wisps: Wisp[];
  middles: Float64Array;
  halves: Float64Array;
  swings: Float64Array;
}
const wispsOf = (bundle: number, isLong: boolean): Wisp[] =>
  WISPS.flatMap((most, layer) => {
    const count = isLong ? most : Math.ceil(most * 0.6);
    return Array.from({ length: count }, (_, k) => {
      const [a, c, d] = [chance(bundle, layer, k), chance(k, bundle, layer + 9), chance(layer, k, bundle + 21)];
      const start = ((k + 0.5) / count - 0.5) * 0.8 + (a - 0.5) * 0.09;
      // The outer wisps are shorter, so the sides of a card never show as straight lines.
      const reach = (isLong ? 0.42 + 0.58 * c ** 0.8 : 0.32 + 0.68 * c) * (1 - 0.9 * start * start);
      return { layer, count, start, reach, a, c, d, ids: Array.from({ length: HAIRS + 2 }, (__, hair) => chance(hair - 1 + k * 17, layer + 3, bundle + 5)) };
    });
  });
const bundles: Wisp[][] = [];
const rows: WispRow[] = [];
function rowOf(bundle: number, t: number, isLong: boolean): WispRow {
  const known = rows[bundle];
  if (known !== undefined && known.t === t) return known;
  const wisps = (bundles[bundle] ??= wispsOf(bundle, isLong)).filter(({ reach }) => t / reach < 1);
  const [middles, halves, swings] = [new Float64Array(wisps.length), new Float64Array(wisps.length), new Float64Array(wisps.length)];
  for (const [i, { count, start, reach, a, d }] of wisps.entries()) {
    const half = (0.72 / count) * (1 - 0.72 * (t / reach) ** 1.4) * (0.8 + 0.4 * d);
    const middle = start * (1 - 0.3 * t * t) + (a - 0.5) * 0.3 * t * t + Math.sin(t * (4 + 5 * a) + d * 6.3) * 0.055 * Math.min(t * 2, 1);
    middles[i] = Math.min(Math.max(middle, half - 0.485), 0.485 - half);
    halves[i] = half;
    swings[i] = t * (4 + 4 * d) + a * 9;
  }
  return (rows[bundle] = { t, wisps, middles, halves, swings });
}

/**
 * Bundles of single hairs, with holes between them. Wisps of hairs start side by side, swing on their way, and draw together towards
 * their ends. Every hair ends at another length, so the end of the card is thin and ragged. The lowest layer closes the upper half.
 */
export const furPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const { long, width, short } = BUNDLES;
  const isLong = x / UNITS < long * width;
  const [wide, tall] = isLong ? [width, 1] : [short, short];
  const [column, down] = [Math.floor(x / UNITS / wide), Math.floor(y / UNITS / tall)];
  const bundle = column * 11 + down;
  const across = x / UNITS / wide - column - 0.5;
  const t = y / UNITS / tall - down;
  // A short bundle is half as wide, so it has half as many hairs.
  const hairs = isLong ? HAIRS : HAIRS - 2;
  const row = rowOf(bundle, t, isLong);
  let [height, own, wisp] = [0, 0.5, 0.5];
  for (let i = 0; i < row.wisps.length; i++) {
    const half = row.halves[i]!;
    const inside = (across - row.middles[i]!) / half;
    if (inside <= -1 || inside >= 1) continue;
    const { layer, reach, c, ids } = row.wisps[i]!;
    // Hairs of a wisp cross each other, and each layer in another way.
    const turn = (inside + 1) * 0.5 * hairs + Math.sin(row.swings[i]! + inside * 3.2) * 0.9;
    const hair = Math.floor(turn);
    const id = ids[hair + 1]!;
    const end = reach * (0.55 + 0.45 * id - Math.abs(inside) * 0.12);
    if (t >= end) continue;
    const thin = Math.min((end - t) / (0.5 * reach), 1) ** 0.75;
    const thick = (layer === 0 ? 0.56 : 0.47) * thin * (t < 0.4 ? 1 : 1 - (t - 0.4) * 0.35);
    const off = (turn - hair - 0.5) / thick;
    if (off <= -1 || off >= 1) continue;
    const here = 0.34 + layer * 0.065 + 0.22 * Math.sqrt(1 - off * off) * (0.75 + 0.25 * Math.sqrt(1 - inside * inside));
    const soft = here * Math.min((1 - Math.abs(off)) * 2.4, 1);
    if (soft > height) [height, own, wisp] = [soft, id, c];
  }
  const tone = noise.fbm(x, y, { across: 4, up: 3, octaves: 3 });
  const rising = Math.min(t / 0.75, 1);
  const light = (0.82 + 0.24 * rising * (2 - rising)) * (0.86 + 0.2 * height) * (1 + (own - 0.5) * 0.3 + (wisp - 0.5) * 0.14 + tone * 0.08);
  // The ends are bleached by the sun: lighter, and a little more yellow.
  const pale = Math.max(t - 0.35, 0) * (0.3 + 0.9 * own * own);
  return [r * light + pale * 26, g * light + pale * 22, b * light + pale * 13, height];
};

export const nothing: Draw = () => {};

/** Hoof horn: fine tubes from the coronet down, and rings of growth across them. */
export const hornPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const wave = noise.fbm(x, y, { across: 4, up: 4, octaves: 2 });
  const ring = noise.fbm(x, y + wave * 18, { across: 2, up: 22, octaves: 2 });
  const tubes = noise.fbm(x + wave * 10, y, { across: 90, up: 14, octaves: 3 });
  const light = 1 + wave * 0.16 + ring * 0.08 + tubes * 0.3;
  return [r * light, g * light, b * light * 0.98, 0.5 + ring * 0.18 + tubes * 0.28 + wave * 0.1];
};

/** A dark eye: brown towards the edge, with very fine fibres. */
export const eyePixel: Pixel = (x, y, noise, [r, g, b]) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 70, up: 60, octaves: 3 });
  return [r + cloud * 9 + fine * 7, g + cloud * 6 + fine * 5, b + cloud * 4 + fine * 4, 0.5 + cloud * 0.1 + fine * 0.1];
};

/** Saddle leather: small uneven pores, creases, and darker where it is handled. */
export const leatherPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const tone = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const crease = noise.ridged(x, y, { across: 9, up: 7, octaves: 3 });
  const worn = noise.fbm(x, y, { across: 14, up: 12, octaves: 3 });
  const { edge, id } = noise.cells(x + tone * 12, y, 90, 90);
  const fine = noise.fbm(x, y, { across: 60, up: 60, octaves: 3 });
  const pore = Math.min(edge * 2.4, 1);
  const light = 0.93 + tone * 0.22 + worn * 0.26 + fine * 0.16 + (id - 0.5) * 0.06 + pore * 0.08 - crease * crease * 0.08;
  return [r * light, g * light, b * light, 0.35 + pore * 0.25 + fine * 0.12 + tone * 0.12 - crease * crease * 0.1];
};
