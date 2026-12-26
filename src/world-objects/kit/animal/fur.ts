/** Hair with a cut-out drawing: single tresses, and fur that grows from the finished skin of an animal and lies on it like roof tiles. */
import type { Hold } from "../rig.ts";
import { HOLDS } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { lock } from "./hair.ts";
import { clamp, mix, smooth, type V3, vec } from "./skin.ts";
import { BUNDLES } from "./textures.ts";

/** One tile of `furPixel` in metres. A card shows one of its bundles. */
export const FUR_TILE = 0.32;
/** The same for sparse hair, where single hairs show: half as large, so they are fine. */
export const SPARSE_TILE = 0.16;

const NONE = vec(0, 0);
export interface Tress {
  width: number;
  /** For styles that show no cut-out drawing: a solid lock of this thickness. */
  thick: number;
  /** Turns the flat side a little, so neighbours do not share one plane. */
  roll: number;
  tint?: Tint;
  /** Added to the normals of the light, and not to the form. */
  lean?: V3;
  /** How much its light differs from the next one, 0 to 1. */
  mottle?: number;
  /** Sparse hair: always the drawing of long hair, narrower towards the end by this part, and at the root in the colour of the skin up to `begins`. */
  sparse?: { point: number; root: Tint; begins?: number };
  /** The size of the drawing: 0.4 for the fine hair of a small animal. Its surface then has `metres: FUR_TILE * 0.4`. */
  size?: number;
  /** Hair draws together to its end by this part of the width, and it begins in a point. 0.6 is much, and 0.9 is a sharp point. */
  point?: number;
  /** The colour of its end. */
  tip?: Tint;
  strands: boolean;
}

/** Which piece of the drawing a tress of this length and width shows. */
function bundleOf(long: number, width: number, size: number, isSparse: boolean, rng: Rng) {
  // As it would be on a large animal.
  const [far, area] = [long / size, (long * width) / size ** 2];
  if (isSparse) return { isShort: false, shown: clamp(area * 230, 0.3, clamp(far / 0.24, 0.62, 0.985)), tile: SPARSE_TILE * size, wide: BUNDLES.width, tall: 1, left: rng.int(0, BUNDLES.long - 1) * BUNDLES.width, top: 0 };
  // Short hair has its own bundles. Of the long ones it shows only the lower part, or the hairs would be pressed together.
  const { long: count, width: wide, short } = BUNDLES;
  if (area >= 0.0058) return { isShort: false, shown: clamp(far / 0.2, 0.62, 0.985), tile: FUR_TILE * size, wide, tall: 1, left: rng.int(0, count - 1) * wide, top: 0 };
  return { isShort: true, shown: 0.96, tile: FUR_TILE * size, wide: short, tall: short, left: count * wide + rng.int(0, 1) * short, top: rng.int(0, 1 / short - 1) * short };
}

/**
 * A tress along a path. `out` is the normal of the body under each point. The tress lies flat on it and takes its light from there, so
 * many tresses together look like one soft form.
 */
export function tress(hair: Skin, path: readonly V3[], out: readonly V3[], { width: wanted, thick, roll, tint = [1, 1, 1], lean, sparse, mottle = 1, size = 1, point = 0, tip = tint, strands }: Tress, rng: Rng): void {
  hair.isHair = true;
  if (!strands) return lock(hair, path, out, [wanted, thick], rng, { roll, tint });
  // Wider than this, single hairs would be as thick as string.
  const width = Math.min(wanted, 0.11 * size);
  const last = path.length - 1;
  const way = path.map(() => 0);
  for (let i = 1; i <= last; i++) way[i] = way[i - 1]! + path[i]!.distanceTo(path[i - 1]!);
  const long = way[last]!;
  const { isShort, shown, tile, wide, tall, left, top } = bundleOf(long, width, size, sparse !== undefined, rng);
  const fits = point > 0 ? clamp((width / (wide * tile)) * 1.75) : 1;
  const turned = rng.chance(0.5);
  const shade = 1 + rng.range(-0.07, 0.07) * mottle;
  const begins = sparse?.begins ?? 0;
  const rows = path.map((at, i) => {
    const t = way[i]! / long;
    const along = path[Math.min(i + 1, last)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    const side = out[i]!.clone().cross(along);
    if (side.lengthSq() < 1e-6) side.set(along.y, along.z, along.x).cross(along);
    side.normalize().applyAxisAngle(along, roll);
    const share = (1 - (sparse?.point ?? point) * t * t) * mix(1 - Math.min(point, 0.6) * 1.6, 1, smooth(0, 0.35, t));
    const half = (width / 2) * share;
    // Long hairs draw together. Short ones are too small for that: a narrow place shows fewer of them, as a narrow lock does.
    const shows = 0.488 * (isShort ? share : fits);
    const [red, green, blue] = sparse ? sparse.root.map((skin, k) => mix(skin, tint[k]!, smooth(begins, begins + 0.6, t))) as [number, number, number] : (tint.map((value, k) => mix(value, tip[k]!, smooth(0.25, 0.95, t))) as [number, number, number]);
    const dark = shade * mix(1 - (isShort || sparse ? 0.04 : 0.14) * mottle, 1, smooth(0, 0.5, t));
    return [1, -1].map((edge) => ({
      at: at.clone().addScaledVector(side, edge * half),
      normal: out[i]!.clone().addScaledVector(side, edge * 0.16).add(lean ?? NONE).normalize(),
      uv: [(left + (0.5 + (edge > 0 === turned ? -shows : shows)) * wide) * tile, (1 - top - mix(0.99 - shown, 0.99, t) * tall) * tile] as const,
      tint: [red * dark, green * dark, blue * dark] as Tint,
    }));
  });
  for (let i = 0; i < last; i++) {
    const [[a, b], [c, d]] = [rows[i]!, rows[i + 1]!] as [[(typeof rows)[0][0], (typeof rows)[0][0]], [(typeof rows)[0][0], (typeof rows)[0][0]]];
    for (const corners of [[a, b, d], [a, d, c]] as const) {
      hair.triangle([corners[0].at, corners[1].at, corners[2].at], [corners[0].uv, corners[1].uv, corners[2].uv], { normals: corners.map(({ normal }) => normal), tints: corners.map(({ tint: own }) => own) });
    }
  }
}

interface Root {
  at: V3;
  normal: V3;
  tint: Tint;
  hold: Hold;
}

const NOWHERE = [0, 0] as const;
const cellOf = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
/** Most places are taken, and mostly by a root in the same cell. */
const OWN_FIRST = [0, -1, 1];
/** Goes through the cells that have a part closer than `reach`, which is at most the `size` of a cell, until `look` says false. */
function eachNear({ x, y, z }: V3, size: number, reach: number, look: (cell: number) => boolean, order: readonly number[] = [-1, 0, 1]): boolean {
  const [i, j, k] = [Math.floor(x / size), Math.floor(y / size), Math.floor(z / size)];
  // How far it is to the cell before, to the own one, and to the next. A little less, so rounding leaves none out.
  const away = (value: number, own: number, step: number) => (step === 0 ? 0 : Math.max(step < 0 ? value - own * size : (own + 1) * size - value, 0) * 0.9999);
  const most = reach * reach;
  for (const a of order) {
    const dx = away(x, i, a) ** 2;
    if (dx > most) continue;
    for (const b of order) {
      const dy = dx + away(y, j, b) ** 2;
      if (dy > most) continue;
      for (const c of order) if (dy + away(z, k, c) ** 2 <= most && !look(cellOf(i + a, j + b, k + c))) return false;
    }
  }
  return true;
}

/** The finished skin of an animal, to grow hair on and to lay it down. */
class Ground {
  /** For each cell where its corners begin and end in `corners`, which has six numbers for one: place and normal. */
  private readonly cells = new Map<number, readonly [from: number, to: number]>();
  private readonly corners: Float32Array;
  private readonly data: Record<"position" | "normal" | "color" | "skinIndex" | "skinWeight", ArrayLike<number>>;
  private readonly size: number;

  constructor(skin: Skin, size: number) {
    this.size = size;
    const geometry = skin.geometry();
    const read = (name: string) => geometry.getAttribute(name).array;
    this.data = { position: read("position"), normal: read("normal"), color: read("color"), skinIndex: read("skinIndex"), skinWeight: read("skinWeight") };
    const known = new Set<number>();
    const inCell = new Map<number, number[]>();
    const { position: p, normal: n } = this.data;
    for (let i = 0; i < p.length; i += 3) {
      // Tenths of a millimetre, up to six metres to each side.
      const name = ((Math.round(p[i]! * 1e4) + 65536) * 131072 + Math.round(p[i + 1]! * 1e4) + 65536) * 131072 + Math.round(p[i + 2]! * 1e4) + 65536;
      if (known.has(name)) continue;
      known.add(name);
      const cell = cellOf(Math.floor(p[i]! / size), Math.floor(p[i + 1]! / size), Math.floor(p[i + 2]! / size));
      const own = inCell.get(cell);
      if (own) own.push(i);
      else inCell.set(cell, [i]);
    }
    this.corners = new Float32Array(known.size * 6);
    let at = 0;
    for (const [cell, list] of inCell) {
      const from = at;
      for (const i of list) {
        for (let d = 0; d < 3; d++) [this.corners[at + d], this.corners[at + 3 + d]] = [p[i + d]!, n[i + d]!];
        at += 6;
      }
      this.cells.set(cell, [from, at]);
    }
  }

  /** How high a point is over the skin that looks the same way as `side`, and the normal there. Nothing when the skin is further away than one cell. */
  under(at: V3, side: V3): { height: number; normal: V3 } | null {
    const { corners, cells, size } = this;
    const { x, y, z } = at;
    let [sum, height, nx, ny, nz] = [0, 0, 0, 0, 0];
    eachNear(at, size, size, (cell) => {
      const [from, to] = cells.get(cell) ?? NOWHERE;
      for (let v = from; v < to; v += 6) {
        const [dx, dy, dz] = [x - corners[v]!, y - corners[v + 1]!, z - corners[v + 2]!];
        const far = dx * dx + dy * dy + dz * dz;
        if (far > size * size) continue;
        const [a, b, c] = [corners[v + 3]!, corners[v + 4]!, corners[v + 5]!];
        if (a * side.x + b * side.y + c * side.z < 0.1) continue;
        const weight = 1 / (far + size * size * 0.01) ** 2;
        sum += weight;
        height += (dx * a + dy * b + dz * c) * weight;
        nx += a * weight;
        ny += b * weight;
        nz += c * weight;
      }
      return true;
    });
    return sum === 0 ? null : { height: height / sum, normal: vec(nx, ny, nz).normalize() };
  }

  /** About how many places `spread` finds. */
  room(gapAt: (at: V3, normal: V3) => number): number {
    const { position: p, normal: n } = this.data;
    const [at, normal, a, b] = [vec(0, 0), vec(0, 0), vec(0, 0), vec(0, 0)];
    let sum = 0;
    for (let i = 0; i < p.length; i += 9) {
      a.set(p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!);
      b.set(p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!);
      at.set(p[i]!, p[i + 1]!, p[i + 2]!).addScaledVector(a, 1 / 3).addScaledVector(b, 1 / 3);
      const gap = gapAt(at, normal.set(n[i]!, n[i + 1]!, n[i + 2]!));
      if (gap > 0) sum += (a.cross(b).length() / 2 / (gap * gap)) * 0.9;
    }
    return sum;
  }

  /** Places all over the skin, none closer to another than `gapAt` says there, at most `largest`. 0 means no hair. It gets the same two vectors each time. */
  spread(gapAt: (at: V3, normal: V3) => number, largest: number, rng: Rng): Root[] {
    const { position: p, normal: n, color, skinIndex, skinWeight } = this.data;
    const taken = new Map<number, V3[]>();
    const roots: Root[] = [];
    // Many more places than there is room for, in a mixed order, so the free ones are spread evenly.
    const tries: number[] = [];
    let left = 0;
    for (let i = 0; i < p.length; i += 9) {
      const [ax, ay, az] = [p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!];
      const [bx, by, bz] = [p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!];
      const third = (list: ArrayLike<number>, d: number) => (list[i + d]! + list[i + 3 + d]! + list[i + 6 + d]!) / 3;
      const gap = gapAt(vec(third(p, 0), third(p, 1), third(p, 2)), vec(third(n, 0), third(n, 1), third(n, 2)).normalize());
      if (gap <= 0) continue;
      left += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / (gap * gap * 0.4);
      for (; left > 1; left--) tries.push(i);
    }
    for (let i = tries.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [tries[i], tries[j]] = [tries[j]!, tries[i]!];
    }
    const [at, normal] = [vec(0, 0), vec(0, 0)];
    for (const i of tries) {
      let [u, v] = [rng.range(0, 1), rng.range(0, 1)];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const between = (list: ArrayLike<number>, d: number) => list[i + d]! * (1 - u - v) + list[i + 3 + d]! * u + list[i + 6 + d]! * v;
      at.set(between(p, 0), between(p, 1), between(p, 2));
      normal.set(between(n, 0), between(n, 1), between(n, 2)).normalize();
      const gap = gapAt(at, normal);
      if (gap <= 0) continue;
      const isFree = eachNear(at, largest, gap, (cell) => {
        const others = taken.get(cell);
        if (others) for (const other of others) if (other.distanceToSquared(at) < gap * gap) return false;
        return true;
      }, OWN_FIRST);
      if (!isFree) continue;
      const root = at.clone();
      const cell = cellOf(Math.floor(at.x / largest), Math.floor(at.y / largest), Math.floor(at.z / largest));
      const own = taken.get(cell);
      if (own) own.push(root);
      else taken.set(cell, [root]);
      const corner = (i / 3 + (u > 0.5 ? 1 : v > 0.5 ? 2 : 0)) * HOLDS;
      const hold: Hold = Array.from({ length: HOLDS }, (_, k): [number, number] => [skinIndex[corner + k]!, skinWeight[corner + k]!]).filter(([, weight]) => weight > 0);
      roots.push({ at: root, normal: normal.clone(), tint: [between(color, 0), between(color, 1), between(color, 2)], hold });
    }
    return roots;
  }
}

export interface Fur {
  /** The height of the withers, in metres. Tufts and waves go by it. */
  scale: number;
  /** How long the hair is at a place of the skin, in metres. 0 where it is too short to see. */
  length: (at: V3, normal: V3) => number;
  /** Metres between two roots where the hair is longest. It is closer together where it is short. */
  gap: number;
  /** Width of a tress there. */
  width: number;
  /** How far the ends stand off the skin, as a part of the length. */
  lift: number;
  /** 0 is straight. */
  wave: number;
  /** How much one tress differs in light from the next, 0 to 1. A plain, well kept coat has little of it. 1 when left out. */
  mottle?: number;
  /** Where the hair wants to go. It need not lie on the skin. */
  way: (at: V3, normal: V3) => V3;
  /** From the colour of the skin to that of the hair. */
  tint: (skin: Tint) => Tint;
  /** Hair ends above the ground. */
  floor: number;
  /** Bends in one tress. */
  bends: number;
  /**
   * For bristles and other hair that covers a skin only in part. Tresses differ much in length, width and direction, end in a point, and
   * begin in the colour of the `skin`. `thin` says how many are left out at a place, 0 to 1, so the hair ends without a border.
   * With `calm` 1 they hang side by side in even locks that keep their width, as long hair does.
   */
  sparse?: { thin: (at: V3) => number; skin: (skin: Tint) => Tint; calm?: number };
  /** The size of the drawing, see `Tress`. */
  size?: number;
  strands: boolean;
  /** About so many tresses at most. Where the coat needs more, they get broader and stand further apart. */
  most?: number;
}

/** Short hair is closer together than the longest, and narrower, down to this part of it. */
const LEAST = 0.3;

/** A soft wave through space, about -1 to 1. Neighbours get nearly the same value, so they lie together in tufts. */
const drift = ({ x, y, z }: V3, fine: number, phase: number) =>
  0.5 * Math.sin(x * fine + phase + 1.3 * Math.sin(y * fine * 0.61 + z * fine * 0.4 + phase * 2)) + 0.5 * Math.sin(y * fine * 0.83 - x * fine * 0.37 + z * fine * 0.9 + phase * 3 + 1.1 * Math.sin(x * fine * 0.71 + phase));

/** Grows hair on everything that `coat` has now, so call it before you add parts that stay bare. */
export function growFur(hair: Skin, coat: Skin, { scale, length, gap: wished, width: slim, lift, wave, way, tint, floor, bends, sparse, size = 1, mottle = 1, strands, most }: Fur, rng: Rng): void {
  const ground = new Ground(coat, 0.05 * scale);
  const phase = rng.range(0, 6);
  let longest = 0;
  const share = (long: number) => clamp((long / longest) ** 0.7, LEAST, 1);
  // The longest hair decides how far apart the roots are.
  for (const { at, normal } of ground.spread(() => 0.1 * scale, 0.1 * scale, rng.fork("look"))) longest = Math.max(longest, length(at, normal));
  if (longest === 0) return;
  const gapAt = (at: V3, normal: V3) => {
    const long = length(at, normal);
    return long > 0 ? wished * share(long) : 0;
  };
  const wider = most === undefined ? 1 : Math.max(Math.sqrt(ground.room(gapAt) / most), 1);
  const [gap, width] = [wished * wider, slim * wider];
  const roots = ground.spread((at, normal) => gapAt(at, normal) * wider, gap, rng.fork("roots"));
  const stray = sparse && rng.fork("stray");
  const free = 1 - 0.75 * (sparse?.calm ?? 0);
  for (const root of roots) {
    // First the length, because `thin` may ask for it.
    const full = length(root.at, root.normal);
    if (stray?.chance(clamp(sparse!.thin(root.at)))) continue;
    const tuft = drift(root.at, 21 / scale, phase);
    // Hair near the ground is as short as the way down to it.
    const long = Math.min(full * rng.range(0.72, 1.15) * (stray?.range(1 - 0.4 * free, 1 + 0.3 * free) ?? 1) * (1 + tuft * 0.14), (root.at.y - floor) * 1.15);
    if (long < full * 0.2) continue;
    const step = long / bends;
    const swirl = wave * (0.55 * drift(root.at, 13 / scale, phase + 1.7) + 0.25 * drift(root.at, 34 / scale, phase + 4)) + rng.range(-0.16, 0.16) * free + (stray?.range(-0.4, 0.4) ?? 0) * free;
    const swing = wave * (0.75 + 0.5 * drift(root.at, 9 / scale, phase + 3));
    const start = drift(root.at, 17 / scale, phase + 5) * 3 + rng.range(-0.5, 0.5);
    let normal = root.normal;
    let at = root.at.clone().addScaledVector(normal, -0.004 * scale);
    let heading: V3 | null = null;
    const [path, out] = [[at], [normal]];
    for (let s = 1; s <= bends; s++) {
      const t = s / bends;
      const aim = way(at, normal);
      // Hair on a slope lies down on it, and hair on the lower side hangs free.
      aim.addScaledVector(normal, -aim.dot(normal) * (normal.y < 0 ? 1 + normal.y : 1)).normalize();
      aim.applyAxisAngle(normal, swirl + swing * Math.sin(start + t * 5.4));
      heading = heading ? heading.lerp(aim, 0.65).normalize() : aim;
      at = at.clone().addScaledVector(heading, step);
      const skin = ground.under(at, normal);
      const wanted = (Math.min(0.006 * scale, long * 0.07) + long * lift * (1 + tuft * 0.5)) * smooth(-0.15, 0.7, t);
      if (skin) {
        const off = wanted - skin.height;
        at.addScaledVector(skin.normal, off > 0 ? off : Math.max(off, -step * 0.5) * clamp(skin.normal.y + 0.7, 0.1, 1));
        normal = normal.clone().lerp(skin.normal, 0.7).normalize();
      } else heading.lerp(vec(0, -1), 0.45).normalize();
      path.push(at);
      out.push(normal);
    }
    // Tufts turn a little to the light and away from it. That shows them, and not the single tresses.
    const lean = vec(drift(root.at, 24 / scale, phase + 7), drift(root.at, 22 / scale, phase + 9), drift(root.at, 23 / scale, phase + 11)).multiplyScalar(0.26 * (0.4 + wave) * mottle);
    const light = 1 + (0.13 * drift(root.at, 11 / scale, phase + 13) + 0.07 * tuft) * mottle;
    const own = tint(root.tint);
    hair.follow = () => root.hold;
    // The back is narrow, and the sides of a wide tress would stand off it.
    const narrow = 1 - 0.45 * Math.max(root.normal.y, 0) ** 8;
    tress(hair, path, out, { width: width * narrow * share(full) * rng.range(0.85, 1.2) * (stray?.range(1 - 0.4 * free, 1 + 0.25 * free) ?? 1), thick: width * 0.24, roll: rng.range(-0.2, 0.2), lean, tint: [own[0] * light, own[1] * light, own[2] * light], ...(sparse && { sparse: { point: 0.7 * mix(0.35, 1, free), root: sparse.skin(root.tint) } }), mottle, size, strands }, rng);
  }
}
