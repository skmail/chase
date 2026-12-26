import * as MATHS from "../../../maths/index.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";

export type Flat = readonly [number, number];
/** A closed outline in x and y that turns counter-clockwise. */
export type Loop = readonly Flat[];
export type Height = (x: number, y: number) => number;
export const at = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);
export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** How finely a style wants its forms. */
export interface Make {
  rough: boolean;
  /** Many keys lie together, so each one takes fewer sides. */
  many: boolean;
  fat: number;
  /** Steps of a bend, or sides of a round form, that take `n` in the finest style. */
  steps(n: number): number;
  sides(n: number): number;
}
export const makeOf = (detail: number, fat: number, many: number): Make => {
  const share = Math.min(detail, 1) * (many > 5 ? 0.5 : many > 2 ? 0.62 : 1);
  return { rough: detail < 0.45, many: many > 2, fat, steps: (n) => (detail < 0.45 ? 1 : Math.max(2, Math.round(n * share))), sides: (n) => (detail < 0.45 ? clamp(Math.round(n * 0.16), 5, 14) : Math.max(10, Math.round(n * share))) };
};

export const circle = (x: number, y: number, r: number, sides: number): Loop => Array.from({ length: sides }, (_, i): Flat => [x + Math.cos((i / sides) * TAU) * r, y + Math.sin((i / sides) * TAU) * r]);
/** A polygon with round corners, outside and inside ones. */
export function filleted(points: Loop, radius: number, steps: number): Loop {
  // A piece of each side stays between two bends, so the outline can move inwards without a knot.
  const share = steps === 1 ? 0.32 : 0.42;
  return points.flatMap(([x, y], i): Flat[] => {
    const [[ax, ay], [bx, by]] = [points[(i + points.length - 1) % points.length]!, points[(i + 1) % points.length]!];
    const [a, b] = [Math.hypot(ax - x, ay - y), Math.hypot(bx - x, by - y)];
    const [p, q] = [Math.min(radius, a * share) / a, Math.min(radius, b * share) / b];
    return Array.from({ length: steps + 1 }, (_, k): Flat => {
      const t = k / steps;
      const [u, w] = [(1 - t) ** 2 * p, t ** 2 * q];
      return [x + (ax - x) * u + (bx - x) * w, y + (ay - y) * u + (by - y) * w];
    });
  });
}
export const boxLoop = (x0: number, x1: number, y0: number, y1: number, r: number, steps: number) => filleted([[x1, y0], [x1, y1], [x0, y1], [x0, y0]], r * 1.5, steps + 1);

/** The outline moved inwards, or outwards with a number below 0. */
export function inset(loop: Loop, by: number): Loop {
  if (by === 0) return loop;
  const lefts = loop.map(([x, y], i): Flat => {
    const [nx, ny] = loop[(i + 1) % loop.length]!;
    const long = Math.hypot(nx - x, ny - y) || 1;
    return [-(ny - y) / long, (nx - x) / long];
  });
  return loop.map(([x, y], i): Flat => {
    const [a, b] = [lefts[(i + loop.length - 1) % loop.length]!, lefts[i]!];
    const scale = by / Math.max(1 + a[0] * b[0] + a[1] * b[1], 0.4);
    return [x + (a[0] + b[0]) * scale, y + (a[1] + b[1]) * scale];
  });
}

/** Moved this far, does every piece of the outline keep its direction and a part of its length? If not, the outline has a knot. */
const keeps = (loop: Loop, by: number) => {
  const next = inset(loop, by);
  return loop.every(([x, y], i) => {
    const k = (i + 1) % loop.length;
    return (loop[k]![0] - x) * (next[k]![0] - next[i]![0]) + (loop[k]![1] - y) * (next[k]![1] - next[i]![1]) > 0.18 * ((loop[k]![0] - x) ** 2 + (loop[k]![1] - y) ** 2);
  });
};

export interface PlateLook {
  radius: number;
  steps: number;
  tint?: Tint;
  shift?: readonly [number, number];
}
/** Triangles for an outline with holes, as round as they can be. Thin ones would turn over in styles that bend the object. */
function trianglesOf([outer, ...holes]: MATHS.Vector2[][]): number[][] {
  const points = [outer!, ...holes].flat();
  const angleAt = (c: number, a: number, b: number) => Math.abs(points[a]!.clone().sub(points[c]!).angleTo(points[b]!.clone().sub(points[c]!)));
  const all = MATHS.ShapeUtils.triangulateShape(outer!, holes).map(([a, b, c]) => (points[b!]!.clone().sub(points[a!]!).cross(points[c!]!.clone().sub(points[a!]!)) > 0 ? [a!, b!, c!] : [a!, c!, b!]));
  for (let pass = 0, isChanged = true; pass < 12 && isChanged; pass++) {
    isChanged = false;
    const sides = new Map<string, readonly [triangle: number, far: number]>();
    const moved = new Set<number>();
    for (const [i, corners] of [...all].entries()) {
      for (let k = 0; k < 3 && !moved.has(i); k++) {
        const [a, b, c] = [corners[k]!, corners[(k + 1) % 3]!, corners[(k + 2) % 3]!];
        const other = sides.get(`${b} ${a}`);
        if (other && !moved.has(other[0]) && angleAt(c, a, b) + angleAt(other[1], a, b) > Math.PI + 1e-4) {
          const [j, d] = other;
          all[i] = [a, d, c];
          all[j] = [d, b, c];
          moved.add(i).add(j);
          isChanged = true;
        } else sides.set(`${a} ${b}`, [i, c]);
      }
    }
  }
  return all;
}
/** A plate with holes that go through it. It has two equal faces, `half` away from z = 0, and round edges. */
export function plate(skin: Skin, outer: Loop, holes: readonly Loop[], half: number | Height, { radius: wanted, steps, tint = [1, 1, 1], shift = [0, 0] }: PlateLook): void {
  const height: Height = typeof half === "number" ? () => half : half;
  const flat = 1.35;
  // Small outlines take a smaller edge.
  const share = [1, 0.7, 0.45, 0.28, 0.16].find((part) => [outer, ...holes].every((loop, i) => keeps(loop, wanted * part * flat * (i === 0 ? 1 : -1)))) ?? 0.08;
  const radius = wanted * share;
  const bend = Array.from({ length: steps + 1 }, (_, k) => (k / steps) * (Math.PI / 2)).map((a) => [radius * (1 - Math.cos(a)), radius * (1 - Math.sin(a))] as const);
  const front = [...bend, [radius * flat, 0] as const];
  for (const [i, loop] of [outer, ...holes].entries()) {
    const side = i === 0 ? 1 : -1;
    const ring = (by: number, down: number, face: 1 | -1) => inset(loop, by * side).map(([x, y]) => at(x, y, face * (height(x, y) - down)));
    const rings = [...front.toReversed().map(([by, down]) => ring(by, down, -1)), ...front.map(([by, down]) => ring(by, down, 1))];
    skin.loft(i === 0 ? rings : rings.map((points) => points.reverse()), { crease: 42, ends: [false, false], tint: () => tint, shift });
  }
  const loops = [inset(outer, radius * flat), ...holes.map((hole) => inset(hole, -radius * flat))];
  const points = loops.flat();
  const vectors = loops.map((loop) => loop.map(([x, y]) => new MATHS.Vector2(x, y)));
  const reach = 0.0005;
  for (const corners of trianglesOf(vectors)) {
    const [a, b, c] = corners.map((k) => points[k]!) as [Flat, Flat, Flat];
    const isLeft = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    for (const face of [1, -1]) {
      const [p, q, r] = (isLeft === face > 0 ? [a, b, c] : [a, c, b]) as [Flat, Flat, Flat];
      const normals = [p, q, r].map(([x, y]) => at(height(x - reach, y) - height(x + reach, y), height(x, y - reach) - height(x, y + reach), 2 * reach * face).normalize());
      const place = ([x, y]: Flat) => at(x, y, face * height(x, y));
      const uv = ([x, y]: Flat) => [x + shift[0], y + shift[1]] as const;
      skin.triangle([place(p), place(q), place(r)], [uv(p), uv(q), uv(r)], { normals, tints: [tint, tint, tint] });
    }
  }
}

/** A closed loop of wire in the plane of x and y. `wide` is its radius in that plane, and `deep` its radius across it. */
export function wire(skin: Skin, loop: Loop, wide: number, deep: number, sides: number, { z = 0, tint, shift }: { z?: number; tint?: Tint; shift?: readonly [number, number] } = {}): void {
  const count = loop.length;
  const rings = Array.from({ length: count + 1 }, (_, i) => {
    const [x, y] = loop[i % count]!;
    const [[ax, ay], [bx, by]] = [loop[(i + count - 1) % count]!, loop[(i + 1) % count]!];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [(by - ay) / long, -(bx - ax) / long];
    const turn = Math.atan2((x - ax) * (by - y) - (y - ay) * (bx - x), (x - ax) * (bx - x) + (y - ay) * (by - y));
    const curve = turn / (long / 2);
    // In a sharp bend the inner side of the wire is pressed flat, so it never folds over itself.
    const out = (angle: number) => {
      const reach = Math.cos(angle) * wide;
      return reach * curve < -0.6 ? -0.6 / curve : reach;
    };
    return Array.from({ length: sides }, (_, k) => {
      const angle = -(k / sides) * TAU;
      return at(x + nx * out(angle), y + ny * out(angle), z + Math.sin(angle) * deep);
    });
  });
  skin.loft(rings, { crease: 80, ends: [false, false], ...(tint && { tint: () => tint }), ...(shift && { shift }) });
}

/** The half round of a collar, for a turned profile: [radius, distance]. */
export const bulge = (r: number, out: number, middle: number, half: number, steps: number): Flat[] =>
  Array.from({ length: steps + 1 }, (_, i): Flat => [r + out * Math.sin((i / steps) * Math.PI) ** 0.8, middle - half * Math.cos((i / steps) * Math.PI)]);
export const ball = (skin: Skin, { x, y, z }: MATHS.Vector3, r: number, make: Make, tint?: Tint) => {
  const steps = make.rough ? 4 : make.steps(12);
  const profile = Array.from({ length: steps + 1 }, (_, i): Flat => [r * Math.sin((i / steps) * Math.PI), r * (1 - Math.cos((i / steps) * Math.PI))]);
  skin.lathe(at(x, y - r, z), at(0, 1, 0), profile, { sides: make.rough ? 5 : make.sides(32), crease: 80, ends: [false, false], ...(tint && { tint: () => tint }) });
};

export type Role = "metal" | "ring" | "plastic" | "cloth" | "light";
/** One thing that hangs on the ring, or lies alone. It stands on its tip, with y up and z across its flat side. */
export class Piece {
  readonly skins = new Map<Role, Skin>();
  readonly tint: Tint;
  readonly shift: readonly [number, number];
  /** Where a ring goes through it. `half` is half its thickness there. */
  hole = { x: 0, y: 0, r: 0.01, half: 0.002 };
  /** A round place of the shank, for things that are tied to it. */
  stem: { y: number; r: number; half?: number } | null = null;
  constructor(tint: Tint, shift: readonly [number, number]) {
    this.tint = tint;
    this.shift = shift;
  }
  of(role: Role): Skin {
    const skin = this.skins.get(role) ?? new Skin();
    this.skins.set(role, skin);
    return skin;
  }
}
