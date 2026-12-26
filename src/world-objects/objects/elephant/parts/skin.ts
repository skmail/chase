/** The colours of the skin: shade in the folds, mud that dried on legs and flanks, dust from above, and pale freckled places. And how the drawing of the creases lies on the body. */
import { type Animal, clamp, type CoatSpot, type Leg, mix, smooth, type V3 } from "../../../kit/animal.ts";
import { against, blend } from "../../../kit/creature.ts";
import type { Clay } from "../../../kit/clay.ts";
import type { Tint } from "../../../kit/shape.ts";
import type { Grid } from "./head.ts";
import type { PosedTrunk } from "./trunk.ts";

const cell = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const soft = (t: number) => t * t * (3 - 2 * t);
/** Even clouds in space, 0 to 1. */
function cloud(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [soft(x - i), soft(y - j), soft(z - k)];
  const line = (b: number, c: number) => mix(cell(i, j + b, k + c), cell(i + 1, j + b, k + c), u);
  return mix(mix(line(0, 0), line(1, 0), v), mix(line(0, 1), line(1, 1), v), w);
}
const clouds = (x: number, y: number, z: number) => cloud(x, y, z) * 0.55 + cloud(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.29 + cloud(x * 4.3, y * 4.3 + 5, z * 4.3) * 0.16;

export interface SkinLook {
  skin: string;
  mudColour: string;
  dustColour: string;
  pinkColour: string;
  mud: number;
  /** How high it stood in the mud, in parts of the height of the withers. */
  mudLine: number;
  dust: number;
  pink: number;
  /** Shade in the large folds. */
  folds: number;
}

/** The colour of any place, from its place in the world, its normal and how deep it lies in a fold. */
export type Coloured = (at: V3, normal: V3, shade: number, bare?: number) => Tint;
export function colouredBy(p: SkinLook, { scale, drop }: Animal, seed: number): Coloured {
  const [skin, mud, dust, pink] = [against(p.skin), against(p.mudColour), against(p.dustColour), against(p.pinkColour)];
  return (at, normal, shade, bare = 0) => {
    const [x, y, z] = [at.x / scale + seed, at.y / scale - drop, at.z / scale];
    const wide = clouds(x * 3.2, y * 3.2, z * 3.2);
    const small = clouds(x * 15, y * 15, z * 15 + seed);
    const light = 1 + (wide - 0.5) * 0.24 + (small - 0.5) * 0.12 - 0.16 * smooth(0, -0.85, normal.y);
    let own: Tint = skin;
    if (p.pink > 0 && bare > 0) own = blend(own, pink, p.pink * bare * smooth(0.46, 0.62, small * 0.72 + wide * 0.28 + bare * 0.06));
    // Dust lies on everything that looks up, and clings to the sides in clouds.
    const lies = smooth(-0.15, 0.85, normal.y) * 0.75 + 0.34 * smooth(0.42, 0.7, wide);
    own = blend(own, dust, clamp(p.dust * lies * (0.72 + 0.5 * (small - 0.3))));
    // It stood in the mud up to a line, and threw some on its sides.
    const line = smooth(0.045, -0.03, y - p.mudLine * mix(0.72, 1.3, wide));
    const thrown = smooth(0.64, 0.7, clouds(x * 6.1 + 3, y * 5, z * 6.1)) * smooth(0.12, 0.5, y);
    own = blend(own, mud, clamp(p.mud * 1.25 * Math.max(line, thrown * 0.8)) * mix(0.72, 1, smooth(0.25, 0.6, small)));
    const by = light * (1 - shade * mix(0.35, 1, p.folds));
    return [own[0] * by, own[1] * by * (1 - 0.02 * shade), own[2] * by * (1 - 0.06 * shade)];
  };
}

/** Shade where the skin of the body folds: at the neck, behind the shoulder, in the groin, and in the rings over the feet. */
export function shadeOn({ scale, drop, keys: { withers, chest, poll } }: Animal, mask: (at: V3) => number, legs: readonly Leg[], trunk: PosedTrunk & { rings: number }, nose: number): (spot: CoatSpot) => number {
  return ({ at, part, key, level, normal, along }) => {
    if (part === nose) return 0.12 * smooth(0.1, -0.6, normal.y) + 0.16 * trunk.rings * smooth(0.9, 0.3, trunk.along(at));
    if (part > 0 && part <= legs.length) {
      const high = at.y / scale - drop;
      const knee = smooth(0.09, 0.02, Math.abs(high - 0.25)) * (0.5 + 0.5 * Math.sin(high * 150 + at.x * 9));
      return 0.13 * smooth(0.3, 0.42, along) * smooth(0.75, 0.5, along) + 0.16 * knee;
    }
    if (key >= poll - 0.6) return Math.max(-mask(at), -0.04);
    const neck = smooth(withers - 0.4, chest, key) * smooth(poll, poll - 1.2, key);
    const wave = smooth(0.25, 0.95, 0.5 + 0.5 * Math.sin(key * 11 + level * 3.2));
    const pit = Math.exp(-(((key - withers + 1.7) / 0.35) ** 2)) * smooth(0.35, -0.4, level);
    const groin = Math.exp(-(((key - 4.6) / 0.6) ** 2)) * smooth(0.05, -0.6, level);
    return neck * wave * 0.16 + pit * 0.24 + groin * 0.26;
  };
}

/** Where the face ends and the side of the head begins, at each height. All in units of the head. */
export function edgeOfFace(clay: Clay, grid: Grid): (y: number) => number {
  const [low, step] = [-60, 20];
  const places = Array.from({ length: 11 }, (_, i) => {
    const hits = [1, -1].map((left) => grid.of(clay.hit(grid.at(240, low + i * step, left * 52), grid.axes[0].clone().negate(), 340 * grid.unit))[0]);
    return clamp((hits[0]! + hits[1]!) / 2, -80, 40);
  });
  return (y) => {
    const at = clamp((y - low) / step, 0, places.length - 1);
    const i = Math.min(Math.floor(at), places.length - 2);
    return mix(places[i]!, places[i + 1]!, at - i);
  };
}

const [BODY, FACE, SIDE, LEG, NOSE] = [0, 1, 2, 3, 4];
/** Metres across and along the drawing. The long creases run across it: around legs and trunk, and down the flank in two ways that meet in the middle. */
export function creasesOn({ scale: s, keys: { poll }, build }: Animal, grid: Grid, trunk: PosedTrunk, nose: number, { trunkThickness: thick, trunkRings: rings, front }: { trunkThickness: number; trunkRings: number; front: (y: number) => number }) {
  return {
    // Over the root of the trunk nothing lies along it any more.
    chart: ({ at, part, key, normal }: CoatSpot) => (part === nose && trunk.along(at) > 0.06 ? NOSE : part > 0 && part !== nose ? LEG : part === 0 && (key < poll - 1.5 || grid.of(at)[0] < -104) ? BODY : normal.dot(grid.axes[0]) > 0.62 ? FACE : SIDE),
    hair: ({ at, around, along }: CoatSpot, chart: number): readonly [number, number] => {
      if (chart === BODY) return [around * 0.27 * s, at.x * 0.95 + (at.y - 0.65 * s) * clamp(at.x / s, -0.5, 0.6) * 0.95];
      if (chart === LEG) return [around * mix(0.13, 0.058, smooth(0, 0.9, along)) * s * build.legThickness, at.y * 1.1 + 0.22 * at.x];
      if (chart === NOSE) { const t = trunk.along(at); return [around * mix(0.1, mix(0.04, 0.019, t) * mix(1.7, 0.8, rings), smooth(0.06, 0.32, t)) * s * thick, -t * trunk.long * mix(0.8, 1.6, rings)]; }
      const [x, y, z] = grid.of(at);
      // Around the head in one piece: across the face, and on from its edge along the side.
      const round = chart === FACE ? z : Math.sign(z) * (Math.abs(z) + front(y) - x);
      return [round * grid.unit, (y + 0.35 * x) * grid.unit];
    },
  };
}
