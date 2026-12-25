import * as MATHS from "../../../maths/index.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";
import { whole, type Flat, type Plan } from "./plan-kit.ts";

export type Height = (u: number, v: number) => number;
export type Shade = (point: Flat) => Tint;
type Cover = "ground" | "paint";
interface Piece {
  points: Flat[];
  box: Box;
  cover: Cover;
  shades: Shade[];
  /** The whole cell that the piece was cut from. */
  cell: readonly Flat[];
}

const signed = (points: readonly Flat[]) => points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length]![1] - points[(i + 1) % points.length]![0] * y, 0) / 2;
const turned = (points: readonly Flat[]) => (signed(points) < 0 ? points.toReversed() : [...points]);

/** The parts of a convex polygon on both sides of the line from a to b. */
function split(points: Flat[], a: Flat, b: Flat): [inside: Flat[], outside: Flat[]] {
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const away = points.map(([x, y]) => ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / size);
  if (away.every((d) => d >= -1e-6)) return [points, []];
  if (away.every((d) => d <= 1e-6)) return [[], points];
  const [inside, outside]: [Flat[], Flat[]] = [[], []];
  points.forEach((point, i) => {
    const k = (i + 1) % points.length;
    const [d, e] = [away[i]!, away[k]!];
    if (d >= -1e-6) inside.push(point);
    if (d <= 1e-6) outside.push(point);
    if ((d > 1e-6 && e < -1e-6) || (d < -1e-6 && e > 1e-6)) {
      const t = d / (d - e);
      const next = points[k]!;
      const cut: Flat = [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t];
      inside.push(cut);
      outside.push(cut);
    }
  });
  return [inside, outside];
}

type Box = readonly [number, number, number, number];
function boxOf(points: readonly Flat[]): Box {
  let [a, b, c, d] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [u, v] of points) {
    a = Math.min(a, u);
    b = Math.max(b, u);
    c = Math.min(c, v);
    d = Math.max(d, v);
  }
  return [a, b, c, d];
}

/** Room for a point in a table. Points that lie less than a hundredth of a millimetre apart are one point. */
const keyOf = (u: number, v: number) => Math.round(u * 1e5) * 1e8 + Math.round(v * 1e5);
const CELL = 0.4;
const cellOf = (u: number, v: number) => Math.floor(u / CELL) * 4096 + Math.floor(v / CELL);

/** Puts the corners of all neighbours into the edges of each piece, so no gap can open between them. */
function joinCorners(pieces: readonly Piece[]): void {
  const cells = new Map<number, Flat[]>();
  const known = new Set<number>();
  for (const { points } of pieces) {
    for (const point of points) {
      const key = keyOf(...point);
      if (known.has(key)) continue;
      known.add(key);
      const cell = cells.get(cellOf(...point));
      if (cell) cell.push(point);
      else cells.set(cellOf(...point), [point]);
    }
  }
  const between = (a: Flat, b: Flat): Flat[] => {
    const [du, dv] = [b[0] - a[0], b[1] - a[1]];
    const size = Math.hypot(du, dv);
    const found: { t: number; point: Flat }[] = [];
    const [u0, u1, v0, v1] = boxOf([a, b]);
    for (let i = Math.floor((u0 - 1e-5) / CELL); i <= Math.floor((u1 + 1e-5) / CELL); i++) {
      for (let k = Math.floor((v0 - 1e-5) / CELL); k <= Math.floor((v1 + 1e-5) / CELL); k++) {
        for (const point of cells.get(i * 4096 + k) ?? []) {
          const [x, y] = [point[0] - a[0], point[1] - a[1]];
          const t = (x * du + y * dv) / size;
          if (t > 1.5e-5 && t < size - 1.5e-5 && Math.abs(x * dv - y * du) / size < 4e-6) found.push({ t, point });
        }
      }
    }
    return found.sort((p, q) => p.t - q.t).map(({ point }) => point);
  };
  for (const piece of pieces) piece.points = piece.points.flatMap((a, i) => {
    const b = piece.points[(i + 1) % piece.points.length]!;
    return Math.hypot(b[0] - a[0], b[1] - a[1]) < 2e-5 ? [a] : [a, ...between(a, b)];
  });
}

/** Thinner triangles are only left over from two cuts beside each other. */
const isSliver = (three: readonly Flat[]) => {
  const longest = Math.max(...three.map(([u, v], i) => Math.hypot(three[(i + 1) % 3]![0] - u, three[(i + 1) % 3]![1] - v)));
  return (Math.abs(signed(three)) * 2) / (longest || 1) < 5e-5;
};

const areaOf = (a: Flat, b: Flat, c: Flat) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;

/** Triangles that use every corner of a convex polygon, also those in the middle of an edge. */
function trianglesOf(points: readonly Flat[], smallest: number): (readonly [Flat, Flat, Flat])[] {
  const count = points.length;
  let [best, least] = [0, -1];
  for (let start = 0; start < count; start++) {
    let own = Infinity;
    for (let i = 1; i < count - 1; i++) own = Math.min(own, areaOf(points[start]!, points[(start + i) % count]!, points[(start + i + 1) % count]!));
    if (own > least) [best, least] = [start, own];
  }
  if (least > smallest) return Array.from({ length: count - 2 }, (_, i) => [points[best]!, points[(best + i + 1) % count]!, points[(best + i + 2) % count]!] as const);
  const middle: Flat = [points.reduce((sum, [u]) => sum + u, 0) / count, points.reduce((sum, [, v]) => sum + v, 0) / count];
  return points.map((point, i) => [middle, point, points[(i + 1) % count]!] as const).filter(([a, b, c]) => areaOf(a, b, c) > 1e-9);
}

/** The surface of the road as a flat sheet that paint, patches and holes are cut into. So nothing ever lies on top of it. */
export class Sheet {
  private pieces: Piece[] = [];
  private readonly cells: readonly Piece[];
  private readonly plan: Plan;
  private readonly height: Height;

  constructor(plan: Plan, height: Height, shade: Shade) {
    [this.plan, this.height] = [plan, height];
    const { rows, columns } = plan;
    for (let r = 1; r < rows.length; r++) {
      const [low, high] = [rows[r - 1]!, rows[r]!];
      if (high.v - low.v < 1e-6) continue;
      const at = (row: typeof low, u: number): Flat => [Math.min(Math.max(u, row.left), row.right), row.v];
      const list = [-Infinity, ...columns, Infinity];
      for (let c = 1; c < list.length; c++) {
        const [a, b, d, e] = [at(low, list[c - 1]!), at(low, list[c]!), at(high, list[c]!), at(high, list[c - 1]!)];
        const points = [a, b, d, e].filter((point, i, all) => Math.hypot(point[0] - all[(i + 1) % 4]![0], point[1] - all[(i + 1) % 4]![1]) > 1e-6);
        // In a bend each cell is two triangles, because only a flat triangle keeps straight cuts straight.
        const cells = plan.isBent && points.length === 4 ? [[points[0]!, points[1]!, points[2]!], [points[0]!, points[2]!, points[3]!]] : [points];
        for (const cell of cells) if (cell.length > 2) this.pieces.push({ points: cell, cell, box: boxOf(cell), cover: "ground", shades: [shade] });
      }
    }
    this.cells = this.pieces.map((piece) => ({ ...piece }));
  }

  /** The spot in space for a point of a cell. */
  private inCell(cell: readonly Flat[], [u, v]: Flat, y: number): MATHS.Vector3 {
    const { plan } = this;
    if (!plan.isBent) return plan.place(u, v, y);
    const [a, b, c] = cell as [Flat, Flat, Flat];
    const all = signed([a, b, c]);
    const [p, q] = [signed([[u, v], b, c]) / all, signed([a, [u, v], c]) / all];
    return plan.place(a[0], a[1], 0).multiplyScalar(p).addScaledVector(plan.place(b[0], b[1], 0), q).addScaledVector(plan.place(c[0], c[1], 0), 1 - p - q).setY(y);
  }

  /** The spot in space for any point of the road, on the same flat cells as the road itself. */
  place(u: number, v: number, y: number): MATHS.Vector3 {
    const cell = this.plan.isBent && this.cells.find(({ box: [a, b, c, d], points }) => u >= a && u <= b && v >= c && v <= d && points.every((p, i) => areaOf(p, points[(i + 1) % points.length]!, [u, v]) >= -1e-9));
    return cell ? this.inCell(cell.points, [u, v], y) : this.plan.place(u, v, y);
  }

  /** What lies inside the convex polygon gets another cover or shade, or is taken out. */
  private cut(shape: readonly Flat[], change: (piece: Piece) => Piece | null): void {
    const polygon = turned(shape);
    const [u0, u1, v0, v1] = boxOf(polygon);
    const kept: Piece[] = [];
    for (const piece of this.pieces) {
      const [a, b, c, d] = piece.box;
      if (a >= u1 || b <= u0 || c >= v1 || d <= v0) {
        kept.push(piece);
        continue;
      }
      let rest = piece.points;
      const cuts: Flat[][] = [];
      for (let i = 0; i < polygon.length && rest.length > 2; i++) {
        const [inside, outside] = split(rest, polygon[i]!, polygon[(i + 1) % polygon.length]!);
        if (outside.length > 2) cuts.push(outside);
        rest = inside;
      }
      if (rest.length < 3 || Math.abs(signed(rest)) < 1e-9) {
        kept.push(piece);
        continue;
      }
      kept.push(...cuts.map((points) => ({ ...piece, points, box: boxOf(points) })));
      const changed = change({ ...piece, points: rest, box: boxOf(rest) });
      if (changed) kept.push(changed);
    }
    this.pieces = kept;
  }

  /** A convex spot whose shade goes over into its surroundings within `soft` metres. */
  spot(shape: readonly Flat[], soft: number, inner: Tint, outer: Tint, cover?: Cover): void {
    const polygon = turned(shape);
    const edges = polygon.map((a, i) => {
      const b = polygon[(i + 1) % polygon.length]!;
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { a, nu: -(b[1] - a[1]) / size, nv: (b[0] - a[0]) / size };
    });
    const depth = ([u, v]: Flat) => edges.reduce((least, { a, nu, nv }) => Math.min(least, (u - a[0]) * nu + (v - a[1]) * nv), Infinity);
    const shade: Shade = (point) => {
      const t = soft > 0 ? Math.min(Math.max(depth(point) / soft, 0), 1) : 1;
      return [outer[0] + (inner[0] - outer[0]) * t, outer[1] + (inner[1] - outer[1]) * t, outer[2] + (inner[2] - outer[2]) * t];
    };
    this.cut(polygon, (piece) => ({ ...piece, cover: cover ?? piece.cover, shades: cover ? [shade] : [...piece.shades, shade] }));
    if (soft <= 0) return;
    // The inner outline gives the shade its own corners.
    const middle = polygon.reduce((sum, [u, v]): Flat => [sum[0] + u / polygon.length, sum[1] + v / polygon.length], [0, 0] as Flat);
    const inset = edges.map((edge, i): Flat => {
      const last = edges[(i + edges.length - 1) % edges.length]!;
      const [p, q] = [soft + edge.a[0] * edge.nu + edge.a[1] * edge.nv, soft + last.a[0] * last.nu + last.a[1] * last.nv];
      const turn = edge.nu * last.nv - edge.nv * last.nu;
      if (Math.abs(turn) < 1e-3) return [edge.a[0] + edge.nu * soft, edge.a[1] + edge.nv * soft];
      return [(p * last.nv - q * edge.nv) / turn, (q * edge.nu - p * last.nu) / turn];
    });
    if (depth(middle) > soft * 1.05) this.cut(inset, (piece) => piece);
  }

  /** Takes out a round or ragged hole. The outline goes around the middle once. */
  hole(middle: Flat, outline: readonly Flat[]): void {
    outline.forEach((point, i) => this.cut([middle, point, outline[(i + 1) % outline.length]!], () => null));
  }

  normal([u, v]: Flat): MATHS.Vector3 {
    const { place } = this.plan;
    const step = 0.02;
    if (!this.plan.isBent) return new MATHS.Vector3(this.height(u - step, v) - this.height(u + step, v), step * 2, this.height(u, v - step) - this.height(u, v + step)).normalize();
    const across = place(u + step, v, this.height(u + step, v)).sub(place(u - step, v, this.height(u - step, v)));
    const along = place(u, v + step, this.height(u, v + step)).sub(place(u, v - step, this.height(u, v - step)));
    return along.cross(across).normalize();
  }

  /** Where a point lies in the drawing. Side arms have the drawing of their own road. */
  uv([u, v]: Flat, [mu, mv]: Flat, tile: number): Flat {
    const { half, reach, open } = this.plan;
    const k = whole(open.right ? reach : reach * 2, tile);
    if (open.right && mu > half && Math.abs(mv) < Math.max(mu, half + 0.3)) return [-v, u * k];
    if (open.left && mu < -half && Math.abs(mv) < Math.max(-mu, half + 0.3)) return [v, -u * k];
    return [u, open.right ? v * k : (v + reach) * k];
  }

  build(skins: Record<Cover, Skin>, tile: number): void {
    joinCorners(this.pieces);
    const known = new Map<number, { at: MATHS.Vector3; normal: MATHS.Vector3 }>();
    const spotAt = (point: Flat, cell: readonly Flat[]) => {
      const key = keyOf(...point);
      const spot = known.get(key) ?? { at: this.inCell(cell, point, this.height(point[0], point[1])), normal: this.normal(point) };
      known.set(key, spot);
      return spot;
    };
    for (const { points, cover, shades, cell } of this.pieces) {
      const middle: Flat = [points.reduce((sum, [u]) => sum + u, 0) / points.length, points.reduce((sum, [, v]) => sum + v, 0) / points.length];
      const tintOf = (point: Flat) => shades.reduce((sum: Tint, shade): Tint => {
        const own = shade(point);
        return [sum[0] * own[0], sum[1] * own[1], sum[2] * own[2]];
      }, [1, 1, 1]);
      for (const [a, b, c] of trianglesOf(points, this.plan.isBent ? 1e-4 : 1e-7)) {
        const three = [a, c, b] as const;
        if (isSliver(three)) continue;
        const [p, q, r] = [spotAt(a, cell), spotAt(c, cell), spotAt(b, cell)];
        skins[cover].triangle([p.at, q.at, r.at], three.map((point) => this.uv(point, middle, tile)), { normals: [p.normal, q.normal, r.normal], tints: three.map(tintOf) });
      }
    }
  }
}

/** The cut faces of the road at its open ends, down to the ground. */
export function addEnds(skin: Skin, plan: Plan, height: Height, limits: readonly [number, number]): void {
  const { open, reach, columns, legs } = plan;
  const ends = open.right ? legs.map(({ at }) => (across: number) => at(across, reach)) : [(a: number): Flat => [a, reach], ...(open.start ? [(a: number): Flat => [-a, -reach]] : [])];
  for (const end of ends) {
    // Left and right change places when one looks at the other end, and a side arm has the same edge on both sides.
    const [[u], [one]] = [end(0), end(1)];
    const [l, r] = [-limits[0], limits[1]];
    const [low, high] = Math.abs(u) > reach / 2 ? (u > 0 ? [-r, r] : [-l, l]) : one > 0 ? [-l, r] : [-r, l];
    const list = [low, ...columns.filter((u) => u > low + 0.01 && u < high - 0.01), high];
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1]!, list[i]!];
      const [p, q] = [end(a), end(b)];
      const [hp, hq] = [height(...p), height(...q)];
      const spots = [plan.place(p[0], p[1], 0), plan.place(q[0], q[1], 0), plan.place(q[0], q[1], hq), plan.place(p[0], p[1], hp)] as const;
      const dark: Tint = [0.8, 0.78, 0.76];
      const tints = [dark, dark, dark];
      skin.triangle([spots[0], spots[1], spots[2]], [[a, 0], [b, 0], [b, hq]], { tints });
      skin.triangle([spots[0], spots[2], spots[3]], [[a, 0], [b, hq], [a, hp]], { tints });
    }
  }
}
