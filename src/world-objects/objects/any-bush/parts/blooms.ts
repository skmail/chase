import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { clamp, lerp, type Spot, type V } from "./form.ts";

const across = (way: V): [V, V] => {
  const x = new MATHS.Vector3(way.y, -way.x, 0.3).cross(way).normalize();
  return [x, way.clone().cross(x)];
};

export interface FlowerOptions {
  /** Radius of one flower in metres. */
  radius: number;
  petals: number;
  /** Flowers in one round head. */
  head: number;
  middle: Tint;
  triangles: number;
  stalk: number;
  /** Metres that a stalk reaches back into the bush. */
  root: number;
}

function addFlower(skin: Skin, { at, way, radius, tint }: { at: V; way: V; radius: number; tint: Tint }, o: FlowerOptions, rows: number, rng: Rng): void {
  const [x, y] = across(way);
  const cup = o.head > 1 ? rng.range(0.05, 0.35) : rng.range(0.12, 0.5);
  const turn = rng.range(0, 6.3);
  const wide = Math.min((Math.PI / o.petals) * 1.12, 0.75);
  const point = (angle: number, reach: number, lift: number) => at.clone().addScaledVector(x, Math.cos(angle) * reach * radius).addScaledVector(y, Math.sin(angle) * reach * radius).addScaledVector(way, lift * radius);
  for (let i = 0; i < o.petals; i++) {
    const angle = turn + (i / o.petals) * Math.PI * 2;
    const layer = (i % 2) * 0.06;
    const long = rng.range(0.9, 1.08);
    const shade = rng.range(0.9, 1.08);
    const [soft, deep] = [[tint[0] * shade, tint[1] * shade, tint[2] * shade], [tint[0] * 0.95 * shade, tint[1] * 0.86 * shade, tint[2] * 0.9 * shade]] as [Tint, Tint];
    const outline = rows > 1
      ? [[angle - wide * 0.85, 0.55], [angle - wide * 0.72, 0.9], [angle - wide * 0.2, 1.02], [angle + wide * 0.25, 1], [angle + wide * 0.74, 0.88], [angle + wide * 0.85, 0.52]]
      : [[angle - wide * 0.95, 0.6], [angle - wide * 0.52, 0.98], [angle + wide * 0.48, 1], [angle + wide * 0.92, 0.58]];
    const base = point(angle, 0.04, layer);
    const ring = outline.map(([a, r]) => ({ p: point(a!, r! * long, layer + cup * r! * r! + 0.05 * Math.sin((a! - angle) * 5)), uv: [Math.sin(a! - angle) * r! * radius, Math.cos(a! - angle) * r! * radius] as [number, number] }));
    for (let k = 0; k + 1 < ring.length; k++) {
      const [a, b] = [ring[k]!, ring[k + 1]!];
      const n = b.p.clone().sub(base).cross(a.p.clone().sub(base)).normalize();
      if (n.dot(way) < 0) n.negate();
      n.lerp(way, 0.4).normalize();
      skin.triangle([base, a.p, b.p], [[0, 0], a.uv, b.uv], { normals: [n, n, n], tints: [deep, soft, soft] });
    }
  }
  if (o.head > 6 && rows === 1) return;
  const sides = rows > 1 ? 7 : 5;
  const top = point(0, 0, 0.3);
  for (let i = 0; i < sides; i++) {
    const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    const [p, q] = [point(a, 0.2, 0.12), point(b, 0.2, 0.12)];
    const r = radius * 0.2;
    skin.triangle([top, p, q], [[0, 0], [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * r, Math.sin(b) * r]], { normals: [way, p.clone().sub(at).normalize(), q.clone().sub(at).normalize()], tints: [o.middle, o.middle, o.middle] });
  }
}

/** Open flowers, alone or in round heads, that look out of the bush on short stalks. */
export function addFlowers(spots: readonly Spot[], o: FlowerOptions, rng: Rng, petal: Skin, green: Skin): void {
  const each = o.triangles / Math.max(spots.length * o.head, 1);
  const rows = each > o.petals * 5 + 8 ? 2 : 1;
  spots.forEach(({ at, normal }, i) => {
    const own = rng.fork(`flower ${i}`);
    const way = normal.clone().add(new MATHS.Vector3(own.range(-0.35, 0.35), own.range(0.1, 0.6), own.range(-0.35, 0.35))).normalize();
    const size = o.radius * own.range(0.78, 1.12);
    const headRadius = o.head > 1 ? size * Math.sqrt(o.head) * 0.5 : 0;
    const centre = at.clone().addScaledVector(way, size * 0.35 + headRadius * 0.25);
    const shade = own.range(0.9, 1.06);
    green.tube([at.clone().addScaledVector(normal, o.root > 0 ? -size * 0.8 - o.root : 0), at.clone().addScaledVector(way, size * 0.15), centre], o.stalk, { sides: 3, ends: [false, false] });
    if (o.head < 2) return addFlower(petal, { at: centre, way, radius: size, tint: [shade, shade, shade] }, o, rows, own);
    const [x, y] = across(way);
    // The closed inside of a head, which holds its flowers.
    const heart = headRadius * 0.86;
    petal.lathe(centre.clone().addScaledVector(way, -heart * 0.62), way, [0.02, 0.3, 0.55, 0.8, 0.985].map((t) => [Math.sin(Math.PI * t) ** 0.6 * heart, t * heart * 1.6]), { sides: rows > 1 ? 10 : 6, crease: 180, tint: (_, t) => [shade * lerp(0.5, 0.8, t), shade * lerp(0.46, 0.7, t), shade * lerp(0.46, 0.74, t)] });
    for (let k = 0; k < o.head; k++) {
      // A spiral over a dome a little more than half a ball.
      const rise = 1 - ((k + 0.5) / o.head) * 1.25;
      const angle = k * 2.4 + i;
      const flat = Math.sqrt(Math.max(1 - rise * rise, 0));
      const out = x.clone().multiplyScalar(Math.cos(angle) * flat).addScaledVector(y, Math.sin(angle) * flat).addScaledVector(way, rise).normalize();
      const tone = shade * own.range(0.88, 1.08) * lerp(0.82, 1.06, clamp(rise * 0.6 + 0.4));
      addFlower(petal, { at: centre.clone().addScaledVector(out, headRadius * own.range(0.92, 1.05)), way: out, radius: size, tint: [tone, tone, tone] }, o, rows, own);
    }
  });
}

export interface BerryOptions {
  radius: number;
  /** Berries in one bunch. */
  bunch: number;
  triangles: number;
  stalk: number;
  root: number;
  unripe: Tint;
}

/** A ball with one corner at each pole, so it is round with few triangles. */
function addBall(skin: Skin, { at, axis, size, sides, rows }: { at: V; axis: V; size: number; sides: number; rows: number }, tint: (t: number) => Tint): void {
  const [x, y] = across(axis);
  const corner = (r: number, c: number) => {
    const [down, turn] = [(Math.PI * r) / rows, (c / sides) * Math.PI * 2];
    const n = x.clone().multiplyScalar(Math.cos(turn) * Math.sin(down)).addScaledVector(y, Math.sin(turn) * Math.sin(down)).addScaledVector(axis, -Math.cos(down)).normalize();
    return { p: at.clone().addScaledVector(n, size), n, uv: [turn * size * 0.8, down * size] as const, tint: tint(r / rows) };
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < sides; c++) {
      const [a, b, d, e] = [corner(r, c), corner(r, c + 1), corner(r + 1, c + 1), corner(r + 1, c)];
      const faces = r === 0 ? [[a, d, e]] : r === rows - 1 ? [[a, b, d]] : [[a, b, d], [a, d, e]];
      for (const face of faces) {
        const [p, q, s] = face as [typeof a, typeof a, typeof a];
        skin.triangle([p.p, q.p, s.p], [p.uv, q.uv, s.uv], { normals: [p.n, q.n, s.n], tints: [p.tint, q.tint, s.tint] });
      }
    }
  }
}

/** Bunches of berries, each on its own thin stalk, hanging a little. */
export function addBerries(spots: readonly Spot[], o: BerryOptions, rng: Rng, berry: Skin, green: Skin): void {
  const each = o.triangles / Math.max(spots.length * o.bunch, 1);
  const [sides, rows] = each > 150 ? [14, 8] : each > 80 ? [10, 5] : each > 40 ? [8, 4] : [5, 3];
  spots.forEach(({ at, normal }, i) => {
    const own = rng.fork(`berry ${i}`);
    // On a twig the bunch starts right on the wood.
    const foot = at.clone().addScaledVector(normal, o.root > 0 ? -o.radius * 1.8 : 0);
    if (o.root > 0) green.tube([at.clone().addScaledVector(normal, -o.radius * 1.8 - o.root), foot.clone().addScaledVector(normal, -o.root * 0.4).add(new MATHS.Vector3(0, o.root * 0.12, 0)), foot.clone().addScaledVector(normal, o.stalk)], o.stalk * 1.5, { sides: 3, ends: [false, true] });
    const raw = own.chance(0.12) ? own.range(0.4, 0.9) : 0;
    for (let k = 0; k < o.bunch; k++) {
      const spin = k * 2.4 + own.range(0, 0.6);
      const [x, y] = across(normal);
      const reach = o.bunch > 1 ? o.radius * (1.05 + 0.55 * Math.sqrt(k)) : 0;
      const end = at.clone().addScaledVector(x, Math.cos(spin) * reach).addScaledVector(y, Math.sin(spin) * reach).addScaledVector(normal, o.radius * own.range(0.7, 1.7));
      end.y = Math.max(end.y - o.radius * own.range(0.2, 1), o.radius * 0.9);
      const size = o.radius * own.range(0.82, 1.12);
      const axis = end.clone().sub(foot).normalize().add(new MATHS.Vector3(0, -0.5, 0)).normalize();
      const heel = foot.clone().addScaledVector(x, Math.cos(spin) * o.stalk * 2.5).addScaledVector(y, Math.sin(spin) * o.stalk * 2.5);
      green.tube([heel, end], o.stalk * own.range(0.85, 1.1), { sides: 3, ends: [false, false] });
      const light = own.range(0.86, 1.1);
      addBall(berry, { at: end, axis, size, sides, rows }, (t) => {
        const eye = t > 0.95 ? 0.45 : light;
        return [lerp(1, o.unripe[0], raw) * eye, lerp(1, o.unripe[1], raw) * eye, lerp(1, o.unripe[2], raw) * eye];
      });
    }
  });
}
