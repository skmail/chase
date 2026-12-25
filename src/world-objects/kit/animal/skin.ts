/**
 * One closed skin for a four-legged animal: cross sections along a bent spine, with openings where the limbs grow out of
 * the same mesh. It knows nothing of the animal itself.
 */
import type { Skin, Tint } from "../shape.ts";
import { Corner, cutExact, Point, putMarked, putZones } from "./marks.ts";
import { clamp, mix, smooth, type V3, vec } from "./numbers.ts";

export { clamp, mix, smooth, type V3, vec };

/** A cross section of trunk, neck or head: from the back line to the belly line, and half its width. */
export interface Section {
  top: V3;
  bottom: V3;
  side: V3;
  half: number;
  /** How much narrower it gets towards the back line and the belly line, 0 to 1. */
  narrowTop: number;
  narrowBottom: number;
}
/** A cross section of a limb. `front` and `back` are how far it reaches from the middle of the bone. */
export interface LimbSection {
  at: V3;
  fore: V3;
  side: V3;
  front: number;
  back: number;
  half: number;
  /** The bone (0 is the first) and the part of its length. */
  along: number;
}
/** Muscle, bone or hollow: it moves the skin sideways around one place. */
export interface Bump {
  key: number;
  level: number;
  reach: readonly [number, number];
  push: number;
}
export interface Place {
  limb: number;
  /** Section number, with fractions. On a limb 0 is its root. */
  key: number;
  /** -1 at the belly line, 1 at the back line. */
  level: number;
  /** On a limb: which bone, and how far down it. */
  along: number;
  at: V3;
}
/** The colour of a place, and the colour of the mark on it. The edge of the mark is where `mask` is 0, in metres from it. */
export interface Dye {
  own: Tint;
  mark: Tint;
  mask: number;
}
export interface Limb {
  sections: readonly LimbSection[];
  /** The opening in the trunk, in section numbers. */
  from: number;
  to: number;
  left: boolean;
}

/** A head that is more than ovals: it says itself where its skin is. `share` is 0 where the neck is, and 1 on the head. */
export interface HeadForm {
  share(key: number): number;
  at(key: number, angle: number, section: Section): V3;
}

/** A soft line through b and c, with a before them and d after them. */
export function curve(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
const curveAt = (a: V3, b: V3, c: V3, d: V3, t: number) => vec(curve(a.x, b.x, c.x, d.x, t), curve(a.y, b.y, c.y, d.y, t), curve(a.z, b.z, c.z, d.z, t));
const around = <T>(list: readonly T[], i: number) => [list[Math.max(i - 1, 0)]!, list[i]!, list[Math.min(i + 1, list.length - 1)]!, list[Math.min(i + 2, list.length - 1)]!] as const;

/** The spine of an animal: a smooth form through its cross sections. */
export class Spine {
  readonly sections: readonly Section[];
  private readonly bumps: readonly Bump[];
  private readonly head: HeadForm | undefined;
  private readonly fine: (Section & { key: number; axis: V3; index: number; middle: V3; reach: number })[] = [];
  /** Sections side by side, with a ball around all places that lie within their reach. */
  private readonly groups: { middle: V3; reach: number; sections: Spine["fine"] }[] = [];
  private last = 0;

  constructor(sections: readonly Section[], bumps: readonly Bump[], head?: HeadForm) {
    this.sections = sections;
    this.bumps = bumps;
    this.head = head;
    for (let key = 0; key <= sections.length - 1; key += 0.25) {
      const section = this.section(key);
      const axis = section.side.clone().cross(section.top.clone().sub(section.bottom)).normalize();
      this.fine.push({ ...section, key, axis, index: this.fine.length, middle: section.top.clone().add(section.bottom).multiplyScalar(0.5), reach: section.top.distanceTo(section.bottom) * 0.62 });
    }
    for (let i = 0; i < this.fine.length; i += 5) {
      const own = this.fine.slice(i, i + 5);
      const { middle } = own[own.length >> 1]!;
      this.groups.push({ middle, sections: own, reach: Math.max(...own.map((one) => one.middle.distanceTo(middle) + one.reach)) + 1e-9 });
    }
  }

  section(key: number): Section {
    const i = Math.min(Math.floor(key), this.sections.length - 2);
    const t = key - i;
    const [a, b, c, d] = around(this.sections, i);
    const number = (name: "half" | "narrowTop" | "narrowBottom") => curve(a[name], b[name], c[name], d[name], t);
    return {
      top: curveAt(a.top, b.top, c.top, d.top, t),
      bottom: curveAt(a.bottom, b.bottom, c.bottom, d.bottom, t),
      side: b.side.clone().lerp(c.side, t).normalize(),
      half: Math.max(number("half"), 1e-3),
      narrowTop: number("narrowTop"),
      narrowBottom: number("narrowBottom"),
    };
  }

  private width({ half, narrowTop, narrowBottom }: Section, level: number): number {
    return half * (1 - narrowTop * Math.max(level, 0) ** 1.6 - narrowBottom * Math.max(-level, 0) ** 1.6);
  }

  /** The skin at an angle: 0 is the belly line, half a turn the back line, and the left side (+z) lies between. */
  at(key: number, angle: number, lift = 0): V3 {
    const section = this.section(key);
    const level = -Math.cos(angle);
    const across = Math.sin(angle);
    let wide = this.width(section, level) * across;
    for (const { key: k, level: l, reach, push } of this.bumps) {
      const far = ((key - k) / reach[0]) ** 2 + ((level - l) / reach[1]) ** 2;
      if (far < 6) wide += push * Math.exp(-far) * Math.sign(across) * Math.min(Math.abs(across) * 1.6, 1);
    }
    const up = section.top.clone().sub(section.bottom).multiplyScalar(0.5);
    const point = section.top.clone().add(section.bottom).multiplyScalar(0.5).addScaledVector(up, level).addScaledVector(section.side, wide);
    const share = this.head?.share(key) ?? 0;
    if (share > 0) point.lerp(this.head!.at(key, angle, section), share);
    if (lift === 0) return point;
    return point.addScaledVector(this.normal(key, angle), lift);
  }

  normal(key: number, angle: number): V3 {
    const last = this.sections.length - 1;
    const along = this.at(Math.min(key + 0.15, last), angle).sub(this.at(Math.max(key - 0.15, 0), angle));
    const over = this.at(key, angle + 0.12).sub(this.at(key, angle - 0.12));
    return along.cross(over).normalize();
  }

  private nearest(point: Readonly<V3>, from: number, to: number): (typeof this.fine)[number] | null {
    let best: (typeof this.fine)[number] | null = null;
    let nearest = Infinity;
    const look = (section: (typeof this.fine)[number]) => {
      if (section.key < from || section.key > to) return;
      const { axis, middle } = section;
      const [x, y, z] = [point.x - middle.x, point.y - middle.y, point.z - middle.z];
      const off = Math.abs(x * axis.x + y * axis.y + z * axis.z);
      if (off > nearest) return;
      const far = off + Math.max(Math.sqrt(x * x + y * y + z * z) - section.reach, 0) * 0.6;
      if (far < nearest || (far === nearest && section.index < best!.index)) [nearest, best] = [far, section];
    };
    // Neighbours are asked one after the other, so the last answer is nearly right, and whole groups are too far away to be better.
    look(this.fine[this.last]!);
    for (const { middle, reach, sections } of this.groups) {
      const [x, y, z] = [point.x - middle.x, point.y - middle.y, point.z - middle.z];
      const free = nearest / 0.6 + reach;
      if (x * x + y * y + z * z <= free * free) for (const section of sections) look(section);
    }
    if (best) this.last = (best as (typeof this.fine)[number]).index;
    return best;
  }
  /** The section number of a point on the body. */
  keyOf(point: Readonly<V3>): number {
    const best = this.nearest(point, 0, Infinity)!;
    const rel = point.clone().sub(best.middle).dot(best.axis);
    const next = this.fine[clamp(best.index + Math.sign(rel), 0, this.fine.length - 1)]!;
    const step = next.top.clone().add(next.bottom).sub(best.top).sub(best.bottom).multiplyScalar(0.5).dot(best.axis);
    return best.key + (next.key - best.key) * clamp(rel / (step || 1), 0, 1);
  }

  /** Moves a point out of the body, so that hair and straps lie on it. */
  pushOut(point: V3, gap: number, from: number, to: number): V3 {
    const best = this.nearest(point, from, to);
    if (!best) return point;
    const up = best.top.clone().sub(best.bottom).multiplyScalar(0.5);
    const tall = up.length();
    const rel = point.clone().sub(best.top.clone().add(best.bottom).multiplyScalar(0.5));
    const level = rel.dot(up) / (tall * tall);
    const across = rel.dot(best.side);
    const wide = Math.max(this.width(best, clamp(level, -1, 1)), 1e-3);
    const far = Math.hypot(level, across / wide);
    const wanted = 1 + gap / Math.min(wide, tall);
    if (far >= wanted || far < 1e-4) return point;
    return point.clone().addScaledVector(up, level * (wanted / far - 1)).addScaledVector(best.side, across * (wanted / far - 1));
  }
}

interface Face {
  corners: [number, number, number, number];
  uvs: [number, number][];
}

interface Neighbours {
  ids: readonly number[];
  starts: readonly number[];
  beside: readonly number[];
}

/** Rows of points, joined to one mesh. */
class Mesh {
  readonly places: Place[] = [];
  readonly faces: Face[] = [];
  readonly caps: { ring: number[]; middle: number; dense: number | null }[] = [];
  /** The weight of every bone for each place. */
  holds: Float32Array[] = [];

  add(place: Place): number {
    return this.places.push(place) - 1;
  }

  /**
   * Faces between rows that all run the same way around. The texture gets one width for the whole form. `way` -1 turns it upside down.
   * `dense` says for each row how much shorter the hair is there. `girth` is how much of the texture goes around every row, however thin the form is.
   */
  join(rows: readonly (readonly number[])[], skip: (row: number, column: number) => boolean = () => false, way: 1 | -1 = 1, dense?: readonly number[], girth?: number): void {
    const at = (id: number) => this.places[id]!.at;
    const count = rows[0]!.length;
    const round = rows.map((row) => row.reduce((sum, id, c) => sum + at(id).distanceTo(at(row[(c + 1) % count]!)), 0));
    const steps = rows.map((row, r) => (r === 0 ? 0 : row.reduce((sum, id, c) => sum + at(id).distanceTo(at(rows[r - 1]![c]!)), 0) / count));
    const total = steps.reduce((sum, step) => sum + step, 0);
    const mean = steps.reduce((sum, step, r) => sum + step * round[r]!, 0) / total;
    const wide = round.map((length) => girth ?? clamp(mean, length / 2, length * 2));
    let v = 0;
    for (let r = 0; r + 1 < rows.length; r++) {
      const next = v + steps[r + 1]! * (dense ? (dense[r]! + dense[r + 1]!) / 2 : 1);
      for (let c = 0; c < count; c++) {
        if (skip(r, c)) continue;
        const d = (c + 1) % count;
        const u = (row: number, column: number) => (column / count - 0.5) * wide[row]! * way;
        this.faces.push({
          corners: [rows[r]![c]!, rows[r + 1]![c]!, rows[r + 1]![d]!, rows[r]![d]!],
          uvs: [[u(r, c), v * way], [u(r + 1, c), next * way], [u(r + 1, c + 1), next * way], [u(r, c + 1), v * way]],
        });
      }
      v = next;
    }
  }

  /** With `dense` the hair of the end points down. */
  close(row: readonly number[], turned: boolean, dense: number | null = null): void {
    const middle = row.reduce((sum, id) => sum.add(this.places[id]!.at), vec(0, 0)).divideScalar(row.length);
    const ring = turned ? [...row].reverse() : [...row];
    this.caps.push({ ring, dense, middle: this.add({ ...this.places[row[0]!]!, at: middle }) });
  }

  /** For each of these places the ones beside it, as one long list: those of place `ids[i]` go from `starts[i]` to `starts[i + 1]`. */
  neighbours(ids: ReadonlySet<number>): Neighbours {
    const near = new Map<number, Set<number>>([...ids].map((id) => [id, new Set<number>()]));
    for (const { corners } of this.faces) {
      corners.forEach((id, i) => near.get(id)?.add(corners[(i + 1) % 4]!).add(corners[(i + 3) % 4]!));
    }
    const starts = [0];
    for (const others of near.values()) starts.push(starts.at(-1)! + others.size);
    return { ids: [...near.keys()], starts, beside: [...near.values()].flatMap((others) => [...others]) };
  }

  /** Every turn moves the numbers of each place a part of the way to the mean of the places beside it. */
  private static flow({ ids, starts, beside }: Neighbours, all: Float32Array | Float64Array, wide: number, share: number, times: number): void {
    const next = all.slice(0, ids.length * wide);
    // Sums have the exactness of the list, so a form does not depend on how this is written.
    const sum = all.slice(0, 1);
    const isFine = all instanceof Float64Array;
    for (let turn = 0; turn < times; turn++) {
      for (let i = 0; i < ids.length; i++) {
        const [from, to] = [starts[i]!, starts[i + 1]!];
        const part = isFine ? 1 : to - from;
        for (let n = 0; n < wide; n++) {
          const own = all[ids[i]! * wide + n]!;
          sum[0] = 0;
          for (let k = from; k < to; k++) sum[0] += all[beside[k]! * wide + n]! / part;
          next[i * wide + n] = to > from ? mix(own, isFine ? sum[0] * (1 / (to - from)) : sum[0], share) : own;
        }
      }
      for (let i = 0; i < ids.length; i++) for (let n = 0; n < wide; n++) all[ids[i]! * wide + n] = next[i * wide + n]!;
    }
  }

  /** Lets the skin flow where a limb grows out of the trunk. */
  relax(near: Neighbours, times: number): void {
    const all = new Float64Array(this.places.length * 3);
    this.places.forEach(({ at }, i) => at.toArray(all, i * 3));
    Mesh.flow(near, all, 3, 0.55, times);
    for (const id of near.ids) this.places[id]!.at = vec(all[id * 3]!, all[id * 3 + 1]!, all[id * 3 + 2]!);
  }

  /** Lets the weights flow into each other in the same way. */
  relaxHolds(near: Neighbours, times: number): void {
    const wide = this.holds[0]!.length;
    const all = new Float32Array(this.holds.length * wide);
    this.holds.forEach((hold, i) => all.set(hold, i * wide));
    Mesh.flow(near, all, wide, 0.5, times);
    for (const id of near.ids) this.holds[id] = all.slice(id * wide, (id + 1) * wide);
  }

  private normals(): V3[] {
    const normals = this.places.map(() => vec(0, 0));
    const at = (id: number) => this.places[id]!.at;
    for (const { corners } of this.faces) {
      const [a, b, c, d] = [at(corners[0]), at(corners[1]), at(corners[2]), at(corners[3])];
      const [ax, ay, az, bx, by, bz] = [c.x - a.x, c.y - a.y, c.z - a.z, d.x - b.x, d.y - b.y, d.z - b.z];
      const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      for (const id of corners) {
        const normal = normals[id]!;
        normal.set(normal.x + x, normal.y + y, normal.z + z);
      }
    }
    for (const { ring, middle } of this.caps) {
      ring.forEach((id, i) => {
        const next = ring[(i + 1) % ring.length]!;
        const face = at(id).clone().sub(at(middle)).cross(at(next).clone().sub(at(middle)));
        for (const one of [id, next, middle]) normals[one]!.add(face);
      });
    }
    normals.forEach((normal) => (normal.lengthSq() > 1e-20 ? normal.normalize() : normal.set(0, 1, 0)));
    return normals;
  }

  /** Moves the skin out of itself. */
  swell(by: (place: Place, normal: V3) => number): void {
    const normals = this.normals();
    const moved = this.places.map((place, i) => place.at.clone().addScaledVector(normals[i]!, by(place, normals[i]!)));
    moved.forEach((at, i) => (this.places[i]!.at = at));
  }

  write(skin: Skin, dye: (place: Place) => Dye, soft: number, bare = skin, fine?: (place: Place) => number, shrinks?: readonly [number, number]): void {
    const normals = this.normals();
    const at = (id: number) => this.places[id]!.at;
    const points = this.places.map((place, i) => new Point(place.at, normals[i]!, place, dye(place), this.holds[i]!));
    const zones: Parameters<typeof cutExact>[0] = [];
    const put = (ids: readonly [number, number, number], uvs: readonly [readonly [number, number], readonly [number, number], readonly [number, number]]) => {
      const corner = (i: 0 | 1 | 2): Corner => new Corner(points[ids[i]]!, uvs[i]);
      const face = [corner(0), corner(1), corner(2)] as const;
      if (fine) cutExact(zones, face, dye, fine);
      else putMarked(skin, face, soft, bare, shrinks);
    };
    for (const { corners: [a, b, c, d], uvs } of this.faces) {
      put([a, b, c], [uvs[0]!, uvs[1]!, uvs[2]!]);
      put([a, c, d], [uvs[0]!, uvs[2]!, uvs[3]!]);
    }
    for (const { ring, middle, dense } of this.caps) {
      const flat = (id: number, i: number): [number, number] => {
        const far = at(id).distanceTo(at(middle));
        const turn = (i / ring.length) * Math.PI * 2;
        return dense === null ? [Math.cos(turn) * far, Math.sin(turn) * far] : [Math.sin(turn) * far * (shrinks ? 1 / shrinks[0] : dense * 0.6), -Math.cos(turn) * far * dense];
      };
      ring.forEach((id, i) => put([middle, id, ring[(i + 1) % ring.length]!], [[0, 0], flat(id, i), flat(ring[(i + 1) % ring.length]!, i + 1)]));
    }
    if (fine) putZones(skin, zones, 0.04, bare);
  }
}

export interface AnimalSkin {
  spine: Spine;
  limbs: readonly Limb[];
  /** Points around the trunk, a multiple of 4. */
  columns: number;
  /** Rows between one section of the spine and the next. */
  rows: (key: number) => number;
  limbRows: number;
  /** Where the mask is above 0 the skin goes to this one, when it has another surface there. */
  bare?: Skin;
  /** How much shorter the hair is at a place along the spine than on the rest of the body, 1 to 2.5. */
  dense?: (key: number) => number;
  /** Metres of the texture around the trunk, the same at every section: a whole number of tiles, so the drawing closes, and its lines never drift apart. */
  girth?: number;
  /** The size of the texture on `bare` against that on the rest, around the trunk and along it, where `girth` and `dense` pull it together. */
  shrinks?: readonly [number, number];
  /** Half the width of the edge of a mark, in metres. */
  soft: number;
  /** For stripes: their edge is cut exactly and without a soft border, and this is how long an edge of a face may be along it, in metres. */
  fine?: (place: Place) => number;
  dye: (place: Place) => Dye;
  /** Where the skin of the trunk flows over a bend. */
  flows: (key: number, level: number) => boolean;
  /** The weight of every bone at a place of the skin at rest. */
  hold: (place: Place) => Float32Array;
  /** Moves the finished skin out, or in: muscles and furrows. */
  swell: (place: Place, normal: V3) => number;
}

function growLimb(mesh: Mesh, { sections }: Limb, limb: number, loop: readonly number[], rowsPerKey: number): number[] {
  const count = loop.length;
  const [root] = sections as [LimbSection];
  const turns = loop.map((id, j) => {
    const rel = mesh.places[id]!.at.clone().sub(root.at);
    return Math.atan2(rel.dot(root.side) / root.half, rel.x / ((root.front + root.back) / 2)) - (j * Math.PI * 2) / count;
  });
  const start = Math.atan2(turns.reduce((sum, t) => sum + Math.sin(t), 0), turns.reduce((sum, t) => sum + Math.cos(t), 0));
  const point = ({ at, fore, side, front, back, half }: LimbSection, j: number) => {
    const angle = start + (j * Math.PI * 2) / count;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return at.clone().addScaledVector(fore, c * (c > 0 ? front : back)).addScaledVector(side, s * half);
  };
  const rows: number[][] = [[...loop]];
  const fresh: number[] = [];
  const between = Math.max(Math.round(rowsPerKey * 1.5), 1);
  for (let i = 1; i < between; i++) {
    const row = loop.map((id, j) => mesh.add({ limb, key: 0, level: 0, along: 0, at: mesh.places[id]!.at.clone().lerp(point(root, j), i / between) }));
    rows.push(row);
    fresh.push(...row);
  }
  for (let r = 0; r <= (sections.length - 1) * rowsPerKey; r++) {
    const key = r / rowsPerKey;
    const i = Math.min(Math.floor(key), sections.length - 2);
    const t = key - i;
    const [a, b, c, d] = around(sections, i);
    const number = (name: "front" | "back" | "half" | "along") => curve(a[name], b[name], c[name], d[name], t);
    const section: LimbSection = {
      at: curveAt(a.at, b.at, c.at, d.at, t),
      fore: b.fore.clone().lerp(c.fore, t).normalize(),
      side: b.side,
      front: number("front"),
      back: number("back"),
      half: number("half"),
      along: number("along"),
    };
    rows.push(loop.map((_, j) => mesh.add({ limb, key, level: 0, along: section.along, at: point(section, j) })));
    if (r <= rowsPerKey / 2) fresh.push(...rows.at(-1)!);
  }
  // A limb goes around its opening the same way as the faces of the trunk, so the rows turn from row to row.
  // The hair of a leg points down, and that of the trunk to the tail.
  mesh.join(rows.map((row) => [...row].reverse()), undefined, -1);
  mesh.close(rows.at(-1)!, false);
  return fresh;
}

export function growSkin(skin: Skin, { spine, limbs, columns, rows, soft, limbRows, dye, swell, flows, hold, bare, dense, girth, shrinks, fine }: AnimalSkin): void {
  const mesh = new Mesh();
  const keys: number[] = [];
  for (let key = 0; key < spine.sections.length - 1; key++) for (let i = 0; i < rows(key); i++) keys.push(key + i / rows(key));
  keys.push(spine.sections.length - 1);
  const grid = keys.map((key) =>
    Array.from({ length: columns }, (_, c) => {
      const angle = (c / columns) * Math.PI * 2;
      return mesh.add({ limb: -1, key, level: -Math.cos(angle), along: 0, at: spine.at(key, angle) });
    })
  );
  const [low, high] = [Math.max(Math.round(columns * 0.06), 1), columns / 4];
  const holes = limbs.map(({ from, to, left }) => {
    const [first, last] = [keys.indexOf(from), keys.indexOf(to)];
    return left ? { first, last, low, high } : { first, last, low: columns - high, high: columns - low };
  });
  mesh.join(grid, (r, c) => holes.some((hole) => r >= hole.first && r < hole.last && c >= hole.low && c < hole.high), 1, dense && keys.map(dense), girth);
  mesh.close(grid[0]!, false);
  mesh.close(grid.at(-1)!, true, dense ? dense(keys.at(-1)!) : null);
  const flowing = new Set<number>();
  let times = 2;
  holes.forEach(({ first, last, low: c0, high: c1 }, limb) => {
    const reach = rows(limbs[limb]!.from);
    // Finer rows need more turns to flow equally far.
    if (reach > 1) times = Math.max(times, 12, Math.round(reach * reach * 1.35));
    const loop: number[] = [];
    for (let r = first; r < last; r++) loop.push(grid[r]![c0]!);
    for (let c = c0; c < c1; c++) loop.push(grid[last]![c]!);
    for (let r = last; r > first; r--) loop.push(grid[r]![c1]!);
    for (let c = c1; c > c0; c--) loop.push(grid[first]![c]!);
    for (const id of growLimb(mesh, limbs[limb]!, limb, loop, limbRows)) flowing.add(id);
    for (let r = Math.max(first - reach, 1); r <= Math.min(last + reach, grid.length - 2); r++) {
      for (let c = c0 - 1; c <= c1 + reach; c++) flowing.add(grid[r]![(c + columns) % columns]!);
    }
  });
  for (const row of grid) for (const id of row) if (flows(mesh.places[id]!.key, mesh.places[id]!.level)) flowing.add(id);
  const near = mesh.neighbours(flowing);
  mesh.relax(near, times);
  mesh.holds = mesh.places.map(hold);
  mesh.relaxHolds(near, Math.ceil(times / 3));
  mesh.swell(swell);
  mesh.write(skin, dye, soft, bare, fine, shrinks);
}
