/**
 * The brush of a style. It paints light and shadow of the form into the tint of each part, point by point: a slow gradient, light edges,
 * dark hollows and a few long strokes along the part. The picture is the one of patches.ts, so every target that shows patterns shows it.
 */
import type * as MATHS from "../maths/index.ts";
import { bodiesOf, type Body, type Role } from "./areas.ts";
import type { Part } from "./mesh.ts";
import { foldHeights } from "./folds.ts";
import { recolorOf, type Palette, type Recolor } from "./palette.ts";
import { MOST_PATCHED, PATCH_RANGE, PATCH_SIZE, patchesOf, type Patches, settled } from "./patches.ts";
import { FormShade } from "./shade.ts";

type Rgb = readonly [number, number, number];
export interface Brush {
  /** The tint at the top and at the foot of each body, and of the whole object. White is no change. */
  top: Rgb;
  foot: Rgb;
  /** How much of the gradient belongs to each body, and the rest to the object. */
  each: number;
  /** Strength of light edges and dark hollows, and the tint of the deepest hollow. */
  edge: number;
  hollow: number;
  deep: Rgb;
  /** Width of a painted edge as a share of the object. */
  reach: number;
  /** Strength of the strokes, and their width as a share of the object. */
  strokes: number;
  stroke: number;
  /** How far the tones of two bodies lie apart. */
  tones: number;
  /** Gradient and shade come in so many clean steps. 0 is smooth. */
  steps: number;
  /** What shows where the edges are rubbed off, and how much of them. */
  bare?: { color: string; amount: number };
  /** Rings in this colour on the cut ends of long bodies. */
  ends?: string;
  /** The cut edge of folded card: its colour, and its width as a share of the object. */
  fold?: { color: string; width: number };
}

const clamp = (x: number) => Math.min(Math.max(x, 0), 1);
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function random(a: number, b: number, c: number): number {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** One long stroke of the brush for each cell. Its sides are soft, its ends thin out, and it gives -1 to 1. */
function strokeAt(across: number, along: number, seed: number): number {
  const wave = across + Math.sin(along * 1.7 + seed) * 0.12;
  const row = Math.floor(wave);
  const shifted = along + random(row, seed, 3) * 7;
  const place = Math.floor(shifted);
  const [side, end] = [wave - row, shifted - place];
  const tone = random(row, place, seed) * 2 - 1;
  // Only the strong ones are painted. The rest is the calm ground.
  if (Math.abs(tone) < 0.45) return 0;
  const ends = ease(end / 0.3) * ease((1 - end) / 0.35);
  const width = 0.5 * Math.sqrt(ends);
  return Math.sign(tone) * ends * ease((width - Math.abs(side - 0.5)) / 0.16 + 0.2);
}

/** Roles that are too small for strokes. */
const PLAIN: ReadonlySet<Role> = new Set(["detail", "thin", "face", "sign"]);
const linearOf = (hex: string): Rgb => [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2) as unknown as Rgb;
/** The colour of the material before and after its style, and what brings one to the other. */
interface Base {
  old: Rgb;
  now: Rgb;
  recolor: Recolor | null;
}
/** Uneven spots about as large as `x` counts, -1 to 1. */
const spots = (x: number, y: number, z: number) => Math.sin(x * 1.7 + Math.sin(y * 2.3 + z)) * Math.sin(y * 1.9 + Math.sin(z * 2.1 + x)) * 0.6 + Math.sin(z * 4.3 + x * 3.1 + Math.sin(y * 5.2)) * 0.4;
interface Ground {
  low: number;
  tall: number;
  size: number;
}

/** The most steps of the net for the shade along one side of a triangle. */
const NET = 48;

/** Paints one part. `base` is the colour of its material: a light edge on black iron must be much lighter than the iron. */
class Painter {
  readonly gain: number;
  private readonly owner: Int32Array;
  private readonly lift: number[];
  private readonly found = new Float32Array(2);
  private readonly net = { face: -1, steps: 1, edge: new Float32Array((NET + 1) ** 2), hollow: new Float32Array((NET + 1) ** 2), spot: new Float32Array(6), out: new Float32Array(2) };
  private readonly part: Part;
  private readonly bodies: readonly Body[];
  private readonly brush: Brush;
  private readonly ground: Ground;
  private readonly shade: FormShade;
  private readonly base: Base;
  private readonly folds: Float32Array | null;
  private readonly extra: Record<"bare" | "ends" | "fold", Rgb | null>;
  constructor(part: Part, bodies: readonly Body[], { brush, ground, shade }: { brush: Brush; ground: Ground; shade: FormShade }, base: Base) {
    [this.part, this.bodies, this.brush, this.ground, this.shade] = [part, bodies, brush, ground, shade];
    this.owner = new Int32Array(part.position.length / 9);
    bodies.forEach(({ faces }, b) => faces.forEach((face) => (this.owner[face / 9] = b)));
    // Towards a lighter tone of the same colour, a little to the warm side.
    this.base = base;
    this.folds = brush.fold ? foldHeights(part.position) : null;
    // A tint is what the material must be multiplied with.
    const over = (hex: string | undefined) => (hex ? (linearOf(hex).map((x, k) => x / Math.max(base.now[k]!, 0.004)) as unknown as Rgb) : null);
    this.extra = { bare: over(brush.bare?.color), ends: over(brush.ends), fold: over(brush.fold?.color) };
    this.lift = base.now.map((x, k) => Math.min((Math.max(x, 0.012) ** 0.62 * [1.06, 1, 0.9][k]!) / Math.max(x, 0.012), 7));
    const most = Math.max(1, this.strongest(), ...Object.values(this.extra).flatMap((one) => one ?? []).map((x) => x / Math.max(...brush.top, 1)));
    this.gain = Math.max(1, (most * Math.max(...brush.top, 1) * (1 + brush.edge * (Math.max(...this.lift) - 1)) * (1 + brush.tones)) / PATCH_RANGE);
  }

  /** Edge and hollow change slowly, so they are measured on a net over the triangle, and the points between take the mean. */
  private shadeAt(face: number, b: number, c: number): void {
    const { net, found, part: { position: p } } = this;
    if (net.face !== face) {
      const i = face * 9;
      const side = Math.max(Math.hypot(p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!), Math.hypot(p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!));
      [net.face, net.steps] = [face, Math.min(Math.max(Math.ceil(side / (this.shade.apart * 0.8)), 1), NET)];
      net.edge.fill(-1, 0, (net.steps + 1) ** 2);
    }
    const { steps, edge, hollow } = net;
    const [x, y] = [clamp(b) * steps, clamp(c) * steps];
    const [x0, y0] = [Math.min(Math.floor(x), steps - 1), Math.min(Math.floor(y), steps - 1)];
    const [fx, fy] = [x - x0, y - y0];
    let [sharp, deep] = [0, 0];
    for (let k = 0; k < 4; k++) {
      const [nx, ny] = [x0 + (k & 1), y0 + (k >> 1)];
      const weight = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy);
      if (weight === 0) continue;
      const at = ny * (steps + 1) + nx;
      if (edge[at]! < 0) this.measure(at, nx / steps, ny / steps);
      sharp += edge[at]! * weight;
      deep += hollow[at]! * weight;
    }
    [found[0], found[1]] = [sharp, deep];
  }
  private measure(at: number, b: number, c: number): void {
    const { net, part: { position, normal } } = this;
    const [i, a] = [net.face * 9, 1 - b - c];
    for (let k = 0; k < 3; k++) {
      net.spot[k] = position[i + k]! * a + position[i + 3 + k]! * b + position[i + 6 + k]! * c;
      net.spot[k + 3] = normal[i + k]! * a + normal[i + 3 + k]! * b + normal[i + 6 + k]! * c;
    }
    if (b === 1 && c === 1) {
      // Beyond the triangle, where nothing is to measure: the plane through its three corners.
      for (const [x, y] of [[0, 0], [1, 0], [0, 1]] as const) if (net.edge[y * (net.steps + 1) * net.steps + x * net.steps]! < 0) this.measure((y * (net.steps + 1) + x) * net.steps, x, y);
      const [p0, p1, p2] = [0, net.steps, net.steps * (net.steps + 1)];
      [net.edge[at], net.hollow[at]] = [clamp(net.edge[p1]! + net.edge[p2]! - net.edge[p0]!), clamp(net.hollow[p1]! + net.hollow[p2]! - net.hollow[p0]!)];
      return;
    }
    if ((b === 0 || b === 1) && (c === 0 || c === 1)) this.shade.atCorner(net.spot, net.out);
    else this.shade.at(net.spot, net.out);
    [net.edge[at], net.hollow[at]] = [net.out[0]!, net.out[1]!];
  }

  /** The strongest tint before light and shadow. */
  private strongest(): number {
    const { color, patches } = this.part;
    let most = 0;
    if (!this.base.recolor) {
      for (const x of color) most = Math.max(most, x);
      return patches ? Math.max(most, patches.gain * PATCH_RANGE) : most;
    }
    const tint = new Float32Array(3);
    const count = patches ? patches.pixels.length / 4 : color.length / 3;
    for (let i = 0; i < count; i += patches ? 7 : 1) {
      for (let k = 0; k < 3; k++) tint[k] = patches ? (patches.pixels[i * 4 + k]! / 255) ** 2 * PATCH_RANGE * patches.gain : color[i * 3 + k]!;
      this.recolor(tint);
      most = Math.max(most, tint[0]!, tint[1]!, tint[2]!);
    }
    return most * 1.05;
  }
  private recolor(tint: Float32Array): void {
    const { old, now, recolor } = this.base;
    if (!recolor) return;
    for (let k = 0; k < 3; k++) tint[k] = tint[k]! * old[k]!;
    recolor(tint, tint);
    for (let k = 0; k < 3; k++) tint[k] = tint[k]! / Math.max(now[k]!, 0.004);
  }

  tint(spot: Float32Array, tint: Float32Array, face: number, b: number, c: number): void {
    const { brush, ground, part } = this;
    if (part.patches) oldTint(part.patches, tint, face, b, c);
    this.recolor(tint);
    const index = this.owner[face]!;
    const { mark, low, high } = this.bodies[index]!;
    this.shadeAt(face, b, c);
    if (this.extra.ends) this.cutEnds(spot, tint, index);
    if (this.extra.bare) this.rub(spot, tint, this.found[0]! * (mark.role === "face" ? 0 : 1));
    const own = (spot[1]! - low[1]) / Math.max(high[1] - low[1], ground.size * 0.02);
    const whole = (spot[1]! - ground.low) / ground.tall;
    // What looks up takes light from the sky, also on a flat top.
    let rise = clamp(mix(whole, own, brush.each) * 0.8 + 0.1 + spot[4]! * 0.18);
    let [edge, hollow] = [this.found[0]!, this.found[1]!];
    if (brush.steps > 0) [rise, edge, hollow] = [rise, edge, hollow].map((x) => stepped(x, brush.steps)) as [number, number, number];
    edge *= brush.edge * (mark.role === "soft" || mark.role === "face" ? 0.35 : 1) * (0.75 + 0.25 * spot[4]!) * (1 - hollow);
    hollow *= brush.hollow * (mark.role === "face" ? 0.4 : 1);
    const tone = 1 + brush.tones * (random(index, 11, 5) * 2 - 1);
    const warm = brush.tones * 0.5 * (random(index, 7, 9) * 2 - 1);
    const stroke = PLAIN.has(mark.role) ? 0 : brush.strokes * this.strokes(spot, face, b, c, index);
    for (let k = 0; k < 3; k++) {
      let value = tint[k]! * mix(brush.foot[k]!, brush.top[k]!, ease(rise)) * tone * (1 + warm * (1 - k));
      value *= mix(1, brush.deep[k]!, hollow);
      value *= stroke > 0 ? 1 + stroke * [0.42, 0.36, 0.26][k]! : 1 + stroke * [0.36, 0.38, 0.28][k]!;
      tint[k] = value * mix(1, this.lift[k]!, clamp(edge));
    }
    if (this.folds) this.cutFold(tint, face, b, c);
  }

  /** Paint goes at the edges, in uneven places. */
  private rub(spot: Float32Array, tint: Float32Array, edge: number): void {
    const { brush: { bare }, ground: { size }, extra } = this;
    const s = 26 / size;
    const gone = ease((edge * 1.25 + 0.3 * spots(spot[0]! * s, spot[1]! * s, spot[2]! * s) - 1 + bare!.amount) / 0.22);
    for (let k = 0; k < 3; k++) tint[k] = mix(tint[k]!, extra.bare![k]!, gone);
  }
  /** Rings of the year where a long body ends. */
  private cutEnds(spot: Float32Array, tint: Float32Array, index: number): void {
    const { axes, half, middle, mark, isRing } = this.bodies[index]!;
    if (isRing || mark.role === "face" || half[0] < half[1] * 1.7 || half[1] < this.ground.size * 0.012) return;
    const facing = Math.abs(spot[3]! * axes[0][0] + spot[4]! * axes[0][1] + spot[5]! * axes[0][2]);
    if (facing < 0.75) return;
    const out = [0, 1, 2].map((k) => spot[k]! - middle[k]!);
    const [x, y] = [1, 2].map((a) => out[0]! * axes[a]![0] + out[1]! * axes[a]![1] + out[2]! * axes[a]![2]) as [number, number];
    const ring = 0.86 + 0.14 * Math.sin((Math.hypot(x * 0.9 + half[1] * 0.12, y) / half[1]) * 17);
    for (let k = 0; k < 3; k++) tint[k] = mix(tint[k]!, this.extra.ends![k]! * ring ** (1 + k * 0.5), ease((facing - 0.75) / 0.12));
  }
  private cutFold(tint: Float32Array, face: number, b: number, c: number): void {
    const wide = this.brush.fold!.width * this.ground.size;
    let near = Infinity;
    for (const [k, part] of [1 - b - c, b, c].entries()) if (this.folds![face * 3 + k]! > 0) near = Math.min(near, Math.max(part, 0) * this.folds![face * 3 + k]!);
    if (near > wide * 1.3) return;
    const cover = ease((wide * 1.3 - near) / (wide * 0.5));
    for (let k = 0; k < 3; k++) tint[k] = mix(tint[k]!, this.extra.fold![k]!, cover);
  }

  /** Along a plank, round a band, and with the texture on everything else. */
  private strokes(spot: Float32Array, face: number, b: number, c: number, index: number): number {
    const { axes, half, middle, isRing } = this.bodies[index]!;
    const width = Math.min(this.ground.size * this.brush.stroke, Math.max(half[1], half[2]) * 0.7);
    const out = [spot[0]! - middle[0], spot[1]! - middle[1], spot[2]! - middle[2]];
    const on = (k: 0 | 1 | 2) => out[0]! * axes[k][0] + out[1]! * axes[k][1] + out[2]! * axes[k][2];
    let across: number;
    let along: number;
    if (isRing) [across, along] = [on(2), Math.atan2(on(1), on(0)) * half[0]];
    else if (half[0] > half[1] * 1.9) {
      const facing = Math.abs(spot[3]! * axes[2][0] + spot[4]! * axes[2][1] + spot[5]! * axes[2][2]);
      [across, along] = [on(facing > 0.6 ? 1 : 2), on(0)];
    } else {
      const { uv } = this.part;
      const [i, a] = [face * 6, 1 - b - c];
      across = uv[i]! * a + uv[i + 2]! * b + uv[i + 4]! * c;
      along = uv[i + 1]! * a + uv[i + 3]! * b + uv[i + 5]! * c;
    }
    return strokeAt(across / width, along / (width * 7), index % 97) + 0.5 * strokeAt(across / width / 0.45 + 9, along / (width * 4), (index % 89) + 100);
  }
}

/** Clean steps with a short soft edge. */
function stepped(x: number, steps: number): number {
  const at = x * steps;
  const down = Math.floor(at);
  return clamp((down + ease((at - down - 0.42) / 0.16)) / steps);
}

function oldTint({ uv, pixels, gain }: Patches, tint: Float32Array, face: number, b: number, c: number): void {
  const [i, a] = [face * 6, Math.max(1 - b - c, 0)];
  const at = (k: number) => Math.min(Math.floor((uv[i + k]! * a + uv[i + 2 + k]! * b + uv[i + 4 + k]! * c) * PATCH_SIZE), PATCH_SIZE - 1);
  const from = (at(1) * PATCH_SIZE + at(0)) * 4;
  for (let k = 0; k < 3; k++) tint[k] = (pixels[from + k]! / 255) ** 2 * PATCH_RANGE * gain;
}

/** Without a picture, for forms that a game loads in steps: the corners take the paint. */
function paintCorners(part: Part, painter: Painter): void {
  const [spot, tint] = [new Float32Array(6), new Float32Array(3)];
  for (let i = 0; i < part.color.length; i += 3) {
    for (let k = 0; k < 3; k++) [spot[k], spot[k + 3], tint[k]] = [part.position[i + k]!, part.normal[i + k]!, part.color[i + k]!];
    const corner = (i / 3) % 3;
    painter.tint(spot, tint, Math.floor(i / 9), corner === 1 ? 1 : 0, corner === 2 ? 1 : 0);
    part.color.set(tint, i);
  }
}

export interface PaintWish {
  colorOf(part: Part): MATHS.Color;
  /** Parts that shine, flow or are cut out keep their own tint. */
  isPlain(part: Part): boolean;
  /** No pictures, only corners. */
  bare?: boolean;
  /** The tints from before do not count. */
  plain?: boolean;
  palette?: Palette | undefined;
  /** Keeps the measured form of an object. The one with fewer triangles has the same edges and hollows. */
  kept?: { shade?: FormShade };
}
/** Points of all pictures of one object together. More would only take time. */
const POINTS = 170_000;
export function paintForm<T extends Part>(parts: T[], brush: Brush, { colorOf, isPlain, bare = false, plain = false, palette, kept = {} }: PaintWish): T[] {
  const solid = parts.filter((part) => !isPlain(part));
  if (solid.length === 0) return parts;
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  let area = 0;
  for (const { position: p } of solid) for (let i = 0; i < p.length; i += 9) {
    for (let c = 0; c < 9; c++) [low[c % 3], high[c % 3]] = [Math.min(low[c % 3]!, p[i + c]!), Math.max(high[c % 3]!, p[i + c]!)];
    area += Math.hypot(p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!) * Math.hypot(p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!) * 0.5;
  }
  const size = Math.max(...high.map((x, k) => x - low[k]!));
  const ground = { low: low[1]!, tall: Math.max(high[1]! - low[1]!, size * 0.05), size };
  const shade = (kept.shade ??= new FormShade(solid, size * brush.reach));
  const recolor = palette ? recolorOf(palette) : null;
  const baseOf = (part: Part): Base => {
    const old = colorOf(part).toArray() as [number, number, number];
    const now: [number, number, number] = [...old];
    recolor?.(old, now);
    return { old, now, recolor };
  };
  const point = Math.max(Math.sqrt(area / POINTS), size / 700);
  return parts.map((whole) => {
    let part = whole;
    if (isPlain(part)) return part;
    if (plain) part = { ...part, color: part.color.fill(1), patches: undefined };
    if (part.patches) settled(part.patches);
    const painter = new Painter(part, bodiesOf(part, size), { brush, ground, shade }, baseOf(part));
    if (!bare && part.position.length / 9 <= MOST_PATCHED) return { ...part, patches: patchesOf(part, painter, point) };
    paintCorners(part, painter);
    return part;
  });
}
