/** Everything that makes one plant differ from another. All numbers are continuous, so any two plants can be mixed. */
export interface Genes {
  /** Metres. */
  height: number;
  spread: number;
  stems: number;
  /** Part of the height that is stem: 0 is a rosette on the ground. */
  stem: number;
  clear: number;
  girth: number;
  lean: number;
  crook: number;
  forks: number;
  weep: number;
  climb: number;
  leaves: number;
  /** Degrees around the stem from one leaf to the next. */
  turn: number;
  /** Degrees between the stem and a leaf. */
  angle: number;
  /** Turn of a leaf along its way: -1 hangs down, 1 climbs. */
  curve: number;
  /** Degrees that the blade hangs down from its stalk. */
  tilt: number;
  /** Leaf length as a part of the plant size, and stalk and width as a part of the leaf length. */
  leaf: number;
  leafWidth: number;
  stalk: number;
  /** Outline: widest place, point, width at the foot, lobes behind the foot. */
  widest: number;
  tip: number;
  foot: number;
  heart: number;
  lobes: number;
  fingers: number;
  holes: number;
  teeth: number;
  /** Pairs of leaflets. 0 is a single blade. */
  frond: number;
  fold: number;
  thick: number;
  stripes: number;
  bloom: number;
  cluster: number;
  spike: number;
  scape: number;
  nod: number;
  flowerSize: number;
  petals: number;
  petalWidth: number;
  bell: number;
  disc: number;
  fruit: number;
  fruitSize: number;
  fruitLong: number;
  age: number;
  thirst: number;
  season: number;
}
export interface Looks {
  foliage: string;
  bark: string;
  flower: string;
  middle: string;
  fruitColor: string;
}
export type Species = Genes & Looks;

const tomato: Species = {
  height: 0.9, spread: 0.6, stems: 1, stem: 0.86, clear: 0.12, girth: 0.011, lean: 0.12, crook: 0.4, forks: 2, weep: 0, climb: 0.9,
  leaves: 8, turn: 137, angle: 62, curve: -0.45, tilt: 8, leaf: 0.38, leafWidth: 1, stalk: 0.12,
  widest: 0.36, tip: 0.7, foot: 0.1, heart: 0.2, lobes: 0.3, fingers: 2, holes: 0, teeth: 0.6, frond: 2, fold: 0.25, thick: 0, stripes: 0,
  bloom: 3, cluster: 2, spike: 0.4, scape: 0.1, nod: 0.5, flowerSize: 0.034, petals: 5, petalWidth: 0.4, bell: 0.1, disc: 0.2,
  fruit: 7, fruitSize: 0.07, fruitLong: 0.9, age: 0.1, thirst: 0, season: 0.1,
  foliage: "#4d7a35", bark: "#6b8446", flower: "#e8c63c", middle: "#c99a2a", fruitColor: "#c43a24",
};
/** What a plant without flowers, fruit and stick has in common. */
const plain = { climb: 0, forks: 0, bloom: 0, fruit: 0, frond: 0, lobes: 0, teeth: 0, holes: 0, heart: 0, weep: 0, cluster: 1 };

export const SPECIES = {
  tomato,
  fern: {
    ...tomato, ...plain, height: 0.45, spread: 0.85, stems: 1, stem: 0.05, girth: 0.024, lean: 0, leaves: 14, angle: 52, curve: -0.62, tilt: 0,
    leaf: 0.85, leafWidth: 0.27, stalk: 0.14, widest: 0.3, tip: 0.5, foot: 0.5, frond: 13, fold: 0.1, foliage: "#5a8a3a", bark: "#6f6a3c", age: 0.12,
  },
  monstera: {
    ...tomato, ...plain, height: 0.85, spread: 0.95, stems: 3, stem: 0.22, clear: 0.2, girth: 0.02, lean: 0.4, leaves: 4, angle: 38, curve: -0.2, tilt: 52,
    leaf: 0.36, leafWidth: 1, stalk: 1.25, widest: 0.38, tip: 0.45, foot: 0, heart: 0.95, lobes: 0.55, fingers: 5, holes: 0.7, fold: 0.08, foliage: "#2f6236", bark: "#5c7d42", age: 0,
  },
  snakePlant: {
    ...tomato, ...plain, height: 0.75, spread: 0.36, stems: 3, stem: 0.02, girth: 0.016, lean: 0.3, crook: 0.2, leaves: 5, angle: 17, curve: 0.12, tilt: 0,
    leaf: 1, leafWidth: 0.1, stalk: 0, widest: 0.5, tip: 0.85, foot: 0.62, fold: 0.42, thick: 0.25, stripes: 0.85, foliage: "#4c6f45", bark: "#6d7c4a", age: 0,
  },
  sunflower: {
    ...tomato, ...plain, height: 1.7, spread: 0.62, stems: 1, stem: 0.9, clear: 0.16, girth: 0.011, lean: 0.05, crook: 0.2, leaves: 10, angle: 58, curve: -0.35, tilt: 26,
    leaf: 0.3, leafWidth: 0.78, stalk: 0.42, widest: 0.32, tip: 0.8, heart: 0.5, teeth: 0.4, fold: 0.2, foliage: "#54803a", bark: "#7a9150",
    bloom: 1, scape: 0.1, nod: 0.62, flowerSize: 0.32, petals: 26, petalWidth: 0.25, bell: 0, disc: 0.5, flower: "#e9b428", middle: "#4a2f1a",
  },
  lavender: {
    ...tomato, ...plain, height: 0.55, spread: 0.55, stems: 14, stem: 0.42, clear: 0.05, girth: 0.0045, lean: 0.62, crook: 0.3, leaves: 9, angle: 34, curve: 0.1, tilt: 0,
    leaf: 0.14, leafWidth: 0.13, stalk: 0, widest: 0.55, tip: 0.5, foot: 0.4, fold: 0.2, foliage: "#7f9474", bark: "#83936a",
    bloom: 14, cluster: 9, spike: 1, scape: 0.55, nod: 0.05, flowerSize: 0.05, petals: 4, petalWidth: 0.6, bell: 0.55, disc: 0.1, flower: "#8468b4", middle: "#6a4f9a",
  },
  succulent: {
    ...tomato, ...plain, height: 0.09, spread: 0.2, stems: 1, stem: 0.12, clear: 0, girth: 0.06, lean: 0, leaves: 34, angle: 82, curve: 0.3, tilt: 0,
    leaf: 0.72, leafWidth: 0.44, stalk: 0, widest: 0.7, tip: 0.3, foot: 0.5, fold: 0.3, thick: 0.75, foliage: "#7fa088", bark: "#8a8f62", age: 0.05,
  },
  trailingIvy: {
    ...tomato, ...plain, height: 0.3, spread: 0.75, stems: 7, stem: 0.95, clear: 0.05, girth: 0.0055, lean: 0.8, crook: 0.7, forks: 1, weep: 0.85, leaves: 9, angle: 68, curve: -0.2, tilt: 30,
    leaf: 0.14, leafWidth: 0.95, stalk: 0.55, widest: 0.3, tip: 0.75, foot: 0, heart: 0.75, lobes: 0.55, fingers: 2, fold: 0.12, foliage: "#3d6b3c", bark: "#7a6a48",
  },
  withered: {
    ...tomato, ...plain, height: 0.5, spread: 0.42, stems: 2, stem: 0.85, clear: 0.2, girth: 0.012, lean: 0.55, crook: 0.9, forks: 2, leaves: 8, angle: 60, curve: -0.4, tilt: 20,
    leaf: 0.26, leafWidth: 0.42, stalk: 0.3, widest: 0.4, tip: 0.8, teeth: 0.3, fold: 0.5, foliage: "#7a7a60", bark: "#7a6547",
    bloom: 1, scape: 0.12, nod: 1, flowerSize: 0.1, petals: 11, petalWidth: 0.3, bell: 0.5, disc: 0.3, flower: "#a98a55", middle: "#5a4430", age: 0.9, thirst: 0.9, season: 0.8,
  },
  tulip: {
    ...tomato, ...plain, height: 0.42, spread: 0.32, stems: 5, stem: 0.04, girth: 0.01, lean: 0.45, crook: 0.2, leaves: 3, angle: 26, curve: -0.3, tilt: 0,
    leaf: 0.7, leafWidth: 0.2, stalk: 0, widest: 0.35, tip: 0.7, foot: 0.6, fold: 0.5, foliage: "#6d9468", bark: "#83a068",
    bloom: 5, scape: 0.9, nod: 0, flowerSize: 0.17, petals: 6, petalWidth: 0.85, bell: 0.95, disc: 0.1, flower: "#cf5a50", middle: "#d8b13a",
  },
  rubberPlant: {
    ...tomato, ...plain, height: 1.5, spread: 0.7, stems: 2, stem: 0.9, clear: 0.15, girth: 0.011, lean: 0.2, crook: 0.3, leaves: 14, angle: 55, curve: -0.12, tilt: 12,
    leaf: 0.36, leafWidth: 0.46, stalk: 0.18, widest: 0.5, tip: 0.35, foot: 0.05, fold: 0.22, thick: 0.05, foliage: "#33573a", bark: "#7d6c4e", age: 0,
  },
  pepper: {
    ...tomato, ...plain, height: 0.55, spread: 0.5, stems: 1, stem: 0.75, clear: 0.3, girth: 0.013, lean: 0, forks: 5, leaves: 9, angle: 66, curve: -0.3, tilt: 22,
    leaf: 0.21, leafWidth: 0.48, stalk: 0.4, widest: 0.4, tip: 0.85, fold: 0.18, foliage: "#48773a", bark: "#738a4c",
    fruit: 9, fruitSize: 0.05, fruitLong: 3, fruitColor: "#c9472a",
  },
} satisfies Record<string, Species>;
