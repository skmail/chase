/** The colours that a style has. A colour of the object goes to the paint, clay or wool that comes nearest, so an object has few clear colours that fit together. */
type Three = [number, number, number];

/** What colours of real things mean. Each palette below has its own colour for each of them. */
const MEANT = {
  black: "#17171a", iron: "#46474b", steel: "#8c9096", stone: "#9a9384", white: "#ecebe6", dark: "#4a3020", wood: "#8a5a33", pale: "#b98a58",
  straw: "#ab8d58", brass: "#b8923c", yellow: "#e0b030", orange: "#c8742e", red: "#a5352c", pink: "#d98a94", skin: "#d9a583", purple: "#6f4f8f",
  blue: "#3a5f95", sky: "#7fa8c8", teal: "#2f7f7a", leaf: "#54792f", deep: "#2c4a26",
} as const;
type Meant = keyof typeof MEANT;
type Row = Record<Meant, string>;

const ROWS = {
  /** Modelling clay out of the box. */
  clay: {
    black: "#3f3f4c", iron: "#5d6880", steel: "#9fb0c2", stone: "#d3c8b8", white: "#f7f0e2", dark: "#8c4b2e", wood: "#c97a44", pale: "#e6a868",
    straw: "#f0bd4c", brass: "#f0b030", yellow: "#f7c93c", orange: "#ef8636", red: "#dd473c", pink: "#f291a8", skin: "#f3b791", purple: "#9067b8",
    blue: "#3f82cc", sky: "#86c0ea", teal: "#3aa898", leaf: "#74b646", deep: "#46893c",
  },
  /** The full colours of drawn films. Iron stays grey. */
  drawn: {
    black: "#35353f", iron: "#565b67", steel: "#a5aeb8", stone: "#cfc3b0", white: "#f6f0e3", dark: "#7e4a30", wood: "#c27a3e", pale: "#e0a864",
    straw: "#ecbb52", brass: "#edb034", yellow: "#f6c93f", orange: "#ec8535", red: "#d8463a", pink: "#f08fa4", skin: "#f3b98f", purple: "#8a64b2",
    blue: "#3d7cc4", sky: "#84bde6", teal: "#38a294", leaf: "#6fae42", deep: "#43843a",
  },
  /** The paints of a toy workshop. Wood stays wood. */
  toy: {
    black: "#39404f", iron: "#2f609c", steel: "#4b8cc4", stone: "#f2e6d0", white: "#f6eedd", dark: "#a8662f", wood: "#dca662", pale: "#e6bb80",
    straw: "#efb42f", brass: "#efb42f", yellow: "#f2bd33", orange: "#e57c2c", red: "#cf3b2e", pink: "#e8858a", skin: "#ecc198", purple: "#7b5aa0",
    blue: "#2f609c", sky: "#6faad4", teal: "#2f9288", leaf: "#4f9f48", deep: "#2f7a42",
  },
  /** Wool, a little grey. */
  felt: {
    black: "#454350", iron: "#66758c", steel: "#a0afbe", stone: "#dcd0bc", white: "#f2ebdd", dark: "#85543c", wood: "#bb7f50", pale: "#d7a676",
    straw: "#dcaa50", brass: "#d9a441", yellow: "#e8bd55", orange: "#d9803f", red: "#c24d46", pink: "#e09aa4", skin: "#ebb995", purple: "#8a6ea6",
    blue: "#4f7cab", sky: "#94b9d2", teal: "#4d9a90", leaf: "#7fa450", deep: "#527b48",
  },
  /** Printed card. */
  paper: {
    black: "#454a5c", iron: "#5f7490", steel: "#a5bacb", stone: "#eadfca", white: "#fbf7ec", dark: "#a4623f", wood: "#d9955a", pale: "#ecbd86",
    straw: "#f3cb62", brass: "#f0bd48", yellow: "#f8d04e", orange: "#f0914a", red: "#e0594d", pink: "#f5a3b2", skin: "#f6c6a4", purple: "#9a7cc0",
    blue: "#4a8cc9", sky: "#98cdec", teal: "#4db3a6", leaf: "#86bf58", deep: "#559a55",
  },
  /** Sweets. */
  pastel: {
    black: "#9195b4", iron: "#a7b7d2", steel: "#c2d4ea", stone: "#ddd2ec", white: "#fff9ee", dark: "#dba38e", wood: "#f3bd9a", pale: "#fad7b4",
    straw: "#fbe39c", brass: "#fbdc88", yellow: "#fde58c", orange: "#ffc08c", red: "#f7a39f", pink: "#fbbccb", skin: "#ffd8c2", purple: "#cbb5ee",
    blue: "#a4c8f4", sky: "#c0e2fa", teal: "#9cdeda", leaf: "#a6e0b4", deep: "#84cda6",
  },
} satisfies Record<string, Row>;

export interface Palette {
  /** Without one, colours stay, and only `floor` counts. */
  row?: keyof typeof ROWS;
  /** How much stays of the difference between two tones of one colour. */
  keep: number;
  /** From 0.03, where a colour jumps to the next paint, to 0.2, where it flows. */
  soft: number;
  /** The lightness of black, 0 to 1. Three tones of light need room on dark things too. */
  floor?: number;
}

const toLab = ([r, g, b]: Three): Three => {
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt) as Three;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const toRgb = ([light, a, b]: Three): Three => {
  const [l, m, s] = [light + 0.3963377774 * a + 0.2158037573 * b, light - 0.1055613458 * a - 0.0638541728 * b, light - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3) as Three;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((x) => Math.max(x, 0)) as Three;
};
const labOf = (hex: string): Three => toLab([1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2) as Three);
/** Hue counts also on dull colours: straw and stone are far apart. */
const placeOf = ([light, a, b]: Three): Three => {
  const chroma = Math.hypot(a, b);
  return [light * 0.55, (a / (chroma + 0.07)) * 0.6, (b / (chroma + 0.07)) * 0.6];
};

/** How far two linear colours lie apart. Hue counts most. */
export function apart(one: readonly number[], other: readonly number[]): number {
  const [a, b] = [placeOf(toLab(one as Three)), placeOf(toLab(other as Three))];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Steps for each channel of the table that remembers what was asked. */
const STEPS = 64;
export type Recolor = (color: ArrayLike<number>, out: Float32Array | number[]) => void;
const made = new Map<Palette, Recolor>();
/** Works on linear colours. */
export function recolorOf(palette: Palette): Recolor {
  const known = made.get(palette);
  if (known) return known;
  const { row, keep, soft, floor = 0 } = palette;
  const swatches = row ? (Object.keys(MEANT) as Meant[]).map((name) => ({ from: labOf(MEANT[name]), place: placeOf(labOf(MEANT[name])), to: labOf(ROWS[row][name]) })) : [];
  const change = (color: Three): Three => {
    let lab = toLab(color);
    if (swatches.length > 0) {
      const place = placeOf(lab);
      const far = swatches.map((one) => (one.place[0] - place[0]) ** 2 + (one.place[1] - place[1]) ** 2 + (one.place[2] - place[2]) ** 2);
      const least = Math.min(...far);
      let sum = 0;
      const mixed: Three = [0, 0, 0];
      swatches.forEach(({ from, to }, i) => {
        const weight = Math.exp((least - far[i]!) / soft ** 2);
        sum += weight;
        mixed[0] += weight * (to[0] + (lab[0] - from[0]) * keep);
        mixed[1] += weight * to[1];
        mixed[2] += weight * to[2];
      });
      lab = mixed.map((x) => x / sum) as Three;
    }
    // Black gets a cool tone when it becomes lighter.
    const lifted = Math.sqrt(lab[0] ** 2 + (floor * Math.max(1 - lab[0], 0)) ** 2);
    const cool = (lifted - lab[0]) * 0.12;
    return toRgb([lifted, lab[1], lab[2] - cool]);
  };
  const table = new Float32Array(STEPS ** 3 * 3).fill(-1);
  const recolor: Recolor = (color, out) => {
    // It runs for each point of a picture, so it makes no lists.
    const r = Math.min(Math.round(Math.sqrt(Math.max(color[0]!, 0)) * (STEPS - 1)), STEPS - 1);
    const g = Math.min(Math.round(Math.sqrt(Math.max(color[1]!, 0)) * (STEPS - 1)), STEPS - 1);
    const b = Math.min(Math.round(Math.sqrt(Math.max(color[2]!, 0)) * (STEPS - 1)), STEPS - 1);
    const at = ((r * STEPS + g) * STEPS + b) * 3;
    if (table[at]! < 0) table.set(change([r, g, b].map((x) => (x / (STEPS - 1)) ** 2) as Three), at);
    out[0] = table[at]!;
    out[1] = table[at + 1]!;
    out[2] = table[at + 2]!;
  };
  made.set(palette, recolor);
  return recolor;
}
