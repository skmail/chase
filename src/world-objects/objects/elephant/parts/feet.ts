/** Round flat feet: a cushion that is wider than the leg over it, a level sole, and broad nails that lie in the skin around its front. */
import { type Animal, clamp, type Leg, mix, type V3, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import { addWildLeg } from "../../../kit/creature.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

/** The sole under the coronet, in parts of the height, as `addWildLeg` cuts it. */
const SOLE = 0.05;

/** How thick this leg is over its foot, against the one that the kit draws. */
const widthOf = ({ sections, coronet }: Leg, { scale: s }: Animal): number => {
  const ankle = sections.reduce((best, own) => (Math.abs(own.at.y - coronet.y - 0.07 * s) < Math.abs(best.at.y - coronet.y - 0.07 * s) ? own : best));
  return (ankle.half + (ankle.front + ankle.back) / 2) / 2 / (0.0595 * s);
};

/** Thick legs stand further apart, so there is always air between them and never a slit. */
export function standApart(legs: readonly Leg[], scale: number): readonly Leg[] {
  return legs.map((leg) => {
    const below = leg.sections.filter(({ at }) => at.y < leg.joints[0].y - 0.06 * scale);
    const near = Math.max(0, ...below.map(({ at, half }) => half + 0.03 * scale - Math.abs(at.z)));
    const move = vec(0, 0, Math.sign(leg.joints[0].z) * near);
    const [root, joint, fetlock] = leg.joints.map((at) => at.clone().add(move)) as [V3, V3, V3];
    return { ...leg, joints: [root, joint, fetlock], coronet: leg.coronet.clone().add(move), sections: leg.sections.map((own) => ({ ...own, at: own.at.clone().add(move) })) };
  });
}

export function addColumn(clay: Clay, leg: Leg, animal: Animal, { detail, least, foot }: { detail: number; least: number; foot: number }): Clay {
  const { scale: s, build } = animal;
  // Large faces would lose a thin leg.
  const w = Math.max(widthOf(leg, animal), least / (0.05 * s));
  // The kit gives every foot the same width. It goes with the leg over it instead.
  addWildLeg(clay, leg, { ...animal, build: { ...build, legThickness: w * 0.97 } }, detail, least, "pillar");
  const [ahead, wide] = leg.isFront ? [0.083, 0.08] : [0.086, 0.071];
  const size = w * foot * s;
  clay.ball(leg.coronet.clone().add(vec(0.006 * s, -0.036 * s, 0)), [ahead * size, 0.06 * s, wide * size], { melt: 0.03 * s });
  return clay.ball(leg.coronet.clone().add(vec(0, -(0.3 + SOLE) * s, 0)), [s, 0.3 * s, s], { cut: true, melt: 0.034 * s });
}

/** A leg under the breast as balls, for what must not touch it. */
export const ballsOf = (leg: Leg, animal: Animal, foot: number): { at: V3; radius: number }[] => {
  const { scale: s } = animal;
  const width = widthOf(leg, animal);
  return [
    ...leg.sections.filter(({ at }) => at.y < leg.joints[0].y - 0.04 * s).map(({ at, half, front }) => ({ at, radius: Math.max(half, front) + 0.034 * s })),
    { at: leg.coronet.clone().add(vec(0.006 * s, -0.036 * s, 0)), radius: (0.083 * width * foot + 0.03) * s },
  ];
};

export interface Nails {
  count: number;
  size: number;
  tint: Tint;
  hold: Hold;
  detail: number;
  /** The size of the foot. */
  foot: number;
}
/** `clay` has this foot alone, so a line from its side never begins in the next one. Each nail is a low dome that follows the skin of this foot: every point of it is looked for on the clay. */
export function addNails(horn: Skin, clay: Clay, leg: Leg, animal: Animal, { count, size, tint, hold, detail, foot }: Nails): void {
  const { coronet, isFront } = leg;
  const s = animal.scale;
  const own = isFront ? count : Math.max(count - 1, 2);
  const radius = 0.083 * widthOf(leg, animal) * foot * s;
  const [columns, rows] = [Math.max(Math.round(8 * detail), 3), Math.max(Math.round(6 * detail), 3)];
  horn.follow = () => hold;
  for (let n = 0; n < own; n++) {
    const middle = mix(-1.12, 1.12, own === 1 ? 0.5 : n / (own - 1)) * (isFront ? 1 : 0.92);
    // The middle ones are the largest. They stay apart, whatever their size.
    const share = 1 - 0.2 * Math.abs(middle);
    const half = Math.min(0.0215 * size * share * s, (radius * 2.24 * 0.43) / Math.max(own - 1, 1));
    const tall = Math.min(half * 0.95, 0.024 * s);
    const height = -SOLE * s + tall * 0.95 + 0.005 * s;
    const on = (u: number, v: number, lift: number): V3 => {
      const angle = middle + (u * half) / radius;
      const way = vec(-Math.cos(angle), 0, -Math.sin(angle));
      const from = coronet.clone().add(vec(0.008 * s, height + v * tall, 0)).addScaledVector(way, -radius * 2.4);
      return clay.hit(from, way, radius * 2.4).addScaledVector(way, -lift);
    };
    const grid = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns + 1 }, (_c, j) => {
      const [a, b] = [(j / columns) * 2 - 1, (i / rows) * 2 - 1];
      // A square with round corners, broader at the ground.
      const [u, v] = [a * Math.sqrt(1 - (b * b) / 2.6) * mix(1.06, 0.84, i / rows), b * Math.sqrt(1 - (a * a) / 2.4)];
      const edge = Math.max(Math.abs(a), Math.abs(b));
      const lift = (edge > 0.99 ? -0.0024 : 0.0034 * clamp((1 - edge) * 3.2) + 0.0008) * s;
      const light = mix(1.04, 0.86, i / rows) * (edge > 0.99 ? 0.6 : 1);
      return { at: on(u, v, lift), uv: [u * half, v * tall] as const, tint: [tint[0] * light, tint[1] * light, tint[2] * light] as Tint };
    }));
    const place = (i: number, j: number) => grid[clamp(i, 0, rows)]![clamp(j, 0, columns)]!.at;
    const normal = (i: number, j: number) => place(i, j - 1).clone().sub(place(i, j + 1)).cross(place(i + 1, j).clone().sub(place(i - 1, j))).normalize();
    for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) for (const three of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]] as const) {
      const points = three.map(([a, b]) => grid[a]![b]!);
      horn.triangle([points[0]!.at, points[1]!.at, points[2]!.at], points.map(({ uv }) => uv), { normals: three.map(([a, b]) => normal(a, b)), tints: points.map((point) => point.tint) });
    }
  }
}
