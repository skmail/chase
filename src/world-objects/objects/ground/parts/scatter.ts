/** The few real things on the ground: larger stones, fallen leaves and twigs, and the places for clumps of grass. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";
import type { createField } from "./field.ts";
import { NOWHERE } from "./layout.ts";

type Field = ReturnType<typeof createField>;
export interface Spot {
  x: number;
  z: number;
  size: number;
}
export interface Scene {
  field: Field;
  detail: number;
  /** What has its place already. */
  taken: Spot[];
}

/** Free places on the ground. Under an object, the flat middle of a patch stays empty. */
export function findSpots({ field, taken }: Scene, count: number, size: () => number, gap: number, rng: Rng, nearBorder = false): Spot[] {
  const { isPatch, width, depth, level } = field.settings;
  const spots: Spot[] = [];
  const inner = isPatch ? Math.min(level, 0.8) : 0;
  for (let n = 0; n < count; n++) {
    const radius = size();
    let best: Spot | null = null;
    let least = Infinity;
    for (let i = 0; i < 14; i++) {
      const spot = { x: rng.range(-0.5, 0.5) * width, z: rng.range(-0.5, 0.5) * depth, size: radius };
      const margin = isPatch ? (radius * 2) / Math.min(width, depth) : 0;
      const r = field.rim(spot.x, spot.z);
      if (isPatch ? r < inner + margin || r > 0.96 - margin : Math.min(width / 2 - Math.abs(spot.x), depth / 2 - Math.abs(spot.z)) < radius * 1.1) continue;
      if (taken.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < (other.size + radius) * gap)) continue;
      // Things gather in soft groups, and grass grows along the border of the grass.
      const verge = nearBorder ? field.verge(spot.x, spot.z) : null;
      if (verge === NOWHERE) continue;
      const away = verge !== null ? Math.abs(verge - 0.08) : 1 - field.tones(spot.x * 1.7, spot.z * 1.7)[1];
      if (away >= least) continue;
      [best, least] = [spot, away];
    }
    if (!best) continue;
    spots.push(best);
    taken.push(best);
  }
  return spots;
}

/** A stone that lies about a third in the ground. `broken` 0 is worn round, 1 has flat faces and worn edges. */
export function addStone(skin: Skin, { field, detail }: Pick<Scene, "field" | "detail">, { x, z, size }: Spot, broken: number, rng: Rng): void {
  const [sides, rows] = [Math.max(Math.round(22 * detail), 7), Math.max(Math.round(13 * detail), 5)];
  const planes = Array.from({ length: 11 }, () => {
    const [up, turn] = [rng.range(-1, 1), rng.range(0, Math.PI * 2)];
    const flat = Math.sqrt(1 - up * up);
    return { normal: new MATHS.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat), at: rng.range(0.74, 1) };
  });
  const power = 4 + 6 * broken;
  const [wide, high] = [rng.range(0.66, 0.95), rng.range(0.45, 0.68)];
  const turn = new MATHS.Quaternion().setFromEuler(new MATHS.Euler(rng.range(-0.25, 0.25), rng.range(0, 6.28), rng.range(-0.25, 0.25)));
  const base = field.height(x, z) + size * high * 0.36;
  const tone = rng.range(0.86, 1.1);
  const warm = rng.range(-0.05, 0.05);
  const rings = Array.from({ length: rows + 1 }, (_, row) => {
    const up = Math.min(Math.max((row / rows) * Math.PI, 0.07), Math.PI - 0.07);
    return Array.from({ length: sides }, (_, k) => {
      const angle = -(k / sides) * Math.PI * 2;
      const way = new MATHS.Vector3(Math.sin(up) * Math.cos(angle), -Math.cos(up), Math.sin(up) * Math.sin(angle));
      // Many flat faces with worn edges between them.
      const sum = planes.reduce((all, { normal, at }) => all + Math.max(way.dot(normal) / at, 0) ** power, 1.2 ** -power);
      way.multiplyScalar(size * Math.min(sum ** (-1 / power), 1.12));
      return new MATHS.Vector3(way.x, way.y * high, way.z * wide).applyQuaternion(turn).add(new MATHS.Vector3(x, base, z));
    });
  });
  // Earth sticks to the foot of the stone.
  const tint = ({ y }: Readonly<MATHS.Vector3>): Tint => {
    const clean = Math.min(Math.max((y - base + size * 0.3) / (size * 0.4), 0), 1);
    const light = tone * (0.72 + 0.28 * clean);
    return [light * (1 + warm + (1 - clean) * 0.05), light, light * (1 - warm - (1 - clean) * 0.1)];
  };
  skin.loft(rings, { crease: 80, tint, shift: [rng.range(0, 2), rng.range(0, 2)] });
}

/** A dry leaf: a thin curled blade that lies on the ground with its stalk and its tip. */
export function addLeaf(skin: Skin, { field, detail }: Scene, { x, z, size }: Spot, rng: Rng): void {
  const steps = detail > 0.45 ? 8 : 3;
  const [turn, wide, curl, arch] = [rng.range(0, Math.PI * 2), size * rng.range(0.5, 0.66), rng.range(0.15, 0.6), rng.range(0.08, 0.26)];
  const lobes = rng.chance(0.4) ? 0.24 : 0.03;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [light, warm] = [rng.range(0.8, 1.15), rng.range(-0.04, 0.09)];
  const tint: Tint = [light * (1 + warm), light, light * (1 - warm * 1.2)];
  const shift = rng.range(0, 1);
  const longest = Math.max(field.settings.width, field.settings.depth);
  const above = Math.min(0.0035, longest * 0.0017) + longest * 0.0001;
  const point = (along: number, side: number): MATHS.Vector3 => {
    const t = (along + 1) / 2;
    const form = Math.sin(Math.PI * Math.min(t * 0.94 + 0.03, 1)) ** 0.7 * (1 - lobes * (0.5 + 0.5 * Math.cos(t * 26)));
    const off = side * wide * form;
    const [px, pz] = [x + cos * along * size - sin * off, z + sin * along * size + cos * off];
    const lift = above + size * (arch * (1 - along * along) + curl * side * side * form * 0.55);
    return new MATHS.Vector3(px, field.height(px, pz) + lift, pz);
  };
  const sides = detail > 0.45 ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [(i / steps) * 2 - 1, ((i + 1) / steps) * 2 - 1];
    for (let k = 0; k < sides.length - 1; k++) {
      const [s, t] = [sides[k]!, sides[k + 1]!];
      const [p, q, r, o] = [point(a, s), point(a, t), point(b, t), point(b, s)];
      const uv = (along: number, side: number): [number, number] => [shift + side * wide, shift + along * size];
      const normal = q.clone().sub(p).cross(o.clone().sub(p));
      if (normal.lengthSq() < 1e-14) normal.set(0, 1, 0);
      const normals = Array.from({ length: 3 }, () => normal.normalize());
      skin.triangle([p, q, r], [uv(a, s), uv(a, t), uv(b, t)], { normals, tints: [tint, tint, tint] });
      skin.triangle([p, r, o], [uv(a, s), uv(b, t), uv(b, s)], { normals, tints: [tint, tint, tint] });
    }
  }
}

/** A dead twig with one or two side twigs. It is crooked, so it touches the ground at a few places only. */
export function addTwig(skin: Skin, { field, detail }: Scene, { x, z, size }: Spot, rng: Rng): void {
  const sides = detail > 0.45 ? 8 : 4;
  const turn = rng.range(0, Math.PI * 2);
  const thick = size * rng.range(0.028, 0.042);
  const light = rng.range(0.7, 1);
  const tint = (): Tint => [light, light * 0.99, light * 0.97];
  const path = (from: MATHS.Vector3, way: number, long: number, rise: number): MATHS.Vector3[] => {
    let heading = way;
    const at = from.clone();
    return Array.from({ length: detail > 0.45 ? 8 : 4 }, (_, i, all = detail > 0.45 ? 7 : 3) => {
      if (i > 0) {
        heading += rng.range(-0.28, 0.28);
        at.x += (Math.cos(heading) * long) / all;
        at.z += (Math.sin(heading) * long) / all;
      }
      const t = i / all;
      return new MATHS.Vector3(at.x, field.height(at.x, at.z) + thick * 0.45 + rise * Math.sin(Math.PI * Math.min(t * 1.1, 1)) + thick * rng.range(-0.15, 0.3), at.z);
    });
  };
  const start = new MATHS.Vector3(x - Math.cos(turn) * size, 0, z - Math.sin(turn) * size);
  const main = path(start, turn, size * 2, size * 0.05);
  const shift = [rng.range(0, 1), rng.range(0, 1)] as const;
  skin.tube(main, (t) => thick * (1 - 0.65 * t), { sides, tint, shift });
  for (let n = rng.int(1, 2); n > 0; n--) {
    const from = main[Math.floor(main.length * (0.25 + 0.25 * n))]!;
    const side = path(from, turn + (n === 1 ? 1 : -1) * rng.range(0.5, 0.9), size * rng.range(0.4, 0.8), size * 0.07);
    side[0] = from.clone();
    skin.tube(side, (t) => thick * (0.6 - 0.35 * t), { sides, up: new MATHS.Vector3(0.5, 1, 0.3), tint, shift });
  }
}

/** Turns and lays an object on the ground at a spot. */
export function standAt(object: MATHS.Object3D, field: Field, { x, z }: Spot, sunk: number, turn: number): MATHS.Object3D {
  object.rotation.set(0.05 * Math.sin(turn * 5), turn, 0.05 * Math.cos(turn * 3));
  // One sees a wide piece from far away, where blades that lie close to the ground would flicker.
  const longest = Math.max(field.settings.width, field.settings.depth);
  object.position.set(x, field.height(x, z) - sunk + longest * 0.0002 + Math.max(longest - 20, 0) * 0.0008, z);
  return object;
}
