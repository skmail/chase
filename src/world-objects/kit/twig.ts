/**
 * One picture with the twigs of any plant, for cards of `Sprays`: leaves, needles, blades, fronds and small flowers, and heads of flowers
 * and bunches of berries in rows of their own. Trees, bushes and climbers take it, so a new species is only other numbers.
 *
 *   const vars = twigVars({ metres: 0.6, rows: 3, leaf: 0.07, wide: 0.5, bark: "#786a5a" });
 *   surface({ …, texture: twigTexture(vars) }) and new Sprays(vars)
 *
 * Rows 0 and 1 are full twigs, row 2 is a thin shoot for the outline. With `head` and `bunch` the last rows hold one head and one bunch,
 * at the end of the row and as long as the row is wide.
 */
import * as MATHS from "../maths/index.ts";
import type { Pixel, TextureVars } from "./draw.ts";
import { createRng, type Rng } from "./rng.ts";
import { pressed, pressedPixel, type Pressed } from "./spray.ts";
import type { TextureSpec } from "./texture.ts";

/** What the picture of a twig needs to know of the species. Colours are parts of 1. */
export interface TwigVars extends TextureVars {
  /** Length of the twig, and the side of the picture. */
  metres: number;
  rows: number;
  leaf: number;
  /** 0 a round tip and widest near it, 1 pointed. */
  tip: number;
  /** How far the colours of two leaves of one twig differ. */
  mixed: number;
  petals: number;
  /** Flowers in a head and berries in a bunch, 0 for none. */
  head: number;
  bunch: number;
  /** Width of a leaf as a part of its length. */
  wide: number;
  cover: number;
  weep: number;
  bloom: number;
  /** Radius of the twig at its foot. */
  thick: number;
  frond: number;
  barkRed: number;
  barkGreen: number;
  barkBlue: number;
  /** The colour that is not the one of the surface: flowers between leaves, or leaves between flowers. */
  otherRed: number;
  otherGreen: number;
  otherBlue: number;
  berryRed: number;
  berryGreen: number;
  berryBlue: number;
}

export interface TwigLook extends Partial<Omit<TwigVars, "leaf" | "wide">> {
  metres: number;
  rows: number;
  leaf: number;
  wide: number;
  bark: string;
  other?: string;
  berry?: string;
}

/** The colour as it is on the screen. */
function partsOf(hex: string): [number, number, number] {
  const { r, g, b } = new MATHS.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, MATHS.SRGBColorSpace);
  return [r, g, b].map((value) => Number(value.toFixed(2))) as [number, number, number];
}

/** Round numbers, so plants that are nearly the same share one picture. The wood is a little darker, in the shade of its leaves. */
export function twigVars({ bark, other = "#ffffff", berry = "#ffffff", ...look }: TwigLook): TwigVars {
  const [barkRed, barkGreen, barkBlue] = partsOf(bark).map((value) => Number((value * 0.75).toFixed(2))) as [number, number, number];
  const [otherRed, otherGreen, otherBlue] = partsOf(other);
  const [berryRed, berryGreen, berryBlue] = partsOf(berry);
  const rounded = Object.fromEntries(Object.entries(look).map(([name, value]) => [name, Number(Number(value).toPrecision(3))]));
  return {
    tip: 0.7, mixed: 0.5, petals: 5, head: 0, bunch: 0, cover: 1, weep: 0, bloom: 0, thick: look.metres * 0.006, frond: 0, ...rounded, metres: look.metres, rows: look.rows, leaf: Number(look.leaf.toPrecision(3)), wide: Number(look.wide.toFixed(2)),
    barkRed, barkGreen, barkBlue, otherRed, otherGreen, otherBlue, berryRed, berryGreen, berryBlue,
  };
}

const none = () => {};
export const twigTexture = (vars: TwigVars): TextureSpec => ({ metres: vars.metres, reliefDepth: vars.leaf * 0.06, strands: "leaves", tuning: { wear: 0.3, gaps: 0.5 }, pixel: twigPixel, draw: none, relief: none, vars });

type V3 = MATHS.Vector3;
type Tint = readonly [number, number, number];
const v = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);
const UP = v(0, 1, 0);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const SHOOT_ROW = 2;

/** Triangles as plain numbers. */
class Shapes implements Pressed {
  readonly position: number[] = [];
  readonly color: number[] = [];
  readonly own: boolean;
  constructor(own: boolean) {
    this.own = own;
  }

  face(a: V3, b: V3, c: V3, tint: Tint): void {
    for (const p of [a, b, c]) {
      this.position.push(p.x, p.y, p.z);
      this.color.push(...tint);
    }
  }

  /** A round stick, seen from above: light in its middle. */
  stick(points: readonly V3[], thick: number, end: number, tint: Tint): void {
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const side = b.clone().sub(a).setY(0).normalize().cross(UP);
      const [ra, rb] = [mix(thick, end, i / (points.length - 1)), mix(thick, end, (i + 1) / (points.length - 1))];
      for (const s of [1, -1]) {
        const [ea, eb] = [a.clone().addScaledVector(side, ra * s), b.clone().addScaledVector(side, rb * s)];
        const tone = scaled(tint, s > 0 ? 1.15 : 0.7);
        this.face(a, b, eb, tone);
        this.face(a, eb, ea, tone);
      }
    }
  }
}
const scaled = ([r, g, b]: Tint, by: number): Tint => [r * by, g * by, b * by];

interface Pens {
  leaves: Shapes;
  flowers: Shapes;
  wood: Shapes;
  leafTint: Tint;
  flowerTint: Tint;
  tip: number;
  mixed: number;
  petals: number;
}

/** A leaf from its stalk to its tip, folded a little along its middle rib. A narrow one is a needle or a blade. */
function addLeaf(out: Shapes, { base, along, length, wide, tint }: { base: V3; along: V3; length: number; wide: number; tint: Tint }, { tip: sharp, mixed }: Pick<Pens, "tip" | "mixed">, rng: Rng): void {
  const tilt = wide > 0.25 ? 0.95 : 0.5;
  const face = v(rng.range(-tilt, tilt), 1, rng.range(-tilt, tilt));
  face.addScaledVector(along, -face.dot(along)).normalize();
  const across = along.clone().cross(face).normalize();
  const steps = wide > 0.25 ? 8 : 4;
  const power = mix(0.45, mix(0.55, 1.05, sharp), Math.min(wide / 0.4, 1));
  const widest = mix(1.2, 0.72, sharp);
  const bend = rng.range(-0.12, 0.12);
  const at = (i: number, s: number) => {
    const t = i / steps;
    const half = s * 0.5 * wide * Math.sin(Math.PI * Math.min(t ** widest, 1)) ** power;
    return base.clone().addScaledVector(along, t * length).addScaledVector(across, (half + bend * t * t) * length).addScaledVector(face, (Math.abs(half) * 0.4 - t * t * 0.1) * length);
  };
  const tone = rng.range(0.5, 1.4);
  const own: Tint = [tint[0] * tone * rng.range(1 - 0.2 * mixed, 1 + 0.28 * mixed), tint[1] * tone, tint[2] * tone * rng.range(1 - 0.44 * mixed, 1 + 0.1 * mixed)];
  for (const s of [1, -1]) {
    const half = scaled(own, s > 0 ? 1.08 : 0.9);
    for (let i = 0; i < steps; i++) {
      out.face(at(i, 0), at(i + 1, s), at(i, s), half);
      out.face(at(i, 0), at(i + 1, 0), at(i + 1, s), half);
    }
  }
  if (wide <= 0.25) return;
  const [foot, tip] = [at(0, 0), at(steps, 0)];
  const rib = across.multiplyScalar(length * 0.012);
  for (const p of [foot, tip]) p.addScaledVector(face, length * 0.02);
  out.face(foot.clone().add(rib), foot.clone().sub(rib), at(steps / 2, 0).addScaledVector(face, length * 0.02), scaled(own, 1.4));
}

/** Round petals around a darker heart. */
function addFlower(out: Shapes, { middle, radius, tint, petals, face }: { middle: V3; radius: number; tint: Tint; petals: number; face: V3 }, rng: Rng): void {
  const side = face.clone().cross(v(1, 0, 0.3)).normalize();
  const other = side.clone().cross(face);
  const tone = rng.range(0.72, 1.16);
  const start = rng.range(0, 6.3);
  const at = (angle: number, r: number, lift: number) => middle.clone().addScaledVector(side, Math.cos(angle) * r * radius).addScaledVector(other, Math.sin(angle) * r * radius).addScaledVector(face, lift * radius);
  const slim = 5 / petals;
  for (let k = 0; k < petals; k++) {
    const turn = start + (k / petals) * Math.PI * 2;
    const rim = [[-0.2, 0.25], [-0.56, 0.72], [-0.3, 1], [0, 0.92], [0.3, 1], [0.56, 0.72], [0.2, 0.25]].map(([a, r]) => at(turn + a! * slim, r!, 0.25 * r!));
    const petal = scaled(tint, tone * rng.range(0.9, 1.08));
    for (let i = 0; i + 1 < rim.length; i++) out.face(middle, rim[i]!, rim[i + 1]!, petal);
    out.face(at(turn - 0.6, 0.2, 0.3), at(turn + 0.6, 0.2, 0.3), middle.clone().addScaledVector(face, radius * 0.32), [tint[0] * 0.8, tint[1] * 0.42, tint[2] * 0.45]);
  }
}

const penOf = (vars: TwigVars): Pens => {
  const isBlossom = vars.bloom > 0.5;
  const other: Tint = [vars.otherRed, vars.otherGreen, vars.otherBlue];
  const plain: Tint = [1, 1, 1];
  const [first, second] = [new Shapes(false), new Shapes(true)];
  return { leaves: isBlossom ? second : first, flowers: isBlossom ? first : second, wood: new Shapes(true), leafTint: isBlossom ? other : plain, flowerTint: isBlossom ? plain : other, tip: vars.tip, mixed: vars.mixed, petals: vars.petals };
};

/** One big feathered leaf: narrow leaflets in two rows along a rib. */
function frond(row: number, vars: TwigVars): Pressed[] {
  const { metres, leaf, wide, cover } = vars;
  const rng = createRng(11 + row * 7);
  const pens = penOf(vars);
  const { leaves, wood, leafTint } = pens;
  const long = metres * 0.97;
  const pairs = Math.round(long / Math.max(leaf * wide * 2.6, long / 44));
  const at = (t: number) => v(t * long, 0, 0);
  wood.stick(Array.from({ length: 9 }, (_, i) => at(i / 8).setY(leaf * 0.06)), Math.max(leaf * 0.028, metres * 0.004), metres * 0.001, [0.5, 0.52, 0.24]);
  for (let i = 0; i < pairs; i++) {
    const t = mix(0.09, 0.99, (i + 0.5) / pairs);
    const size = leaf * Math.sin(Math.PI * mix(0.12, 0.9, t)) ** 0.7;
    for (const s of [1, -1]) {
      if (!rng.chance(mix(0.3, 1, cover))) continue;
      const along = v(mix(0.35, 1.3, t) + rng.range(-0.12, 0.12), rng.range(-0.35, 0.2), s).normalize();
      const tone = rng.range(0.75, 1.1);
      const dry = rng.chance(0.06) ? 1.35 : 1;
      addLeaf(leaves, { base: at(t + rng.range(-0.004, 0.004)), along, length: size * rng.range(0.86, 1.08), wide: Math.max(wide, 0.03) * rng.range(0.7, 0.95), tint: [leafTint[0] * tone * dry, leafTint[1] * tone, leafTint[2] * tone] }, pens, rng);
    }
  }
  return [leaves, wood];
}

/** Places on a dome that is seen from above: `x` and `z` from its middle and `y` up, in parts of its radius. */
const domeOf = (count: number) => Array.from({ length: count }, (_, k) => {
  const rise = count === 1 ? 1 : 1 - ((k + 0.5) / count) * 0.95;
  const flat = Math.sqrt(1 - rise * rise);
  return v(Math.cos(k * 2.4) * flat, rise, Math.sin(k * 2.4) * flat);
});

/** A round head of flowers with its closed inside, or one flower alone. */
function flowerHead(vars: TwigVars): Pressed[] {
  const { metres, rows, head, petals, otherRed, otherGreen, otherBlue } = vars;
  const rng = createRng(53);
  const [out, tint] = [new Shapes(true), [otherRed, otherGreen, otherBlue] as Tint];
  const all = (metres / rows / 2) * 0.96;
  const middle = v(metres - all * 1.04, 0, 0);
  const single = head < 2 ? all : all / (Math.sqrt(head) * 0.5 + 0.9);
  const dome = all - single * 0.95;
  if (head > 1) {
    const rim = Array.from({ length: 21 }, (_, i) => middle.clone().add(v(Math.cos((i / 20) * Math.PI * 2), 0, Math.sin((i / 20) * Math.PI * 2)).multiplyScalar(dome * 1.05)));
    for (let i = 0; i < 20; i++) out.face(middle, rim[i]!, rim[i + 1]!, [tint[0] * 0.5, tint[1] * 0.42, tint[2] * 0.42]);
  }
  for (const way of domeOf(head)) {
    addFlower(out, { middle: middle.clone().addScaledVector(way, dome * rng.range(0.94, 1.04)), radius: single, tint: scaled(tint, mix(0.72, 1.08, way.y)), petals, face: way.clone().add(v(0, 0.5, 0)).normalize() }, rng);
  }
  return [out];
}

/** Berries on their stalks, light where they look up. */
function berryBunch(vars: TwigVars): Pressed[] {
  const { metres, rows, bunch, berryRed, berryGreen, berryBlue } = vars;
  const rng = createRng(59);
  const [out, wood] = [new Shapes(true), new Shapes(true)];
  const all = (metres / rows / 2) * 0.96;
  const middle = v(metres - all * 1.04, 0, 0);
  const radius = bunch < 2 ? all * 0.7 : all / (2.05 + 0.5 * Math.sqrt(bunch));
  for (let k = 0; k < bunch; k++) {
    const reach = bunch > 1 ? radius * (0.75 + 0.55 * Math.sqrt(k)) : 0;
    const at = middle.clone().add(v(Math.cos(k * 2.4) * reach, radius * rng.range(0.6, 1.8), Math.sin(k * 2.4) * reach));
    wood.stick([v(metres - all * 2, 0, 0), at.clone().setY(0)], radius * 0.12, radius * 0.1, [vars.barkRed, vars.barkGreen, vars.barkBlue]);
    const tone = rng.range(0.8, 1.15);
    const ring = (r: number, turn: number) => at.clone().add(v(Math.cos(turn) * r, Math.sqrt(1 - r * r), Math.sin(turn) * r).multiplyScalar(radius));
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
      for (const [low, high, light] of [[0.75, 1, 0.55], [0.35, 0.75, 0.9], [0, 0.35, 1.25]] as const) {
        const tint: Tint = [berryRed * tone * light, berryGreen * tone * light, berryBlue * tone * light];
        out.face(ring(low, a), ring(high, a), ring(high, b), tint);
        out.face(ring(low, a), ring(high, b), ring(low, b), tint);
      }
    }
    out.face(ring(0.16, 0), ring(0.16, 2), ring(0.16, 4), [0.2, 0.14, 0.1]);
  }
  return [wood, out];
}

/** The end of a branch with all its side twigs, leaves, needles and flowers, seen from above. */
function twig(row: number, vars: TwigVars): Pressed[] {
  if (vars.frond > 0) return frond(row, vars);
  if (vars.bunch > 0 && row === vars.rows - 1) return berryBunch(vars);
  if (vars.head > 0 && row === vars.rows - (vars.bunch > 0 ? 2 : 1)) return flowerHead(vars);
  const { metres, rows, leaf, wide, cover, weep, bloom, thick } = vars;
  const rng = createRng(31 + row * 17);
  const pens = penOf(vars);
  const { leaves, flowers, wood, leafTint, flowerTint } = pens;
  const bark: Tint = [vars.barkRed, vars.barkGreen, vars.barkBlue];
  const isShoot = row === SHOOT_ROW;
  const isNeedle = wide < 0.2;
  // Needles stand close all along a twig, leaves have room between them.
  const spacing = leaf * mix(0.05, Math.min(Math.max(wide * 0.85, 0.2), 0.45), Math.min(Math.max((wide - 0.05) / 0.09, 0), 1)) * (isShoot ? 1.7 : 1) * (1 + weep * 0.15);
  const long = metres - leaf * (cover > 0 ? 0.8 : 0.1);
  const half = metres / rows / 2;
  const phase = rng.range(0, 6);
  const at = (t: number) => v(t * long, 0, Math.sin(t * 5 + phase) * half * 0.16 * t);

  const grow = (base: V3, way: V3, turn: number) => {
    if (!rng.chance(cover)) return;
    if (rng.chance(bloom)) {
      for (let i = rng.int(1, 3); i > 0; i--) {
        const middle = base.clone().add(v(rng.range(-0.3, 0.3), rng.range(0.05, 0.3), rng.range(-0.3, 0.3)).multiplyScalar(leaf));
        addFlower(flowers, { middle, radius: leaf * rng.range(0.24, 0.34), tint: flowerTint, petals: vars.petals, face: v(rng.range(-0.8, 0.8), 1, rng.range(-0.8, 0.8)).normalize() }, rng);
      }
      return;
    }
    const along = way.clone().applyAxisAngle(UP, turn);
    along.y += rng.range(-0.2, 0.45);
    addLeaf(leaves, { base, along: along.normalize(), length: leaf * rng.range(0.7, 1.1), wide: Math.max(wide, (metres / leaf) * 0.0036), tint: leafTint }, pens, rng);
  };
  /** Leaves in turn on both sides, and a bunch at the end. */
  const clothe = (points: readonly V3[], from: number) => {
    const length = points.reduce((sum, p, i) => sum + (i ? p.distanceTo(points[i - 1]!) : 0), 0);
    const nodes = Math.min(Math.ceil(length / spacing), 200);
    const open = mix(isNeedle ? 0.75 : 0.95, 0.4, weep);
    for (let i = 0; i < nodes; i++) {
      const t = mix(from, 1, (i + rng.range(0.1, 0.9)) / nodes) * (points.length - 1);
      const low = Math.min(Math.floor(t), points.length - 2);
      const [a, b] = [points[low]!, points[low + 1]!];
      grow(a.clone().lerp(b, t - low), b.clone().sub(a).normalize(), (i % 2 === 0 ? 1 : -1) * open * rng.range(0.55, 1.35));
    }
    const [last, end] = [points.at(-2)!, points.at(-1)!];
    const ends = isNeedle ? 7 : isShoot ? 2 : 4;
    for (let i = 0; i < ends; i++) grow(end.clone(), end.clone().sub(last).normalize(), ((i + 0.5) / ends - 0.5) * (isNeedle ? 1.4 : 2.2));
  };

  const axis = Array.from({ length: 9 }, (_, i) => at(i / 8));
  wood.stick(axis, thick * (isNeedle ? 0.75 : 1), thick * 0.3, bark);
  clothe(axis, isNeedle ? 0.05 : 0.3);
  const gap = leaf * mix(isNeedle ? 0.8 : 1.5, 2.8, weep) * (isShoot ? 1.9 : 1);
  const sides = Math.min(Math.max(Math.round((long / gap) * 2), 6), 70);
  for (let i = 0; i < sides; i++) {
    const t = 0.05 + ((i + rng.range(0.1, 0.9)) / sides) * 0.9;
    const angle = mix(0.95, 0.2, weep) * rng.range(0.75, 1.2);
    const room = Math.max(half - leaf * mix(0.55, 0.3, weep), half * 0.3) * Math.min(0.55 + t * 2, 1) * (1.12 - t * 0.7) * (isShoot ? 0.5 : 1);
    const reach = Math.min(room / Math.sin(angle), long * (1 - t) + leaf * 0.4) * rng.range(isNeedle ? 0.7 - weep * 0.35 : 0.35, 1.1);
    const way = v(Math.cos(angle), rng.range(-0.15, 0.25), Math.sin(angle) * (i % 2 === 0 ? 1 : -1));
    const from = at(t);
    const points = [0, 0.35, 0.7, 1].map((s) => from.clone().addScaledVector(way, s * reach).add(v(s * s * reach * 0.12, 0, 0)));
    wood.stick(points, thick * (isNeedle ? 0.3 : 0.5), thick * (isNeedle ? 0.12 : 0.22), bark);
    clothe(points, isNeedle ? 0 : 0.25);
    // Without leaves the fine twigs are the picture.
    if (cover > 0.3) continue;
    for (const s of [0.35, 0.65]) wood.stick([from.clone().addScaledVector(way, s * reach), from.clone().addScaledVector(way, s * reach).add(v(rng.range(0.4, 1), 0, rng.range(-0.9, 0.9)).multiplyScalar(reach * 0.4))], thick * 0.3, thick * 0.15, bark);
  }
  return [leaves, flowers, wood];
}

const twigPixel: Pixel = (x, y, noise, base, vars) => {
  const own = vars as TwigVars;
  return pressedPixel(pressed("twig", vars, own.metres, own.rows, (row) => twig(row, own)), x, y, noise, base);
};
