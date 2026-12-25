/**
 * The basic forms that most objects are made of: lofts, tubes, turned forms and bars. Texture coordinates are in metres,
 * with v along the form, and edges are smooth or hard by their angle.
 */
import type { Mark, Marks } from "./areas.ts";
import * as MATHS from "../maths/index.ts";
import { type Hold, HOLDS } from "./rig.ts";

export type Tint = readonly [number, number, number];
type Point = Readonly<MATHS.Vector3>;
/** A number, or a number that changes from 0 at the start of the form to 1 at its end. */
export type Along = number | ((t: number) => number);

export interface SkinOptions {
  /** Edges with a sharper angle stay hard, in degrees. 180 is smooth everywhere, 0 is hard everywhere. */
  crease?: number;
  /** Multiplies the colour of the surface. `t` is 0 at the first ring and 1 at the last. */
  tint?: (point: Point, t: number) => Tint;
  /** Closes the first and the last ring. Leave an end open only when it is inside another part. */
  ends?: readonly [boolean, boolean];
  /** Keeps the faces of a closed body on its inner side, for a hollow that one looks into. */
  inward?: boolean;
  /**
   * For what lies on another part: rings, wires, seams, cords, moss. This share of every ring, on the side away from its first point, is
   * inside the other part and gets no faces. In a tube the first point lies in the direction of `up`. 0.4 fits a round section sunk by half.
   */
  seat?: number;
  /** Moves the drawing, in metres, so two parts do not show the same spot of it. */
  shift?: readonly [number, number];
  /** For a drawing with clear shapes, such as panes or tiles: the `metres` of its texture. It goes round a whole number of times, so its two ends meet. */
  repeat?: number;
}
export interface TubeOptions extends SkinOptions {
  sides: number;
  /** Radius at a place, as a factor, for ribs, dents and flat sides. The angle is in radians. */
  shape?: (t: number, angle: number) => number;
  /** Where angle 0 points. Any direction that is not along the path. */
  up?: Point;
}
export interface BarOptions extends SkinOptions {
  /** Size across the path: sideways, and in the direction of `up`. */
  width: Along;
  height: Along;
  /** Width of the cut-off edges in metres. The ends get it too. */
  bevel: number;
  up?: Point;
}

const UP: Point = new MATHS.Vector3(0, 1, 0);
const WHITE: Tint = [1, 1, 1];
/** How much narrower or wider than its real size the texture may be. The check allows 4. */
const WIDEST_SQUEEZE = 2.5;
const valueAt = (value: Along, t: number) => (typeof value === "number" ? value : value(t));

export interface Frame {
  at: MATHS.Vector3;
  /** `side` x `up` = `along`. */
  along: MATHS.Vector3;
  side: MATHS.Vector3;
  up: MATHS.Vector3;
  t: number;
}

/** Axes along a path that do not twist. `t` follows the real length. */
export function framesOf(path: readonly Point[], up: Point = UP): Frame[] {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  let carried = up.clone();
  return path.map((at, i) => {
    const along = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    carried = carried.clone().addScaledVector(along, -carried.dot(along));
    // The path runs along `up`, so any direction across it will do.
    if (carried.lengthSq() < 1e-8) carried.set(along.z, along.x, along.y).addScaledVector(along, -(along.z * along.x + along.x * along.y + along.y * along.z));
    carried.normalize();
    return { at: at.clone(), along, side: carried.clone().cross(along), up: carried, t: lengths[i]! / (lengths.at(-1)! || 1) };
  });
}

const moved = (frame: Frame, by: number): Frame => ({ ...frame, at: frame.at.clone().addScaledVector(frame.along, by) });
const across = ({ at, side, up }: Frame, x: number, y: number) => at.clone().addScaledVector(side, x).addScaledVector(up, y);

/** Numbers that go straight into a geometry. It grows by doubling, so a large form leaves no garbage behind. */
class Floats {
  private data = new Float32Array(1152);
  length = 0;

  /** Makes room for more numbers and returns where they start. The caller fills them in. */
  add(count: number): { data: Float32Array; at: number } {
    const at = this.length;
    this.length += count;
    if (this.length > this.data.length) {
      const larger = new Float32Array(Math.max(this.data.length * 2, this.length));
      larger.set(this.data);
      this.data = larger;
    }
    return { data: this.data, at };
  }

  copy(): Float32Array {
    return this.data.slice(0, this.length);
  }
}

/** One corner takes 11 numbers in `corners`: its place, its normal, u and v, and its tint. */
const CORNER = 11;

/** Whether rings that make a closed body, with two ends or as a circle, turn the wrong way against the path through their middles. */
function isInsideOut(rings: readonly (readonly Point[])[], ends: readonly [boolean, boolean]): boolean {
  const last = rings.at(-1)!;
  const isCircle = rings[0]!.every((p, i) => p.distanceToSquared(last[i]!) < 1e-12);
  if (!isCircle && !(ends[0] && ends[1])) return false;
  const sections = rings.map((ring) => {
    const middle = new MATHS.Vector3();
    for (const p of ring) middle.addScaledVector(p, 1 / ring.length);
    let [x, y, z] = [0, 0, 0];
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!];
      const [ax, ay, az, bx, by, bz] = [a.x - middle.x, a.y - middle.y, a.z - middle.z, b.x - middle.x, b.y - middle.y, b.z - middle.z];
      [x, y, z] = [x + ay * bz - az * by, y + az * bx - ax * bz, z + ax * by - ay * bx];
    }
    return { middle, area: new MATHS.Vector3(x, y, z) };
  });
  let [swept, all] = [0, 0];
  for (let r = 1; r < sections.length; r++) {
    const [one, other] = [sections[r - 1]!, sections[r]!];
    const step = other.middle.clone().sub(one.middle);
    const mean = one.area.clone().add(other.area);
    swept += mean.dot(step);
    all += mean.length() * step.length();
  }
  return swept < -0.02 * all;
}

/** The normal and the area of every face between the rings. */
function facesOf(rings: readonly (readonly Point[])[]): Float64Array {
  const columns = rings[0]!.length;
  const last = rings.length - 1;
  const at = (row: number, column: number) => rings[row]![column % columns]!;
  const faces = new Float64Array(last * columns * 4);
  for (let r = 0, i = 0; r < last; r++) {
    for (let c = 0; c < columns; c++, i += 4) {
      const [p, q, s, t] = [at(r, c), at(r + 1, c + 1), at(r, c + 1), at(r + 1, c)];
      const [ax, ay, az] = [q.x - p.x, q.y - p.y, q.z - p.z];
      const [bx, by, bz] = [t.x - s.x, t.y - s.y, t.z - s.z];
      const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const area = Math.sqrt(x * x + y * y + z * z);
      const scale = 1 / (area || 1);
      faces[i] = x * scale;
      faces[i + 1] = y * scale;
      faces[i + 2] = z * scale;
      faces[i + 3] = area;
    }
  }
  return faces;
}

/** Collects the triangles of one material. */
export class Skin {
  private readonly position = new Floats();
  private readonly normal = new Floats();
  private readonly uv = new Floats();
  private readonly color = new Floats();
  private readonly holds: (Hold | undefined)[] = [];
  private readonly bones = new Floats();
  private readonly weights = new Floats();
  /** The bones that a point follows, for everything that is added after it is set. Only for objects with a rig. */
  follow: ((point: Point) => Hold) | undefined;
  /** What everything that is added after it is set means for the styles: `skin.mark = mark("band")`, and `undefined` ends it. */
  mark: Mark | undefined;
  /** Hair: nothing stands on it, and it can lie on the ground. */
  isHair = false;
  private readonly marks: Mark[] = [];
  private readonly marked: number[] = [];
  /** Room for the four corners of a face. Plain numbers, because a large form has a hundred thousand corners. */
  private readonly corners = new Float64Array(CORNER * 4);

  get triangles(): number {
    return this.position.length / 9;
  }

  /** One triangle that is seen from where its corners turn counter-clockwise. Without an area it is left out. */
  triangle(corners: readonly [Point, Point, Point], uvs: readonly (readonly [number, number])[], { normals, tints, holds }: { normals?: readonly Point[]; tints?: readonly Tint[]; holds?: readonly Hold[] } = {}): void {
    for (let k = 0; k < 3; k++) {
      const [p, n, uv, tint] = [corners[k]!, normals?.[k], uvs[k]!, tints?.[k] ?? WHITE];
      this.setCorner(k, p, uv[0], uv[1], tint);
      this.holds[k] = holds ? holds[k] : this.follow?.(p);
      if (n) this.corners.set([n.x, n.y, n.z], k * CORNER + 3);
    }
    this.addTriangle(0, 1, 2, normals === undefined);
  }

  private setCorner(k: number, p: Point, u: number, v: number, tint: Tint): void {
    const { corners } = this;
    const at = k * CORNER;
    corners[at] = p.x;
    corners[at + 1] = p.y;
    corners[at + 2] = p.z;
    corners[at + 6] = u;
    corners[at + 7] = v;
    corners[at + 8] = tint[0];
    corners[at + 9] = tint[1];
    corners[at + 10] = tint[2];
  }

  /** Adds three of the corners as a triangle. `flat` gives all of them the normal of the triangle. */
  private addTriangle(a: number, b: number, c: number, flat: boolean): void {
    const { corners } = this;
    const [i, j, k] = [a * CORNER, b * CORNER, c * CORNER];
    const [ax, ay, az] = [corners[j]! - corners[i]!, corners[j + 1]! - corners[i + 1]!, corners[j + 2]! - corners[i + 2]!];
    const [bx, by, bz] = [corners[k]! - corners[i]!, corners[k + 1]! - corners[i + 1]!, corners[k + 2]! - corners[i + 2]!];
    const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const square = x * x + y * y + z * z;
    if (square < 1e-16) return;
    const scale = 1 / Math.sqrt(square);
    if (this.mark) {
      if (this.marks.at(-1) !== this.mark) this.marks.push(this.mark);
      this.marked[this.triangles] = this.marks.length;
    }
    if (this.holds[a]) for (const n of [a, b, c]) this.addHold(this.holds[n]!);
    const [position, normal, uv, color] = [this.position.add(9), this.normal.add(9), this.uv.add(6), this.color.add(9)];
    for (let n = 0; n < 3; n++) {
      const from = n === 0 ? i : n === 1 ? j : k;
      for (let d = 0; d < 3; d++) {
        position.data[position.at + n * 3 + d] = corners[from + d]!;
        normal.data[normal.at + n * 3 + d] = flat ? (d === 0 ? x : d === 1 ? y : z) * scale : corners[from + 3 + d]!;
        color.data[color.at + n * 3 + d] = corners[from + 8 + d]!;
      }
      uv.data[uv.at + n * 2] = corners[from + 6]!;
      uv.data[uv.at + n * 2 + 1] = corners[from + 7]!;
    }
  }

  /** Every so many corners, and the bones that each of them follows. */
  places(every: number): { at: MATHS.Vector3; hold: Hold }[] {
    const [position, bones, weights] = [this.position.copy(), this.bones.copy(), this.weights.copy()];
    return Array.from({ length: Math.ceil(position.length / 3 / every) }, (_, i) => {
      const k = i * every;
      return { at: new MATHS.Vector3().fromArray(position, k * 3), hold: Array.from({ length: HOLDS }, (_n, n) => [bones[k * HOLDS + n]!, weights[k * HOLDS + n]!] as const) };
    });
  }

  private addHold(hold: Hold): void {
    const [bones, weights] = [this.bones.add(HOLDS), this.weights.add(HOLDS)];
    for (let n = 0; n < HOLDS; n++) {
      bones.data[bones.at + n] = hold[n]?.[0] ?? 0;
      weights.data[weights.at + n] = hold[n]?.[1] ?? 0;
    }
  }

  /**
   * A surface through closed rings with the same number of points, which turn counter-clockwise seen from the end. When rings that
   * make a closed body turn the other way, they are turned round, or one would see only the back of its faces.
   */
  loft(given: readonly (readonly Point[])[], { crease = 40, tint = () => WHITE, ends = [true, true], shift = [0, 0], inward = false, seat = 0, repeat }: SkinOptions = {}): void {
    const rings = !inward && isInsideOut(given, ends) ? given.map(([first, ...others]) => [first!, ...others.reverse()]) : given;
    const columns = rings[0]!.length;
    const last = rings.length - 1;
    const limit = Math.cos((crease * Math.PI) / 180) - 1e-6;
    const at = (row: number, column: number) => rings[row]![column % columns]!;
    const faces = facesOf(rings);
    // A corner takes the faces around it that turn less than the crease angle from its own face.
    const setNormal = (k: number, row: number, column: number, own: number) => {
      const [ox, oy, oz] = [faces[own]!, faces[own + 1]!, faces[own + 2]!];
      let [x, y, z] = [0, 0, 0];
      for (let r = Math.max(row - 1, 0); r <= row && r < last; r++) {
        for (let c = column - 1; c <= column; c++) {
          const f = (r * columns + ((c + columns) % columns)) * 4;
          const [nx, ny, nz, area] = [faces[f]!, faces[f + 1]!, faces[f + 2]!, faces[f + 3]!];
          if (nx * ox + ny * oy + nz * oz < limit) continue;
          x += nx * area;
          y += ny * area;
          z += nz * area;
        }
      }
      const square = x * x + y * y + z * z;
      const scale = 1 / Math.sqrt(square);
      const { corners } = this;
      corners[k * CORNER + 3] = square < 1e-20 ? ox : x * scale;
      corners[k * CORNER + 4] = square < 1e-20 ? oy : y * scale;
      corners[k * CORNER + 5] = square < 1e-20 ? oz : z * scale;
    };

    const around = rings.map((ring) => {
      const sums = [0];
      for (let c = 1; c <= columns; c++) sums.push(sums[c - 1]! + ring[c % columns]!.distanceTo(ring[c - 1]!));
      return sums;
    });
    const length = [0];
    for (let r = 1; r <= last; r++) length.push(length[r - 1]! + rings[r]!.reduce((sum, p, c) => sum + p.distanceTo(at(r - 1, c)), 0) / columns);
    // One texture width for the whole form keeps the grain straight. Only a very thin or thick place gets its own.
    const mean = around.reduce((sum, sums, r) => sum + (sums[columns]! * (length[Math.min(r + 1, last)]! - length[Math.max(r - 1, 0)]!)) / 2, 0) / (length[last]! || 1);
    const widths = around.map((sums) => repeat ? Math.max(Math.round(mean / repeat), 1) * repeat : Math.min(Math.max(mean, sums[columns]! / WIDEST_SQUEEZE), sums[columns]! * WIDEST_SQUEEZE));
    const tints = rings.map((ring, r) => ring.map((p) => tint(p, last === 0 ? 0 : r / last)));
    const { follow } = this;
    const holds = follow && rings.map((ring) => ring.map(follow));
    const setCorner = (k: number, row: number, column: number, own: number) => {
      this.holds[k] = holds?.[row]![column % columns];
      const u = (around[row]![column]! / (around[row]![columns]! || 1) - 0.5) * widths[row]!;
      this.setCorner(k, at(row, column), shift[0] + u, shift[1] + length[row]!, tints[row]![column % columns]!);
      setNormal(k, row, column, own);
    };

    for (let r = 0; r < last; r++) {
      for (let c = 0; c < columns; c++) {
        if (Math.abs(c + 0.5 - columns / 2) < (columns * seat) / 2) continue;
        const own = (r * columns + c) * 4;
        setCorner(0, r, c, own);
        setCorner(1, r, c + 1, own);
        setCorner(2, r + 1, c + 1, own);
        setCorner(3, r + 1, c, own);
        // Where a turned form ends in a point, one of the two has no area.
        if (at(r, c).distanceToSquared(at(r, c + 1)) > 0) this.addTriangle(0, 1, 2, false);
        if (at(r + 1, c).distanceToSquared(at(r + 1, c + 1)) > 0) this.addTriangle(0, 2, 3, false);
      }
    }
    if (ends[0]) this.cap([...rings[0]!].reverse(), (p) => tint(p, 0), shift);
    if (ends[1]) this.cap(rings[last]!, (p) => tint(p, 1), shift);
  }

  /** Closes a ring with a flat end, seen from where the ring turns counter-clockwise. */
  private cap(ring: readonly Point[], tint: (point: Point) => Tint, shift: readonly [number, number]): void {
    const middle = ring.reduce((sum, p) => sum.add(p), new MATHS.Vector3()).divideScalar(ring.length);
    const facing = new MATHS.Vector3();
    ring.forEach((p, i) => facing.add(p.clone().sub(middle).cross(ring[(i + 1) % ring.length]!.clone().sub(middle))));
    if (facing.lengthSq() < 1e-20) return;
    facing.normalize();
    const x = ring[0]!.clone().sub(middle);
    x.addScaledVector(facing, -x.dot(facing)).normalize();
    const y = facing.clone().cross(x);
    const flat = (p: Point): [number, number] => {
      const from = p.clone().sub(middle);
      return [shift[0] + from.dot(x), shift[1] + from.dot(y)];
    };
    const outline = ring.map((p) => new MATHS.Vector2(...flat(p)));
    const heart = new MATHS.Vector2(...shift);
    // Around the middle of a hollow form, such as the end of a gutter, the faces would lie over each other.
    if (outline.some((p, i) => p.clone().sub(heart).cross(outline[(i + 1) % ring.length]!.clone().sub(heart)) < -1e-9)) {
      for (const corners of MATHS.ShapeUtils.triangulateShape(outline, [])) {
        const three = corners.map((i) => ring[i!]!) as [Point, Point, Point];
        this.triangle(three, three.map(flat), { tints: three.map(tint) as [Tint, Tint, Tint] });
      }
      return;
    }
    ring.forEach((p, i) => {
      const next = ring[(i + 1) % ring.length]!;
      this.triangle([middle, p, next], [flat(middle), flat(p), flat(next)], { tints: [tint(middle), tint(p), tint(next)] });
    });
  }

  /** A round form along a path: branches, legs, pipes, ropes, handles. */
  tube(path: readonly Point[], radius: Along, { sides, shape = () => 1, up, ...skin }: TubeOptions): void {
    const rings = framesOf(path, up).map((frame) =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        const reach = Math.max(valueAt(radius, frame.t) * shape(frame.t, angle), 1e-4);
        return across(frame, Math.cos(angle) * reach, Math.sin(angle) * reach);
      })
    );
    this.loft(rings, { crease: 60, ...skin });
  }

  /** A turned form: pots, wheels, knobs, bottles. The profile has [radius, distance along the axis] from start to end. With radius 0 it ends in a point. */
  lathe(base: Point, axis: Point, profile: readonly (readonly [number, number])[], { sides, shape = () => 1, up, ...skin }: TubeOptions): void {
    const [frame] = framesOf([base, base.clone().add(axis)], up) as [Frame];
    const rings = profile.map(([radius, distance], row) => {
      const place = moved(frame, distance);
      return Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        const reach = radius === 0 ? 0 : Math.max(radius * shape(row / (profile.length - 1), angle), 1e-4);
        return across(place, Math.cos(angle) * reach, Math.sin(angle) * reach);
      });
    });
    this.loft(rings, skin);
  }

  /** A bar with cut-off edges along a path: planks, beams, posts, straps. A few points with small offsets make it worn. */
  bar(path: readonly Point[], { width, height, bevel, up, ...skin }: BarOptions): void {
    const frames = framesOf(path, up);
    const ring = (frame: Frame, inset: number) => {
      const [w, h] = [valueAt(width, frame.t) / 2 - inset, valueAt(height, frame.t) / 2 - inset];
      const cut = Math.min(bevel, w * 0.45, h * 0.45);
      const [x, y] = [w - cut, h - cut];
      return ([[w, -y], [w, y], [x, h], [-x, h], [-w, y], [-w, -y], [-x, -h], [x, -h]] as const).map(([a, b]) => across(frame, a, b));
    };
    const [first, final] = [frames[0]!, frames.at(-1)!];
    const smallest = Math.min(...[0, 1].flatMap((t) => [valueAt(width, t), valueAt(height, t)]));
    const end = Math.min(bevel, smallest * 0.2, path[0]!.distanceTo(path[1]!) * 0.4, path.at(-1)!.distanceTo(path.at(-2)!) * 0.4);
    this.loft([ring(first, end), ring(moved(first, end), 0), ...frames.slice(1, -1).map((frame) => ring(frame, 0)), ring(moved(final, -end), 0), ring(final, end)], { crease: 30, ...skin });
  }

  geometry(): MATHS.BufferGeometry {
    const geometry = new MATHS.BufferGeometry();
    for (const [name, values, size] of [["position", this.position, 3], ["normal", this.normal, 3], ["uv", this.uv, 2], ["color", this.color, 3]] as const) {
      geometry.setAttribute(name, new MATHS.BufferAttribute(values.copy(), size));
    }
    if (this.weights.length > 0) {
      if (this.weights.length * 3 !== this.position.length * HOLDS) throw new Error("Some corners of a skin follow bones, and others do not");
      geometry.setAttribute("skinIndex", new MATHS.BufferAttribute(new Uint16Array(this.bones.copy()), HOLDS));
      geometry.setAttribute("skinWeight", new MATHS.BufferAttribute(this.weights.copy(), HOLDS));
    }
    if (this.marks.length > 0) geometry.userData.marks = { list: [...this.marks], of: Uint16Array.from({ length: this.triangles }, (_, i) => this.marked[i] ?? 0) } satisfies Marks;
    return geometry;
  }
}
