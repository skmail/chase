/** The rock breaks along its layers and joints. This turns the large form into blocks, beds or columns. */
import { createForm, opened, type Form, type FormSettings } from "./form.ts";
import { chance, clamp, cloud, mix, remembered, step } from "./noise.ts";
import type { Run } from "./run.ts";

export type Kind = "sandstone" | "granite" | "basalt" | "chalk" | "slate" | "red sandstone" | "limestone" | "lava" | "ice";
type Point = readonly [number, number, number];
interface Nature {
  /** How far a block stands out of the large form or back from it, for large and for small blocks. */
  large: number;
  small: number;
  /** The same up and down, along the layers. */
  flat: number;
  /** Turn of the joints against the face, in radians. */
  turn: number;
  /** How crooked the broken faces are. */
  crooked: number;
  /** How far soft layers stand back, in metres. */
  soft: number;
}
export const NATURES: Record<Kind, Nature> = {
  sandstone: { large: 0.36, small: 0.3, flat: 0.45, turn: 0.32, crooked: 0.09, soft: 0.42 },
  granite: { large: 0.34, small: 0.24, flat: 0.5, turn: 0.5, crooked: 0.17, soft: 0.05 },
  basalt: { large: 1, small: 0, flat: 0.55, turn: 0, crooked: 0, soft: 0 },
  chalk: { large: 0.34, small: 0.3, flat: 0.22, turn: 0.7, crooked: 0.26, soft: 0.12 },
  slate: { large: 0.34, small: 0.36, flat: 0.7, turn: 0.42, crooked: 0.12, soft: 0.14 },
  "red sandstone": { large: 0.36, small: 0.26, flat: 0.5, turn: 0.28, crooked: 0.07, soft: 0.55 },
  limestone: { large: 0.36, small: 0.28, flat: 0.55, turn: 0.36, crooked: 0.1, soft: 0.22 },
  lava: { large: 0.3, small: 0.42, flat: 0.3, turn: 0.62, crooked: 0.3, soft: 0.16 },
  ice: { large: 0.42, small: 0.12, flat: 0.12, turn: 0.2, crooked: 0.16, soft: 0.05 },
};
/** The slope of loose stones: about 35 degrees. */
export const LOOSE = Math.tan((35 * Math.PI) / 180);

export interface RockSettings extends FormSettings {
  kind: Kind;
  /** Thickness of a layer and size of a block in metres. */
  layer: number;
  block: number;
  strong: number;
  /** In radians. */
  tilt: number;
  broken: number;
  cracks: number;
  /** Height of the loose stones at the rock, in metres. */
  scree: number;
  foot: number;
}

/** Where a wall of irregular joints has its next ones: the cell of `t`, its middle and its half width. */
class Joints {
  index = 0;
  middle = 0;
  half = 0;
  find(at: number, width: number, uneven: number, row: number, seed: number, group = 1): void {
    const t = at / width;
    const joint = (i: number) => i + uneven * chance(i, row, 7, seed);
    let i = Math.floor(t);
    if (t < joint(i)) i--;
    else if (t >= joint(i + 1)) i++;
    this.index = Math.floor(i / group);
    const low = joint(this.index * group);
    const high = joint(this.index * group + group);
    this.middle = ((low + high) / 2) * width;
    this.half = ((high - low) / 2) * width;
  }
}

/** Holes that rain dissolved, in rows along the layers: metres that the face lies further in. */
function holes(s: number, y: number, seed: number): number {
  const [wide, high] = [1.25, 0.95];
  const [i0, k0] = [Math.floor(s / wide), Math.floor(y / high)];
  let deep = 0;
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const size = 0.12 + 0.44 * Math.max(chance(i, k, 41, seed), 0) ** 0.7;
      const [ds, dy] = [s - (i + 0.5 + 0.4 * chance(i, k, 42, seed)) * wide, y - (k + 0.5 + 0.3 * chance(i, k, 43, seed)) * high];
      deep = Math.max(deep, size * 1.25 * (1 - (ds * ds) / (size * size * 1.7) - (dy * dy) / (size * size * 0.7)));
    }
  }
  return deep;
}

/** For a piece with its own large form. Where `calm` is 1 the form stays as it is, without blocks. */
interface Given {
  form: Form;
  calm?: Form;
}

/** One rock mass. Two of them are blended near the ends of a piece that joins others. */
export class Mass {
  readonly form: Form;
  private readonly calm: Form | undefined;
  private readonly r: RockSettings;
  private readonly seed: number;
  private readonly beds: number;
  private readonly axes: readonly [Point, Point, Point];
  private readonly found = { bed: new Joints(), group: new Joints(), u: new Joints(), v: new Joints() };

  constructor(r: RockSettings, axes: readonly [Point, Point, Point], seed: number, beds: number, given?: Given) {
    this.r = r;
    this.calm = given?.calm;
    this.seed = seed;
    this.beds = beds;
    this.axes = axes;
    this.form = given?.form ?? createForm(r, seed);
  }

  at(s: number, y: number, z: number): number {
    const calm = this.calm?.(s, y, z) ?? 0;
    if (calm > 0.99) return this.form(s, y, z);
    const value = this.broken(s, y, z);
    return calm > 0 ? mix(value, this.form(s, y, z), calm) : value;
  }

  private broken(s: number, y: number, z: number): number {
    if (this.r.kind === "limestone") return this.blocks(s, y, z) + holes(s, y, this.seed);
    return this.r.kind === "basalt" ? this.columns(s, y, z) : this.blocks(s, y, z);
  }

  private blocks(s: number, y: number, z: number): number {
    const { r, seed, beds, found } = this;
    const nature = NATURES[r.kind];
    const [U, B, V] = this.axes;
    const bend = Math.min(r.block * 0.1, 0.14);
    const wob = bend * cloud(s, y, z, 0.9, seed + 3);
    const u = s * U[0] + y * U[1] + z * U[2] + wob;
    const v = s * V[0] + y * V[1] + z * V[2] - wob;
    const q = s * B[0] + y * B[1] + z * B[2] + r.layer * 0.16 * cloud(s, y * 0.3, z, 3.3, beds + 4);
    const { bed, group, u: ju, v: jv } = found;
    bed.find(q, r.layer, 0.4, 0, beds);
    group.find(q, r.layer, 0.4, 0, beds, 3);
    const size = r.block;
    const amount = r.broken * 1.35;
    let [ds, dq, dv, extra] = [0, 0, 0, 0];

    ju.find(u, size * 2.6, 0.3, 1, seed);
    jv.find(v, size * 2.2, 0.3, 2, seed);
    const open = r.cracks > 0 ? 0.32 * r.cracks * Math.max(1 - (ju.half - Math.abs(u - ju.middle)) / (0.1 + 0.08 * r.cracks), 0) * (chance(ju.index, 5, 5, seed) > 0.2 - r.cracks ? 1 : 0) : 0;
    let share = clamp(nature.large * amount, 0, 0.92);
    ds += share * (ju.middle - u + 0.4 * ju.half * chance(ju.index, group.index, jv.index, seed + 11));
    dv += share * (jv.middle - v + 0.4 * jv.half * chance(ju.index, group.index, jv.index, seed + 12));
    dq += share * nature.flat * (group.middle - q);
    extra += nature.crooked * amount * (chance(ju.index, group.index, jv.index, seed + 13) * (u - ju.middle) + 0.7 * chance(ju.index, group.index, jv.index, seed + 14) * (q - group.middle)) * 0.8;

    ju.find(u, size, 0.32, bed.index, seed + 21);
    jv.find(v, size * 0.9, 0.32, bed.index, seed + 22);
    share = clamp(nature.small * amount, 0, 0.9);
    const own = chance(ju.index, bed.index, jv.index, seed + 23);
    ds += share * (ju.middle - u + 0.5 * ju.half * own);
    dv += share * (jv.middle - v + 0.5 * jv.half * chance(ju.index, bed.index, jv.index, seed + 24));
    dq += share * nature.flat * (bed.middle - q);
    extra += nature.crooked * amount * (own * (u - ju.middle) + chance(ju.index, bed.index, jv.index, seed + 25) * (q - bed.middle));

    // Soft layers stand back, and the edges of hard ones are worn round.
    const hard = chance(bed.index, 6, 6, beds) * 0.5 + 0.5;
    const edge = 1 - Math.min((bed.half - Math.abs(q - bed.middle)) / Math.max(Math.min(bed.half, 0.35), 0.05), 1);
    const reach = Math.min(1, r.height / 3, r.depth / 2);
    extra += r.strong * reach * (nature.soft * (1 - hard) ** 1.5 * Math.min(1, 0.5 + r.layer) + edge * edge * (0.02 + 0.13 * r.worn) * (0.4 + 0.6 * hard) * Math.min(1, r.layer * 1.6));
    // A change of the whole point by the same share keeps faces in line with the large form.
    const calm = r.joins ? 1 : mix(0.35, 1, step(0, 1.6, r.length / 2 - Math.abs(s)));
    const [a, b, c] = [ds * calm, dq, dv];
    return this.form(s + a * U[0] + b * B[0] + c * V[0], y + a * U[1] + b * B[1] + c * V[1], z + a * U[2] + b * B[2] + c * V[2]) + extra + open;
  }

  /** Six-sided columns that stand side by side. Each one ends in a level break. */
  private columns(s: number, y: number, z: number): number {
    const { r, seed, beds, found } = this;
    const [U, B, V] = this.axes;
    const [u, q, v] = [s * U[0] + y * U[1] + z * U[2], s * B[0] + y * B[1] + z * B[2], s * V[0] + y * V[1] + z * V[2]];
    const wide = r.block * 0.42;
    const deep = wide * 0.866;
    const row = Math.round(v / deep);
    let [best, bu, bv, column, line] = [Infinity, 0, 0, 0, 0];
    for (let k = row - 1; k <= row + 1; k++) {
      const shift = (k & 1) * 0.5;
      const i0 = Math.round(u / wide - shift);
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const cu = (i + shift + 0.17 * chance(i, k, 1, seed)) * wide;
        const cv = k * deep + 0.17 * wide * chance(i, k, 2, seed);
        const away = (u - cu) ** 2 + (v - cv) ** 2;
        if (away < best) [best, bu, bv, column, line] = [away, cu, cv, i, k];
      }
    }
    found.bed.find(q, r.layer, 0.3, column * 31 + line, beds);
    const lift = chance(column, line, 3, seed);
    // Some break off early, and few stand proud.
    const drop = r.broken * (0.34 * lift + 0.4 * Math.max(-lift - 0.5, 0) * r.layer);
    const share = NATURES.basalt.flat;
    const height = q - drop * Math.min(1, r.height / 4) + share * (found.bed.middle - q);
    const back = 0.12 * r.strong * wide * chance(column, line, found.bed.index, seed + 8);
    return this.form(bu * U[0] + height * B[0] + bv * V[0], bu * U[1] + height * B[1] + bv * V[1], bu * U[2] + height * B[2] + bv * V[2]) + back;
  }
}

/** Everything that the mesh, the colours and the parts on the rock want to know about it. */
export interface Rock {
  settings: RockSettings;
  /** Direction across the layers. */
  across: Point;
  /** Negative in the rock and in the loose stones. The flat back, the foot and the ends are not in it. */
  solid(s: number, y: number, z: number): number;
  /** The large form alone, for a quick first look. */
  rough(s: number, y: number, z: number): number;
  loose(s: number, y: number, z: number): number;
  /** Height of the ground in front of the rock: 0, or the slope of loose stones. */
  ground(s: number, z: number): number;
  /** How far blocks can be from the large form. */
  reach: number;
  /** Where the slope of loose stones ends at the latest. */
  front: number;
  /** Only for a piece that joins everything. */
  run?: Run;
}

export function axesOf({ tilt, joins, kind }: RockSettings): readonly [Point, Point, Point] {
  // In a row of pieces the layers fall into the rock, so they meet at the same height.
  const B: Point = joins ? [0, Math.cos(tilt), Math.sin(tilt)] : [-Math.sin(tilt), Math.cos(tilt), 0];
  const turn = NATURES[kind].turn;
  const side: Point = [Math.cos(turn), 0, Math.sin(turn)];
  const along = side[0] * B[0] + side[1] * B[1] + side[2] * B[2];
  const flat = [side[0] - along * B[0], side[1] - along * B[1], side[2] - along * B[2]] as const;
  const long = Math.hypot(...flat);
  const U: Point = [flat[0] / long, flat[1] / long, flat[2] / long];
  const V: Point = [U[1] * B[2] - U[2] * B[1], U[2] * B[0] - U[0] * B[2], U[0] * B[1] - U[1] * B[0]];
  return [U, B, V];
}

export function createRock(r: RockSettings, seed: number): Rock {
  const axes = axesOf(r);
  const beds = r.joins ? 77 : seed;
  const own = new Mass(r, axes, seed, beds);
  // Every piece has this rock at both ends, whatever its seed is. The end lies at s = 0 of it.
  const shared = r.joins ? new Mass({ ...r, opening: "none", gullies: 0 }, axes, 4242, beds) : null;
  const band = Math.min(1.7, r.length * 0.24);
  const share = (s: number) => (shared ? step(0.02, 1, (r.length / 2 - Math.abs(s)) / band) : 1);
  const blend = (s: number, of: (mass: Mass, s: number) => number) => {
    const t = share(s);
    if (t >= 1 || !shared) return of(own, s);
    const end = of(shared, s - Math.sign(s) * (r.length / 2));
    return t <= 0 ? end : mix(end, of(own, s), t);
  };
  const rough: Rock["rough"] = (s, y, z) => blend(s, (mass, at) => mass.form(at, y, z));
  const heap = (s: number, z: number) => 0.62 + 0.42 * cloud(s, 1, z * 0.4, 2.6, 31 + (shared ? 0 : seed)) + 0.2 * cloud(s, 2, z, 1.1, 32 + (shared ? 0 : seed));
  const ends = shared ? { s: r.length / 2 } : null;
  // With joins it is remembered from the nearer end, so that both ends have the same points.
  const endOf = (s: number) => (ends ? (s < 0 ? -ends.s : ends.s) : 0);
  const heights = remembered((from, z) => {
    if (r.scree <= 0) return -9;
    const s = from + (from > 0 ? -1 : 1) * (ends?.s ?? 0);
    // Both ends take the same heap: it is mirrored there.
    const at = ends ? ends.s - Math.abs(s) : s;
    const lumps = 0.07 * cloud(s, 3, z, 0.55, 33) * (ends ? step(0, 0.6, at) : 1);
    const away = Math.max(rough(s, 0.25 * r.scree, z), -0.8);
    let height = r.scree * heap(at, z) - away * LOOSE * (1 + 0.12 * cloud(at, 4, z, 0.8, 34)) + lumps;
    if (r.opening !== "none") height -= 1.6 * r.scree * step(0.9, -0.2, opened(r, s, 0, Math.min(z, 0)));
    return height;
  }, Math.max(r.length, r.depth) + 2);
  const slopeAt = (s: number, z: number) => heights(s - endOf(s), z);
  const loose: Rock["loose"] = (s, y, z) => (r.scree > 0 ? (y - slopeAt(s, z)) * 0.82 : 9);
  const size = r.kind === "basalt" ? r.block : r.block * 2.4;
  return {
    settings: r,
    across: axes[1],
    rough,
    loose,
    ground: (s, z) => Math.max(slopeAt(s, z), 0),
    reach: Math.min(size * r.broken * 0.55, 1.6) + 0.55 * r.strong + 0.35 + (r.kind === "basalt" ? r.broken * 0.4 * r.layer : 0),
    front: (r.scree * 1.25) / LOOSE + 0.4,
    solid: (s, y, z) => {
      const rock = blend(s, (mass, at) => mass.at(at, y, z));
      return r.scree > 0 ? Math.min(rock, loose(s, y, z)) : rock;
    },
  };
}
