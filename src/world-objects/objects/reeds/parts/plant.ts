/** One plant of the patch: its stem, its leaves, and its head. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { bladeAt, leafPlace, MARGIN, OLD_ROW } from "../textures/leaf.ts";
import { addHead } from "./head.ts";
import { KINDS, leafLength, leafWidth, stemMetres, type Look } from "./kinds.ts";
import { addStrap, clamp, dimmed, flat, grow, mix } from "./strap.ts";

/** How deep a stem stands in the ground, in metres. */
const DEEP = 0.02;

export interface Bodies {
  leaves: Skin;
  stems: Skin;
  /** Cards with a picture of a plume, of spikelets or of threads. */
  heads: Skin;
  cobs: Skin;
}
export interface Make {
  look: Look;
  /** Metres of the picture on the leaves. */
  metres: number;
  /** The same for the heads. */
  headMetres: number;
  detail: number;
  fat: number;
  /** Leaves are pictures on cards, not solid straps. */
  isPicture: boolean;
}
export interface Plant {
  root: MATHS.Vector3;
  /** Height as a part of the usual one. */
  tall: number;
  /** Lean of the stem at its foot. */
  lean: MATHS.Vector3;
  hasHead: boolean;
  /** Leaves that it has, as a part of the usual number: inside a patch the lower ones die without light. */
  leafy: number;
  /** 0, or the place where the stem is broken. */
  snap: number;
  /** 0, or the number of a fallen stem: each lies on those before it. */
  lies: number;
  /** 1 for a plant that one sees by itself. */
  fine: number;
}

/** The pale brown of a dead leaf from its green, as a tint. */
const withered = (light: number, age: number): Tint => [light * mix(1.4, 0.92, age), light * mix(0.98, 0.9, age), light * mix(1.15, 0.88, age)];

/** What the parts of one plant share. */
interface Growth {
  plant: Plant;
  high: number;
  wind: MATHS.Vector3;
  turn: number;
  light: number;
  thick: number;
  leanAt: (t: number) => MATHS.Vector3;
  stem: MATHS.Vector3[];
}

/** The way a stem goes: it leans, sags a little to a side, and bends in the wind. */
function bent({ kind: name }: Look, { lean, snap, lies }: Plant, wind: MATHS.Vector3, rng: Rng): (t: number) => MATHS.Vector3 {
  const sag = flat(rng.range(0, Math.PI * 2), rng.range(0.03, 0.13));
  const bows = KINDS[name].head === "spikes" ? 0.5 : 0;
  return (t) => {
    const way = lean.clone().multiplyScalar(1 + bows * t).addScaledVector(sag, t * t).addScaledVector(wind, 0.12 + 1.35 * t ** 1.2);
    if (lies > 0) return way.addScaledVector(lean.clone().normalize(), clamp((t - 0.02) / 0.1) * 1.75);
    // A broken stem hangs from its last fibres.
    if (snap > 0 && t > snap) return way.normalize().multiplyScalar(mix(2.05, 2.55, clamp((t - snap) / (1 - snap))));
    return way;
  };
}

function addStem(stems: Skin, { look, detail }: Make, { plant: { fine }, thick, light, stem }: Growth): void {
  const { edges, taper, head, thick: share } = KINDS[look.kind];
  const isRidged = edges > 0 && fine > 0;
  const round = detail < 0.5 ? 3 : Math.max(share * look.height > 0.009 ? 6 : 4, Math.round(7 * fine));
  stems.tube(stem, (t) => thick * mix(1, head === "cluster" ? taper * 0.6 : taper, t ** 1.4), {
    sides: edges > 0 ? (isRidged ? 6 : 3) : round, crease: isRidged ? 60 : 130, ends: [false, true], shift: [0, stemMetres(look) / 4 - DEEP],
    shape: (_, angle) => (isRidged ? 1 + 0.13 * Math.cos(angle * 3) : 1),
    tint: (_, t) => [light * mix(0.8, 1.02, clamp(t * 3)), light * mix(0.74, 1.02, clamp(t * 3)), light * mix(0.7, 1, clamp(t * 3))],
  });
}

function addLeaves(leaves: Skin, make: Make, { plant, wind, turn, light, thick, leanAt, stem }: Growth, rng: Rng): void {
  const { look, detail, fat, isPicture } = make;
  const kind = KINDS[look.kind];
  const { root, tall, lean, leafy, fine } = plant;
  const { basal } = kind;
  const pointOf = (t: number) => {
    const at = clamp(t, 0, 0.9999) * (stem.length - 1);
    const i = Math.floor(at);
    return stem[i]!.clone().lerp(stem[i + 1]!, at - i);
  };
  const [long, wide] = [leafLength(look), leafWidth(look) * (1 + fat)];
  const foot = basal ? 0.85 : 0.34;
  const steps = Math.max(Math.round((basal && kind.leaves > 3 ? 6 : 5) * mix(0.5, 1, detail) * mix(1, 1.5, fine)), 2);
  const count = kind.leaves > 0 ? Math.max(Math.round(kind.leaves * leafy * mix(0.5, 1, detail)), 2) : 0;
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`leaf ${i}`);
    const share = (i + 0.5) / count;
    // Two ranks, which turn a little up the stem.
    const out = flat(turn + (i % 2) * Math.PI + own.range(-0.5, 0.5) + i * (basal ? 0.9 : 0.13));
    // Leaves sit at the nodes: from the top one downwards.
    const node = kind.nodes > 0 ? clamp(Math.round((0.9 - (count - 1 - i) * (0.74 / count)) * kind.nodes * tall) / (kind.nodes * tall), 0.05, 0.93) : 0;
    const start = basal ? root.clone().addScaledVector(out, thick * own.range(0.4, 1.6)).setY(-0.006) : pointOf(node);
    const size = basal ? tall * own.range(0.72, 1.04) : tall ** 0.5 * (0.62 + 0.42 * Math.sin(Math.PI * (0.12 + 0.72 * share))) * own.range(0.88, 1.1);
    const held = basal ? lean.clone() : leanAt(node).multiplyScalar(0.8);
    const open = kind.open * own.range(0.75, 1.25) * (basal ? mix(1.5, 0.5, share) : mix(1.25, 0.75, share));
    const drop = kind.fall * look.bend * 2 * own.range(0.7, 1.25);
    const leanOf = (t: number) => held.clone().addScaledVector(out, open + drop * t ** (basal ? 2.2 : 1.35)).addScaledVector(wind, basal ? 0.12 + 1.5 * t ** 1.2 : 0.9 + 0.7 * t);
    const isOld = share < 0.16 + look.age * 0.2 && own.chance(0.6);
    const row = isOld ? OLD_ROW + (i % 2) : own.int(0, OLD_ROW - 1);
    const pale = light * own.range(0.88, 1.1);
    const tint: Tint = isOld ? withered(pale, look.age) : [pale * own.range(0.94, 1.08), pale, pale * own.range(0.88, 1.04)];
    addStrap(leaves, {
      path: grow(start, long * size, steps, leanOf, 0.004 + 0.002 * (i % 4)), across: new MATHS.Vector3(-out.z, 0, out.x), out, twist: own.range(-1, 1) * (basal ? 1.5 : 0.7),
      half: (t) => (wide / 2) * Math.sqrt(size) * (bladeAt(t, foot) + (isPicture ? MARGIN : 0.03)), tint: (t) => dimmed(tint, mix(basal ? 0.7 : 0.86, 1.03, clamp(t * 2.2))),
      place: isPicture ? leafPlace(make.metres, row, foot) : (t, side) => [t * long * size, (side * wide * bladeAt(t, foot)) / 2],
    });
  }
}

export function addReed(bodies: Bodies, make: Make, plant: Plant, rng: Rng): void {
  const { look, detail, fat } = make;
  const kind = KINDS[look.kind];
  const { root, tall, snap, lies, fine, hasHead } = plant;
  // Kinds whose leaves come from the ground have a stem only for their head.
  const hasStem = hasHead || !kind.basal || kind.leaves < 4;
  const high = look.height * tall;
  const wind = new MATHS.Vector3(look.windX, 0, look.windZ);
  const leanAt = bent(look, plant, wind, rng);
  const steps = Math.max(Math.round((snap > 0 || lies > 0 ? 13 : 6) * mix(0.55, 1, detail) * mix(1, 1.4, fine)), 3);
  const thick = Math.max(kind.thick * look.height * tall ** 0.5 * (1 + fat), 0.0012);
  const stem = grow(root.clone().setY(-DEEP), high, steps, leanAt, thick * (0.8 + (lies % 5) * 2));
  const growth: Growth = { plant, high, wind, turn: rng.range(0, Math.PI * 2), light: rng.range(0.9, 1.1), thick, leanAt, stem };
  if (hasStem) addStem(bodies.stems, make, growth);
  addLeaves(bodies.leaves, make, growth, rng);
  if (hasHead) addHead(bodies, make, { ...growth, fine }, rng.fork("head"));
}

/** A young shoot: a sharp spear out of the ground, with a leaf that begins to open. */
export function addShoot({ stems, leaves }: Bodies, make: Make, root: MATHS.Vector3, high: number, rng: Rng): void {
  const { look, detail, fat } = make;
  const lean = flat(rng.range(0, 6.28), rng.range(0.04, 0.22));
  const thick = Math.max(KINDS[look.kind].thick * look.height * 1.25, high * 0.014) * (1 + fat);
  const path = grow(root.clone().setY(-0.02), high, detail > 0.5 ? 6 : 3, (t) => lean.clone().multiplyScalar(1 + t));
  stems.tube(path, (t) => thick * Math.max((0.8 + 0.5 * t) * (1 - t ** 2.2), 0.06), { sides: detail > 0.5 ? 7 : 4, crease: 130, ends: [false, true], tint: (_, t) => [mix(1.12, 0.92, t), mix(0.86, 1.1, t), 0.82] });
  // Rushes have no leaves, also when they are young.
  for (let i = 0; i < (KINDS[look.kind].leaves > 0 ? 2 : 0); i++) {
    const out = flat(rng.range(0, 6.28));
    const long = Math.min(high * rng.range(0.4, 0.62), leafLength(look) * 1.1);
    const half = Math.min(leafWidth(look) * 0.45, long * 0.07) * (1 + fat);
    // A short leaf shows the outer end of a long one.
    const from = 1 - clamp(long / leafLength(look), 0.25, 1);
    const drawn = (t: number) => mix(from, 1, t);
    const start = path[Math.floor(path.length * (0.35 + 0.2 * i))]!;
    addStrap(leaves, {
      path: grow(start, long, detail > 0.5 ? 4 : 2, (t) => lean.clone().addScaledVector(out, 0.25 + 0.7 * t * t)), across: new MATHS.Vector3(-out.z, 0, out.x), out,
      half: (t) => half * (bladeAt(drawn(t), 0.7) + (make.isPicture ? MARGIN : 0.03)), tint: () => [1.02, 1.14, 0.82],
      place: make.isPicture ? (t, side) => leafPlace(make.metres, 0, 0.7)(drawn(t), side) : (t, side) => [t * long, side * half],
    });
  }
}
