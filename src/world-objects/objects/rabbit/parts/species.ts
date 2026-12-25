/**
 * Two sitting animals in numbers, each read in the grid of one photo exactly from the side: a rabbit, round as a ball, and a hare, long
 * and high. Both have the same points, so every form between them is an animal too.
 */
import { type FootShape, graze, mix, type Pair, type Species } from "../../../kit/animal.ts";
import { CAT, type Traced, traced } from "../../../kit/species.ts";
import { HOPS } from "./moves.ts";

/** The withers stand so many pixels over the ground. The photo of the hare is brought to the same height. */
const TALL = 300;
/** One unit of the head, about a centimetre, in parts of the withers: 16 pixels of the rabbit, and 18.7 of the hare. */
const UNIT = [16 / TALL, 18.7 / TALL] as const;
export const POLL = [-4.3, -0.43] as const;
const LONG = 8.9;
/** The head from the side: x ahead of the eye, top, bottom, half width. */
const OUTLINE = [
  [-3.6, 1.2, -3.3, 2.1],
  [-2.9, 1.6, -3.6, 2.5],
  [-1.4, 2.1, -3.8, 2.8],
  [0, 1.9, -3.9, 2.7],
  [1.5, 1.05, -3.8, 2.2],
  [3, 0, -3.6, 1.7],
  [4.4, -0.7, -3, 1.1],
] as const;

const PAW = CAT.front.foot;
const SOLE = 0.36;
/** The hind foot lies on the ground from the heel to the toes. */
const FLAT: FootShape = { ...PAW, heeled: true, pastern: SOLE, angle: 1.36, fetlock: 0.032 + SOLE * Math.cos(1.36) };
const FACE: Traced["head"] = { eye: [622, 320], look: -0.3, top: [[554, 334], [600, 366], [625, 358], [640, 344], [650, 332], [672, 302], [685, 285]], bottom: [[590, 270], [620, 257], [640, 246], [675, 252], [684, 262]], half: [0.13, 0.15, 0.11, 0.07] };

type OwnLeg = Omit<Traced["front"], "foot">;
interface Lines extends Pick<Traced, "back" | "belly" | "half" | "crest" | "under" | "neckHalf"> { front: OwnLeg; hind: OwnLeg }
const SITS: Lines = {
  back: [[238, 118], [245, 152], [260, 192], [280, 224], [300, 250], [340, 292], [380, 309], [440, 317], [480, 313], [500, 303]],
  belly: [[238, 102], [250, 60], [275, 42], [330, 40], [420, 44], [470, 47], [500, 50]],
  half: [0.2, 0.3, 0.31, 0.29, 0.25],
  crest: [[500, 303], [520, 312], [538, 324], [554, 334]], under: [[560, 60], [602, 92], [636, 130], [654, 185], [650, 238]], neckHalf: [0.235, 0.17],
  front: { root: [566, 112], joint: [574, 62], ankle: [586, PAW.fetlock * TALL], pivot: [530, 215], edges: [[150, 535, 610, 0.075], [110, 540, 606, 0.066], [65, 552, 600, 0.056], [20, 570, 603, 0.052]] },
  hind: { root: [462, 118], joint: [380, 72], ankle: [396, FLAT.fetlock * TALL], pivot: [365, 190], edges: [[150, 380, 480, 0.12], [110, 370, 485, 0.11], [70, 365, 460, 0.08], [35, 385, 440, 0.055]], carries: [0.24, 0.3] },
};
const RUNS: Lines = {
  back: [[216, 116], [219, 156], [231, 204], [257, 234], [302, 257], [352, 272], [403, 280], [453, 282], [491, 287], [524, 295]],
  belly: [[216, 86], [251, 78], [327, 73], [403, 71], [453, 78], [491, 93], [524, 108]],
  half: [0.14, 0.25, 0.265, 0.23, 0.17],
  crest: [[524, 295], [545, 318], [560, 336], [574, 378]], under: [[612, 136], [637, 169], [650, 199], [652, 232], [647, 255]], neckHalf: [0.155, 0.125],
  front: { root: [529, 141], joint: [519, 76], ankle: [534, PAW.fetlock * TALL], pivot: [504, 232], edges: [[151, 494, 564, 0.075], [116, 501, 557, 0.056], [76, 504, 539, 0.044], [25, 519, 549, 0.042]] },
  hind: { root: [378, 121], joint: [297, 96], ankle: [302, FLAT.fetlock * TALL], pivot: [302, 197], edges: [[156, 246, 433, 0.12], [121, 251, 423, 0.105], [76, 262, 352, 0.07], [35, 277, 332, 0.05]], carries: [0.24, 0.3] },
};

const points = (a: readonly Pair[], b: readonly Pair[], t: number): Pair[] => a.map((point, i) => pair(point, b[i]!, t));
const pair = (a: Pair, b: Pair, t: number): Pair => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const legOf = (a: OwnLeg, b: OwnLeg, t: number): OwnLeg => ({
  root: pair(a.root, b.root, t), joint: pair(a.joint, b.joint, t), ankle: pair(a.ankle, b.ankle, t), pivot: pair(a.pivot, b.pivot, t),
  ...(a.carries && b.carries && { carries: pair(a.carries, b.carries, t) }), edges: a.edges.map(([y, back, front, half], i) => {
    const other = b.edges[i]!;
    return [mix(y, other[0], t), mix(back, other[1], t), mix(front, other[2], t), mix(half, other[3], t)] as const;
  }),
});
const between = (a: Lines, b: Lines, t: number): Lines => {
  const half = a.half.map((value, i) => mix(value, b.half[i]!, t));
  return { back: points(a.back, b.back, t), belly: points(a.belly, b.belly, t), crest: points(a.crest, b.crest, t), under: points(a.under, b.under, t), half, neckHalf: pair(a.neckHalf, b.neckHalf, t), front: legOf(a.front, b.front, t), hind: legOf(a.hind, b.hind, t) };
};

/** `hare` 0 is the rabbit and 1 the hare. `cm` is the unit of the head. */
export function speciesOf(hare: number): { species: Species; cm: number } {
  const cm = mix(...UNIT, hare);
  const { front, hind, ...trunk } = between(SITS, RUNS, hare);
  const photo: Traced = { like: CAT, photo: [370, 0, TALL], dock: mix(0.28, 0.8, hare), stance: 0.125, ...trunk, head: FACE, front: { ...front, foot: PAW, spread: [mix(-0.02, 0, hare), mix(-0.045, 0, hare)] }, hind: { ...hind, foot: FLAT, spread: [mix(0.03, 0, hare), mix(0.055, 0, hare)] } };
  const species: Species = {
    ...traced(photo).species,
    head: OUTLINE.map(([x, top, bottom, half]) => [(x - POLL[0]) / LONG, (top - POLL[1]) * cm, (x - POLL[0]) / LONG, (POLL[1] - bottom) * cm, half * cm, 0.2, 0.2] as const),
    headLength: LONG * cm,
    tail: { dock: mix(0.28, 0.8, hare), joints: [0, 0.5], thick: 0.06 },
    moves: { ...HOPS, Graze: graze({ seconds: 9, bites: 9, lowest: 0.32 }) },
  };
  return { species, cm };
}
