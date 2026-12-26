import * as MATHS from "../../../maths/index.ts";
import type { SurfaceSpec } from "../../../kit/describe.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Sprays } from "../../../kit/spray.ts";
import { twigTexture, twigVars, type TwigVars } from "../../../kit/twig.ts";
import type { Species } from "./genes.ts";
import { clamp, lerp, type Limb } from "./growth.ts";

const UP = new MATHS.Vector3(0, 1, 0);
const lengthOf = ({ path }: Limb) => path.reduce((sum, p, i) => sum + (i ? p.distanceTo(path[i - 1]!) : 0), 0);
/** Close trees share one picture, so a small change does not paint a new one. */
const stepped = (value: number, step: number) => Number((step ** Math.round(Math.log(value) / Math.log(step))).toPrecision(3));
const middleOf = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

function pointAt({ path }: Limb, t: number): MATHS.Vector3 {
  const place = clamp(t, 0, 1) * (path.length - 1);
  const low = Math.min(Math.floor(place), path.length - 2);
  return path[low]!.clone().lerp(path[low + 1]!, place - low);
}

function varsOf(g: Species, carriers: readonly Limb[]): TwigVars {
  const isFrond = g.frond > 0.5;
  const lengths = carriers.map(lengthOf).sort((a, b) => a - b);
  // The picture fits most of the limbs, and is not stretched much on the longest ones.
  const long = Math.max(lengths[Math.floor(lengths.length * 0.5)]!, lengths[Math.floor(lengths.length * 0.92)]! / 1.45);
  // At least a few leaves fit on a twig, and none is smaller than some points of the picture.
  const metres = stepped(Math.max(long * (isFrond ? 1 : 1.1), g.leaf * (isFrond ? 1.4 : 4)), 1.15);
  const isBlossom = g.bloom > 0.5;
  const rows = isFrond ? clamp(Math.floor(metres / (g.leaf * 1.9)), 1, 3) : 3 + Math.round(g.weep * 2);
  return twigVars({
    metres, rows, leaf: Math.max(g.leaf, metres / 45), wide: g.leafWidth, cover: g.cover < 0.02 ? 0 : clamp(Math.round(g.cover * 12) / 10, 0.1, 1),
    weep: Math.round(g.weep * 5) / 5, bloom: Math.round(g.bloom * 10) / 10, thick: stepped(clamp(middleOf(carriers.map(({ radii }) => radii[0]!)), metres * 0.003, metres * 0.011), 1.3), frond: isFrond ? 1 : 0,
    bark: g.bark, other: isBlossom ? g.foliage : g.flower,
  });
}

interface Card {
  limb: Limb;
  from: number;
  /** Turned out of the line of the limb, for the second and third twig of one limb. */
  turn: number;
}

/** Which twigs get a picture. Where the limbs are few each one carries more twigs, and where they are too many some stay bare. */
function deal(carriers: readonly Limb[], cover: number, budget: number, rng: Rng): { cards: Card[]; rich: number; grow: number } {
  const [full, simple] = [8, 4];
  const each = budget / carriers.length;
  if (each >= full) {
    const more = clamp((each / full) * Math.min(cover * 1.3, 1), 1, 4);
    const cards = carriers.flatMap((limb) => {
      const own = Math.floor(more) + (rng.chance(more % 1) ? 1 : 0);
      return Array.from({ length: Math.min(own, 4) }, (_, i): Card => ({ limb, from: i === 0 ? 0 : lerp(0.75, 0.2, i / own), turn: i === 0 ? 0 : (i % 2 ? 1 : -1) * rng.range(0.6, 1) }));
    });
    if (cards.length * full > budget) cards.length = Math.floor(budget / full);
    return { cards, rich: cards.length, grow: 1 };
  }
  const kept = Math.min(carriers.length, Math.floor(budget / simple));
  const cards = carriers.map((limb) => ({ limb, order: rng.range(0, 1) })).sort((a, b) => a.order - b.order).slice(0, kept).map(({ limb }): Card => ({ limb, from: 0, turn: 0 }));
  return { cards, rich: Math.floor((budget - kept * simple) / (full - simple)), grow: Math.min(Math.sqrt(carriers.length / kept), 1.5) };
}

/** The leaves of the whole crown as pictures of its twigs on bent cards, each along the limb that would carry them. */
export function addCrown(limbs: readonly Limb[], g: Species, budget: number, rng: Rng): { sprays: Sprays; spec: SurfaceSpec } | null {
  const carriers = limbs.filter(({ leafy }) => leafy);
  if (carriers.length === 0) return null;
  const vars = varsOf(g, carriers);
  const { metres, rows, leaf } = vars;
  const isFrond = vars.frond > 0;
  const last = Math.max(...carriers.map(({ order }) => order));
  const sprays = new Sprays({ metres, rows });
  const [low, high] = [g.height * g.clear, g.height];
  const wide = Math.max((g.height * g.width) / 2, 0.01);
  /** A tall crown is lit around its axis, a round one around its middle. */
  const outwards = (p: MATHS.Vector3) => {
    const middle = clamp(p.y - wide * 0.2, lerp(low, high, 0.1) + wide * 0.4, Math.max(high - wide, lerp(low, high, 0.4)));
    return new MATHS.Vector3(p.x, p.y - middle, p.z).divideScalar(wide);
  };
  const { cards, rich, grow } = deal(carriers, vars.cover, budget, rng.fork("deal"));
  cards.forEach(({ limb, from, turn }, i) => {
    const own = rng.fork(`card${i}`);
    const length = lengthOf(limb);
    const start = pointAt(limb, from);
    let path: MATHS.Vector3[];
    if (isFrond) path = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => pointAt(limb, t));
    else {
      // A built limb that is longer than its picture has it at its end. All others are only there in the picture.
      const reach = limb.order < last ? Math.min(length, metres * 1.35) : length;
      const first = turn === 0 ? 1 - reach / length : from;
      path = [first, (first + 1) / 2, 1].map((t) => pointAt(limb, t));
      if (turn !== 0) {
        const line = path[2]!.clone().sub(start);
        const axis = own.chance(g.layers) ? UP : new MATHS.Vector3(own.range(-0.6, 0.6), 1, own.range(-0.6, 0.6)).normalize();
        const share = clamp((metres * own.range(0.6, 0.85)) / (line.length() || 1), 0.2, 3);
        path = [0, 0.5, 1].map((t) => start.clone().add(line.clone().multiplyScalar(t * share).applyAxisAngle(axis, turn * (1 - t * 0.25))));
      }
      const end = path[2]!;
      end.addScaledVector(end.clone().sub(path[1]!).normalize(), leaf * 0.8);
    }
    const along = path.at(-1)!.clone().sub(path[0]!);
    const long = along.length();
    if (long < 1e-4) return;
    along.divideScalar(long);
    const across = UP.clone().cross(along);
    if (across.lengthSq() < 0.06) across.set(-path[0]!.z, 0, path[0]!.x);
    if (across.lengthSq() < 1e-8) across.set(1, 0, 0);
    across.normalize().applyAxisAngle(along, own.range(-0.9, 0.9) * (1 - g.layers * 0.75) * (isFrond ? 0.2 : 1));
    const tip = path.at(-1)!;
    const out = outwards(tip);
    const light = own.range(0.86, 1.12) * (isFrond ? 1.9 : 1) * lerp(0.62, 1.08, clamp(out.length() * 0.75 + out.y * 0.25, 0, 1));
    const warm = own.range(0.94, 1.09);
    // Between thin needles the sky shines through and makes them grey, so their own green is stronger.
    const [red, green, blue] = vars.wide < 0.2 && !isFrond ? [1.08, 1.2, 0.86] : [1, 1, 1];
    const tint = [light * warm * red, light * green, (light / warm) * blue] as const;
    sprays.add({
      path, across, tint, foot: isFrond ? tint : [tint[0] * 0.5, tint[1] * 0.5, tint[2] * 0.5], row: isFrond ? i : i % 4 === 1 ? 2 : (i % 2) * (rows > 3 ? 1 + 2 * (i % 3 === 0 ? 1 : 0) : 1),
      sheets: isFrond ? 2 : i < rich ? 2 : 1, open: isFrond ? 0.5 : lerp(1.5, 0.9, g.layers), fold: isFrond ? 0.45 : 0,
      scale: Math.min(Math.max(long / metres, 0.75) * grow * (vars.wide < 0.2 ? 1.3 - vars.weep * 0.3 : 1), 1.5),
      // A frond hangs in the open and takes the light of the sky.
      normal: (p) => outwards(p).multiplyScalar(isFrond ? 0.5 : 0.9).add(new MATHS.Vector3(0, isFrond ? 0.8 : 0.45, 0)),
    });
  });
  const isBlossom = vars.bloom > 0.5;
  return {
    sprays,
    spec: {
      name: "sprays", color: isBlossom ? g.flower : g.foliage, doubleSided: true,
      texture: twigTexture(vars),
    },
  };
}
