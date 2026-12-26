/** The settings in real sizes, and what style and theme do to them. */
import { Color, type Material } from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";
import { clamp, mix } from "./form.ts";
import { shareOf } from "./pile.ts";

export type LeafKind = "oak" | "beech" | "birch" | "maple";
export type ConeKind = "pine" | "spruce" | "larch";
export type NutKind = "acorn" | "hazelnut" | "beechnut";
export type BarkKind = "furrowed" | "smooth" | "birch";

export interface Settings {
  size: number; spread: number; long: number; gather: number; turned: number; sunk: number;
  branches: number; branchLength: number; branchThick: number; branchTaper: number; branchBend: number; branchCrook: number; branchLift: number; fork: number;
  sideTwigs: number; sideLength: number; sideAngle: number; fineTwigs: number; stubs: number; knots: number;
  splinters: number; snapSlant: number; snapped: number;
  sticks: number; stickLength: number; stickThick: number; stickBend: number; stickMixed: number;
  twigs: number; twigLength: number; twigThick: number; twigForks: number; needles: number; needleLength: number; needlePairs: number;
  leaves: number; leafKind: LeafKind | "mixed"; leafSize: number; leafCurl: number; leafCup: number; drift: number; holes: number; leafBlend: number;
  cones: number; coneKind: ConeKind | "mixed"; coneSize: number; coneOpen: number; coneEaten: number; nuts: number; nutKind: NutKind | "mixed"; nutSize: number; nutCups: number;
  barkPieces: number; barkLength: number; barkWidth: number; barkCurl: number; barkThick: number; barkRagged: number; barkTurned: number;
  moss: number; mossThick: number; cushions: number; lichen: number; brackets: number; mushrooms: number;
  dry: number; rot: number; peeled: number; grey: number; barkKind: BarkKind; furrows: number;
  barkColor: string; woodColor: string; leafColor: string; leafColor2: string; coneColor: string; nutColor: string; mossColor: string;
}

/** The six surfaces. */
export interface Materials {
  bark: () => Material;
  wood: () => Material;
  leaf: () => Material;
  cone: () => Material;
  nut: () => Material;
  moss: () => Material;
}

export interface Spec extends Settings {
  rng: Rng;
  /** 1 is everything, 0.2 is only the main forms. */
  detail: number;
  /** Leaves are pictures with holes on bent cards. */
  strands: boolean;
  /** There are thin twigs or cones, which are open sheets on the surface of the cones. */
  isLoose: boolean;
  /** The colour of these twigs, as a tint of the cones. */
  twigTint: Tint;
  /** How much thicker thin things are in this style. */
  fat: number;
  /** The colours after rain, sun and rot. */
  tones: { bark: string; wood: string; leaf: string; cone: string; nut: string; moss: string };
  /** So far from the middle anything can lie, in metres. */
  reach: number;
  /** Two skins need this distance, or they flicker from far away. */
  film: number;
  /** The colours of needles and of shoots of moss, as tints of the midrib of a leaf. */
  needle: Tint;
  shoot: Tint;
  /** Single shoots of moss for each square metre. */
  shoots: number;
  /** From the first to the second colour of the leaves, as a tint. */
  second: Tint;
}

/** Colours are mixed as they are seen on the screen. */
function towards(from: string, to: string, share: number): string {
  return `#${new Color(from).lerp(new Color(to), clamp(share)).getHexString()}`;
}
/** Wet things are darker and stronger in colour, dry ones paler. */
function weathered(color: string, dry: number, grey: number, rot: number): string {
  const wet = towards(color, "#1d150e", (1 - ease2(dry)) * 0.42);
  const pale = towards(wet, "#b9a88c", Math.max(dry - 0.5, 0) * 0.3);
  return towards(towards(pale, "#8d8a83", grey * 0.7), "#4a3322", rot * 0.35);
}
const ease2 = (t: number) => clamp(t * 1.6);

const ratio = (from: number, to: number) => clamp((to + 0.004) / (from + 0.004), 0.25, 2.6);
export function tintBetween(from: string, to: string): Tint {
  const [a, b] = [new Color(from), new Color(to)];
  return [ratio(a.r, b.r), ratio(a.g, b.g), ratio(a.b, b.b)];
}

const COUNTED = ["branches", "sticks", "twigs", "needles", "leaves", "cones", "nuts", "barkPieces", "cushions", "brackets", "sideTwigs", "fineTwigs", "stubs"] as const;
type Counts = Record<(typeof COUNTED)[number], number>;
/** So many single shoots of moss at most. */
const SHOOTS = 7000;
/** Triangles of everything together, as measured with one kind at a time. The parts of a branch become fewer than its number says at low detail. */
function costOf(n: Counts, { moss, peeled, needlePairs }: Settings, detail: number): number {
  const at = (full: number, low: number) => mix(low, full, clamp((detail - 0.2) / 0.8));
  // Moss and bark that comes off are skins of their own, and moss needs a finer form below it.
  const lost = peeled > 0.02 ? 0.8 : 0;
  const skin = 1 + moss * at(3.1, 1) + lost * (1 + moss);
  const thin = 1 + moss * at(1.6, 1) + lost * 1.2;
  const branch = at(2700, 216) * skin + n.sideTwigs * (at(260, 34) * thin + n.fineTwigs * at(56, 13)) * 1.3 + n.stubs * at(160, 46) * thin;
  const shoots = moss > 0 && detail > 0.75 ? SHOOTS : 0;
  return shoots + n.branches * branch + n.sticks * at(640, 138) * thin + n.twigs * at(150, 34) + n.needles * (1 + needlePairs) * at(17, 11) + n.leaves * at(54, 27) + n.cones * at(3500, 560) + n.nuts * at(660, 250) + n.barkPieces * at(1050, 105) * (1 + moss * 0.5) + n.cushions * at(540, 40) + n.brackets * at(384, 124);
}
/** Together at full detail and at the lowest one. */
const ROOM = [66_000, 4100] as const;

/** With every kind at its highest number there are fewer of each, or the object would be too heavy for its style. */
function thinned(p: Settings, detail: number): Counts {
  const room = mix(ROOM[1], ROOM[0], clamp((detail - 0.2) / 0.8) ** 1.25);
  const some = (share: number) => Object.fromEntries(COUNTED.map((kind) => {
    // A branch loses its twigs before the scatter loses the branch.
    const own = kind === "branches" || kind === "cones" || kind === "barkPieces" ? share ** 0.6 : share;
    return [kind, p[kind] <= 0 ? 0 : Math.max(Math.round(p[kind] * own), 1)];
  })) as Counts;
  let [share, counts] = [1, some(1)];
  while (share > 0.01 && costOf(counts, p, detail) > room) {
    share *= 0.92;
    counts = some(share);
  }
  return counts;
}

/** Moss gets shoots only at full detail, and not more than there may be in all. */
function shootsOf(n: Counts, p: Settings, detail: number): number {
  if (detail < 0.75) return 0;
  const round = n.branches * p.branchLength * p.branchThick + n.sticks * p.stickLength * p.stickThick * 0.7;
  const area = p.size ** 2 * (Math.min(p.moss * 1.4, 1) * (round * 2.4 + n.barkPieces * p.barkLength * p.barkWidth) + n.cushions * 0.0065);
  return Math.min(34_000 / p.size ** 2, SHOOTS / Math.max(area, 1e-4)) * clamp((detail - 0.7) / 0.3);
}

/** So far from the middle anything can lie. */
function reachOf(s: Settings): number {
  const long = (s.spread / 2) * Math.sqrt(s.long);
  const branch = s.branches > 0 ? s.branchLength * (0.62 + s.sideLength * 0.5) + long * shareOf(s.branches) * 0.6 : 0;
  const stick = s.sticks > 0 ? s.stickLength * 0.85 + long * 0.85 : 0;
  return Math.max(branch, stick, long + Math.max(s.twigLength, 0.15 * s.size, s.barkPieces > 0 ? s.barkLength * 0.7 : 0)) + 0.03;
}

export function specOf(p: Settings, { rng, style, theme }: BuildContext): Spec {
  const { detail, exaggeration } = style;
  const { decay } = theme;
  const [rot, dry] = [clamp(p.rot + decay * 0.3), p.dry];
  const fat = 1 + exaggeration * 0.7 + (1 - detail) * 0.5;
  const { size } = p;
  const lengths = {
    spread: p.spread * size, branchLength: p.branchLength * size, branchThick: p.branchThick * size * mix(1, fat, 0.4), stickLength: p.stickLength * size, stickThick: p.stickThick * size * mix(1, fat, 0.6),
    twigLength: p.twigLength * size, twigThick: p.twigThick * size * fat, needleLength: p.needleLength * size, leafSize: p.leafSize * size * mix(1, fat, 0.4), coneSize: p.coneSize * size * mix(1, fat, 0.3),
    nutSize: p.nutSize * size * mix(1, fat, 0.5), barkLength: p.barkLength * size, barkWidth: p.barkWidth * size, barkThick: p.barkThick * size * mix(1, fat, 0.6), mossThick: p.mossThick * size,
  };
  const tones = {
    bark: weathered(p.barkColor, dry, p.grey, rot * 0.7),
    wood: weathered(p.woodColor, dry, p.grey * 0.9, rot),
    leaf: weathered(p.leafColor, dry, p.grey * 0.25, rot * 0.8),
    cone: weathered(p.coneColor, dry, p.grey * 0.6, rot * 0.7),
    nut: weathered(p.nutColor, dry, p.grey * 0.3, rot * 0.7),
    moss: towards(p.mossColor, dry > 0.5 ? "#a39a5c" : "#26361a", Math.abs(dry - 0.5) * 0.5),
  };
  const peeled = clamp(p.peeled + decay * 0.15);
  // As the leaf texture paints it.
  const rib = towards(tones.leaf, "#cda876", 0.42);
  const counts = thinned(p, detail);
  const reach = reachOf({ ...p, ...lengths, ...counts });
  return {
    ...p, ...lengths, ...counts, reach, film: Math.max(reach * 0.00042, 0.0007), rng, detail, fat, rot, shoots: style.strands ? shootsOf(counts, p, detail) : 0,
    strands: style.strands,
    peeled,
    isLoose: style.strands && p.cones + p.twigs + p.branches + p.sticks > 0,
    twigTint: tintBetween(tones.cone, towards(tones.bark, "#3a261a", 0.3)),
    holes: clamp(p.holes + decay * 0.3),
    mushrooms: Math.min(p.mushrooms + Math.ceil(decay * 4), 14),
    tones,
    needle: tintBetween(rib, towards(tones.wood, "#7a4a28", 0.35)),
    shoot: tintBetween(rib, tones.moss),
    second: tintBetween(p.leafColor, p.leafColor2),
  };
}

/** Segments for this style: at least so many, and all of them at full detail. */
export const steps = (detail: number, most: number, least: number): number => Math.max(Math.round(mix(least, most, clamp((detail - 0.2) / 0.8))), least);
