/**
 * Four elephants, each read from the outline of one photo exactly from the side, in the pixels of that photo with y up from the ground:
 * an African bull, an African cow, an African calf and an Asian bull. Every elephant is a mix of these numbers.
 */
import type { FootShape, Species } from "../../../kit/animal.ts";
import { COW, type HeadLines, rowsOf, type Traced, traced } from "../../../kit/species.ts";

/** The clay between the close sections of a thick leg adds to its width, so they are narrower than the photo. */
const COLUMN: FootShape = { ...COW.front.foot, kind: "round", pastern: 0.05, angle: 0.08, fetlock: 0.1, toe: [0.085, -0.05], rows: [[0.01, 0.066, 0.06, 0.055], [-0.05, 0.078, 0.07, 0.066]] };

/** The shoulder is the highest point, then the back sinks and rises again over the hips. */
const BULL: Traced = {
  like: COW, photo: [262, 0, 540], dock: 1.2, stance: 0.12,
  back: [[84, 380], [91, 414], [103, 437], [114, 447], [138, 465], [160, 481], [182, 495], [205, 502], [230, 506], [255, 506], [280, 500], [305, 495], [330, 494], [355, 500], [380, 508], [405, 517], [430, 528], [450, 534], [468, 536]],
  belly: [[84, 330], [105, 245], [140, 205], [180, 190], [237, 191], [301, 191], [356, 203], [395, 218], [430, 234], [468, 246]],
  half: [0.15, 0.24, 0.275, 0.265, 0.2],
  crest: [[468, 536], [490, 525], [510, 512], [530, 498], [555, 488], [588, 484]], under: [[514, 272], [545, 285], [580, 296]], neckHalf: [0.19, 0.165],
  head: { eye: [653, 373], look: -0.95, top: [[588, 484], [612, 484], [632, 489], [650, 465], [668, 430], [681, 392], [692, 345], [703, 305], [706, 262]], bottom: [[580, 296], [600, 283], [616, 276], [632, 270], [643, 250]], half: [0.15, 0.15, 0.115, 0.095] },
  front: { root: [470, 225], joint: [474, 128], ankle: [470, 55], pivot: [452, 420], edges: [[232, 418, 518, 0.122], [190, 424, 515, 0.1029], [150, 430, 511, 0.0897], [110, 436, 505, 0.0692], [60, 440, 500, 0.0589], [10, 440, 500, 0.0589]], foot: COLUMN },
  hind: { root: [150, 225], joint: [140, 128], ankle: [132, 55], pivot: [152, 415], edges: [[245, 88, 215, 0.12], [195, 96, 180, 0.0978], [150, 98, 168, 0.0824], [115, 98, 162, 0.0647], [60, 100, 160, 0.0589], [30, 100, 160, 0.0589]], foot: COLUMN },
};
/** Slim, with hips nearly as high as the shoulder. */
const LADY: Traced = {
  like: COW, photo: [355, 0, 252], dock: 1.2, stance: 0.12,
  back: [[260, 162], [264, 180], [271, 195], [285, 214], [300, 236], [315, 245], [330, 249], [345, 250], [360, 247], [385, 243], [405, 246], [420, 248], [435, 250], [450, 252]],
  belly: [[260, 135], [278, 112], [300, 101], [335, 98], [365, 101], [400, 107], [425, 114], [450, 122]],
  half: [0.15, 0.255, 0.285, 0.265, 0.195],
  crest: [[450, 252], [465, 247], [480, 243], [495, 237], [509, 233]], under: [[474, 144], [490, 154], [505, 160]], neckHalf: [0.18, 0.16],
  head: { eye: [535, 182], look: -0.95, top: [[509, 233], [525, 233], [538, 235], [548, 222], [554, 206], [558, 190], [562, 168], [567, 148], [571, 128]], bottom: [[505, 160], [515, 156], [526, 151], [535, 146], [541, 134]], half: [0.148, 0.148, 0.11, 0.09] },
  front: { root: [452, 108], joint: [454, 60], ankle: [453, 26], pivot: [442, 196], edges: [[108, 428, 477, 0.118], [88, 432, 475, 0.0998], [66, 437, 473, 0.0829], [48, 440, 470, 0.0641], [27, 441, 466, 0.0526], [5, 441, 466, 0.0526]], foot: COLUMN },
  hind: { root: [298, 108], joint: [294, 60], ankle: [293, 26], pivot: [300, 196], edges: [[118, 264, 336, 0.12], [92, 272, 322, 0.1069], [70, 274, 314, 0.0891], [54, 275, 309, 0.072], [27, 278, 307, 0.061], [14, 278, 307, 0.061]], foot: COLUMN },
};
/** High on thick legs, with a round croup, a low neck and a large head. */
const CALF: Traced = {
  like: COW, photo: [256, 0, 493], dock: 1.2, stance: 0.115,
  back: [[62, 340], [68, 393], [76, 428], [87, 444], [97, 452], [120, 475], [141, 496], [166, 509], [191, 515], [216, 515], [241, 513], [266, 508], [291, 501], [316, 497], [341, 494], [366, 493], [410, 493], [455, 493]],
  belly: [[62, 300], [90, 245], [130, 212], [180, 200], [249, 200], [316, 207], [390, 220], [423, 230], [455, 240]],
  half: [0.15, 0.25, 0.27, 0.25, 0.19],
  crest: [[455, 493], [490, 493], [530, 492], [565, 487], [595, 480]], under: [[528, 284], [552, 296], [580, 303]], neckHalf: [0.18, 0.165],
  head: { eye: [656, 360], look: -0.95, top: [[595, 480], [616, 477], [641, 468], [655, 448], [666, 426], [678, 395], [686, 365], [693, 335], [699, 300], [702, 260]], bottom: [[580, 303], [598, 290], [612, 280], [630, 272], [642, 250]], half: [0.16, 0.16, 0.12, 0.095] },
  front: { root: [482, 215], joint: [486, 122], ankle: [482, 52], pivot: [470, 385], edges: [[225, 438, 530, 0.115], [190, 444, 528, 0.0997], [150, 450, 526, 0.0889], [115, 457, 521, 0.0705], [55, 458, 515, 0.0613], [10, 458, 515, 0.0613]], foot: COLUMN },
  hind: { root: [130, 215], joint: [122, 122], ankle: [118, 52], pivot: [134, 385], edges: [[250, 62, 200, 0.122], [195, 72, 162, 0.1023], [150, 76, 150, 0.0878], [115, 78, 146, 0.0744], [55, 80, 148, 0.0731], [30, 80, 148, 0.0731]], foot: COLUMN },
};
/** The back is one high arch over short legs, and the crown of the head stands over the neck. */
const ASIAN: Traced = {
  like: COW, photo: [384, 0, 417], dock: 1.2, stance: 0.125,
  back: [[222, 300], [229, 343], [238, 362], [248, 375], [264, 390], [286, 403], [311, 413], [336, 420], [361, 425], [386, 429], [411, 432], [436, 431], [461, 428], [486, 425], [511, 421], [530, 418], [545, 417]],
  belly: [[222, 262], [245, 222], [280, 190], [320, 176], [360, 173], [404, 176], [452, 184], [500, 196], [545, 208]],
  half: [0.16, 0.265, 0.3, 0.28, 0.205],
  crest: [[545, 417], [562, 414], [586, 411], [611, 402], [630, 398], [645, 397]], under: [[581, 214], [600, 230], [616, 241]], neckHalf: [0.195, 0.165],
  head: { eye: [702, 271], look: -0.95, top: [[645, 397], [661, 398], [686, 393], [702, 389], [714, 383], [726, 369], [736, 350], [742, 325], [748, 295], [752, 268], [756, 238], [760, 212], [766, 178]], bottom: [[616, 241], [640, 224], [663, 214], [684, 207], [693, 188]], half: [0.158, 0.155, 0.112, 0.09] },
  front: { root: [528, 180], joint: [532, 102], ankle: [522, 44], pivot: [514, 325], edges: [[186, 490, 578, 0.122], [156, 496, 576, 0.1079], [125, 500, 566, 0.0919], [98, 500, 558, 0.0748], [46, 499, 546, 0.0597], [8, 499, 546, 0.0597]], foot: COLUMN },
  hind: { root: [300, 180], joint: [310, 102], ankle: [316, 44], pivot: [296, 325], edges: [[200, 238, 368, 0.125], [160, 262, 350, 0.1119], [127, 278, 344, 0.0919], [98, 286, 340, 0.0703], [46, 292, 344, 0.0661], [24, 292, 344, 0.0661]], foot: COLUMN },
};

export interface Kin {
  species: Species;
  lines: HeadLines;
}
const [bull, lady, calf, asian] = [BULL, LADY, CALF, ASIAN].map((photo) => traced(photo)) as [Kin, Kin, Kin, Kin];

type Share<T> = readonly [other: T, share: number];
/** Every number of the first one, moved by a share towards each of the others. The tables have the same rows, so all of it can be mixed. */
function mixed<T>(first: T, others: readonly Share<T>[]): T {
  if (typeof first === "number") return others.reduce<number>((sum, [other, share]) => sum + (Number(other) - first) * share, first) as T;
  if (typeof first !== "object" || first === null) return first;
  const inner = <K extends keyof T>(key: K): T[K] => mixed(first[key], others.map(([other, share]) => [other[key], share] as const));
  const keys = Object.keys(first) as (keyof T)[];
  return (Array.isArray(first) ? keys.map(inner) : Object.fromEntries(keys.map((key) => [key, inner(key)]))) as T;
}

/** Each from 0 to 1. A calf of any kind differs from its mother as the African one does. */
export interface Blood {
  isBull: number;
  isYoung: number;
  isAsian: number;
  /** -1 sinks the middle of the back, and 1 makes one arch of it. */
  back: number;
}
/** Where the middle of the back is, in sections of the trunk. */
const LOW = 5.8;

export function kinOf({ isBull, isYoung, isAsian, back }: Blood): Kin {
  const { species, lines } = mixed<Kin>({ species: lady.species, lines: lady.lines }, [
    [{ species: bull.species, lines: bull.lines }, isBull * (1 - 0.75 * isAsian) * (1 - 0.6 * isYoung)],
    [{ species: calf.species, lines: calf.lines }, isYoung * (1 - 0.35 * isAsian)],
    [{ species: asian.species, lines: asian.lines }, isAsian],
  ]);
  const trunk = species.trunk.map(([x, top, ...rest], i) => [x, top + back * 0.05 * Math.exp(-(((i - LOW) / 1.7) ** 2)), ...rest] as const);
  return {
    lines,
    species: {
      ...species, ...rowsOf(lines), trunk,
      // The trunk reaches the ground, and the head stays high.
      neck: { ...species.neck, clear: 0.2 },
      tail: { ...species.tail, joints: [0, 0.22, 0.45, 0.7, 0.9], thick: 0.02 },
    },
  };
}
