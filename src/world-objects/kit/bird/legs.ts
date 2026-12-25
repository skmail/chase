/** The bare leg of a bird: a shank with plates, three toes in front and one behind, pads under them, and claws. */
import { clamp, mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather, type FeatherKind } from "./feathers.ts";
import type { Bird, BirdLeg } from "./species.ts";

export interface LegLook {
  thick: number;
  tint: Tint;
  claw: Tint;
  detail: number;
  /** The scales are only in the drawing, so shank and toes need few faces. */
  plain?: boolean;
  /** Feathers on shank and toes, 0 for none. */
  feathered: number;
  feathers: { tint: Tint; kind: FeatherKind; tile: number };
}
/** Plates over each other: thin at their upper edge, and a small step at the lower one. */
const plate = (t: number) => (t - Math.floor(t)) ** 1.6;
/** Turned out from the way ahead, length against the middle toe, and how far from the middle its root is. */
const TOES = [[-0.06, 1], [0.62, 0.78], [-0.56, 0.8], [2.85, 0.42]] as const;

export function addBirdLeg(skins: { scales: Skin; claws: Skin; feathers: Skin }, bird: Bird, { hock, ankle, side }: BirdLeg, holds: { shank: Hold; foot: Hold }, look: LegLook, rng: Rng): void {
  const { scale, species: { legs, toes, head } } = bird;
  const isHooked = head.ridge !== undefined;
  const { detail, tint, thick } = look;
  const { scales, claws, feathers } = skins;
  const around = Math.max(Math.round((look.plain ? 9 : isHooked ? 12 : 16) * detail), 6);
  const radius = legs.thick[1] * thick * scale;
  const flat = (bend: number, plates: number) => (t: number, angle: number) => 1 + (detail === 1 && !look.plain ? 0.07 * plate(t * plates + 0.12 * Math.abs(Math.cos(angle))) * smooth(-0.3, 0.5, Math.sin(angle)) : 0) - bend * Math.abs(Math.cos(angle)) * 0.1;
  // The shank goes from inside the thigh to the root of the toes.
  const axis = ankle.clone().sub(hock);
  const rows = detail === 1 ? (look.plain ? (bird.species.wing.flies ? 24 : 16) : isHooked ? 36 : 52) : Math.max(Math.round(14 * detail), 4);
  const fore = vec(1, 0, 0);
  const shank = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    return hock.clone().addScaledVector(axis, mix(-0.12, 1, t)).add(vec(0.006 * Math.sin(t * Math.PI) * scale, 0, 0));
  });
  scales.follow = (p) => {
    const t = smooth(look.plain ? 0.62 : 0.86, 1.04, vec(p.x, p.y, p.z).sub(hock).dot(axis) / axis.lengthSq());
    return t <= 0 ? holds.shank : t >= 1 ? holds.foot : [[holds.shank[0]![0], 1 - t], [holds.foot[0]![0], t]];
  };
  const shades = (t: number): Tint => {
    const by = detail === 1 && !look.plain ? 0.86 + 0.18 * plate(t * 17) : 1;
    return [tint[0] * by, tint[1] * by, tint[2] * by];
  };
  scales.tube(shank, (t) => radius * (1 + 0.45 * smooth(0.28, 0.08, t) - 0.12 * smooth(0.2, 0.5, t) + 0.38 * smooth(0.82, 1, t)), { sides: around, up: fore, shape: flat(1, 17), tint: (_, t) => shades(t) });
  const reach = toes.length * scale * mix(1, thick, 0.4);
  const fat = toes.thick * thick * scale;
  scales.follow = () => holds.foot;
  claws.follow = () => holds.foot;
  for (const [n, [yaw, share]] of TOES.entries()) {
    // Where toes meet, also those of both feet, no two soles lie in one plane. Webbed feet stand apart.
    const over = isHooked ? n * 0.0008 : toes.webbed ? n * 0.00045 : ((n + (side > 0 ? 2 : 0)) % 4) * 0.00045;
    const turn = -yaw * side + rng.range(-0.05, 0.05);
    const way = vec(Math.cos(turn), 0, Math.sin(turn));
    const long = reach * share;
    const count = detail === 1 ? (look.plain ? Math.round(5 + 7 * share) : isHooked ? Math.round(6 + 24 * share) : 34) : Math.max(Math.round(10 * detail), 3);
    // The sole lies on the ground: pads under the joints, and the toe over them.
    const pads = share > 0.6 ? 3 : 1.6;
    const pad = (t: number) => 0.5 + 0.5 * Math.cos(t * pads * Math.PI * 2 - 0.6);
    const thin = (t: number) => fat * (isHooked ? 1 - 0.035 * n : 1) * (1.12 - 0.42 * t) * (0.94 + 0.1 * pad(t));
    const height = (t: number) => mix(ankle.y - fat * 0.1, thin(t) * 0.98, smooth(0, 0.34, t)) + fat * 0.35 * Math.sin(Math.PI * smooth(0.25, 1, t));
    const path = Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count;
      const p = ankle.clone().addScaledVector(way, long * mix(-0.02, 1, t));
      return p.setY(Math.max(height(t), thin(t)) + over);
    });
    // The toe gets narrow in the root of the talon, so the horn closes round it.
    scales.tube(path, isHooked ? (t) => thin(t) * (1 - 0.42 * smooth(0.88, 1, t)) : thin, {
      sides: around, up: vec(0, 1, 0),
      shape: (t, angle) => 1 + (detail === 1 && !look.plain ? 0.07 * plate(t * 11 * share + 0.4) * smooth(-0.1, 0.6, Math.sin(angle)) : 0) - 0.02,
      tint: (_, t) => shades((t * 11 * share + 0.4) / 17),
    });
    const [root, r] = [path[count]!, thin(1)];
    const talon = toes.claw * scale * (share > 0.6 ? 1 : 0.85);
    const bent = Array.from({ length: detail === 1 ? (look.plain ? 6 : 9) : 4 }, (_, i, all = detail === 1 ? (look.plain ? 5 : 8) : 3) => {
      const t = i / all;
      return root.clone().addScaledVector(way, talon * (t - 0.22)).setY(Math.max(root.y + r * (0.25 + 0.6 * Math.sin(t * 2.2)) - r * 1.35 * t * t, r * 0.8 * (1 - t) + 0.0004));
    });
    claws.tube(bent, (t) => Math.max(r * 0.78 * (1 - t) ** 0.7, r * 0.07), { sides: Math.max(Math.round((look.plain ? 7 : 10) * detail), 5), tint: () => look.claw });
  }
  if (toes.webbed) addWebs(scales, { ankle, side, reach, fat, detail, tint });
  if (look.feathered <= 0.03) return;
  addBoots(feathers, { hock, axis, radius, ankle, side, scale, holds, toes: TOES.map(([yaw, share]) => ({ way: vec(Math.cos(-yaw * side), 0, Math.sin(-yaw * side)), long: reach * share })), fat }, look, rng);
}

/** The skin between the three toes in front. Its edge is hollow, and it sags between the toes. */
function addWebs(skin: Skin, { ankle, side, reach, fat, detail, tint }: { ankle: V3; side: number; reach: number; fat: number; detail: number; tint: Tint }): void {
  const [rows, columns] = [Math.max(Math.round(12 * detail), 3), Math.max(Math.round(12 * detail), 4)];
  for (const [n, other] of [TOES[1], TOES[2]].entries()) {
    const [[yaw, share], middle] = [other, TOES[0]];
    const rings = Array.from({ length: rows + 1 }, (_, r) => {
      const t = mix(0.04, 0.97, r / rows);
      const place = (u: number, isTop: boolean) => {
        const turn = -mix(middle[0], yaw, u) * side;
        const long = reach * mix(middle[1], share, u) * t * (1 - 0.2 * Math.sin(Math.PI * u) * t);
        const high = fat * (0.62 - 0.3 * Math.sin(Math.PI * u)) * mix(1.9, 1, smooth(0, 0.4, t)) + n * 0.0003;
        return ankle.clone().add(vec(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(long)).setY(high + (isTop ? fat * 0.16 : -fat * 0.1));
      };
      const over = Array.from({ length: columns + 1 }, (_, c) => place(c / columns, true));
      const under = Array.from({ length: columns + 1 }, (_, c) => place(1 - c / columns, false));
      const ring = [...over, ...under];
      return (yaw > 0 ? 1 : -1) * side < 0 ? ring : ring.reverse();
    });
    skin.loft(rings, { crease: 50, tint: () => [tint[0] * 0.9, tint[1] * 0.86, tint[2] * 0.82] });
  }
}

interface Foot {
  hock: V3;
  axis: V3;
  radius: number;
  ankle: V3;
  side: number;
  scale: number;
  holds: { shank: Hold; foot: Hold };
  toes: readonly { way: V3; long: number }[];
  fat: number;
}
/** Small narrow feathers that lie on the shank and on the middle and outer toe, one over the other, and point outwards. */
function addBoots(skin: Skin, { hock, axis, radius, ankle, side, scale, holds, toes, fat }: Foot, { feathered, detail, feathers: { tint, kind, tile } }: LegLook, rng: Rng): void {
  const bends = detail < 0.5 ? 2 : 4;
  const wide = (0.03 + 0.008 * feathered) * scale * (detail === 1 ? 1 : detail > 0.5 ? 1.7 : 2.8);
  const less = detail === 1 ? 1 : detail >= 0.5 ? 0.5 : 0.13;
  // No two feathers lie on the ground in one plane.
  let laid = 0;
  const lay = (from: V3, way: V3, up: V3, long: number, hang: number, floor: number) => {
    const path = Array.from({ length: bends + 1 }, (_, n) => {
      const s = n / bends;
      const p = from.clone().addScaledVector(way, long * s).addScaledVector(up, long * 0.12 * Math.sin(s * 2.4)).add(vec(0, -hang * long * s * s, 0));
      return p.setY(Math.max(p.y, floor + laid * 0.00045 + long * 0.1 * (1 - s)));
    });
    laid = (laid + 1) % 40;
    const shade = rng.range(0.86, 1.1);
    feather(skin, path, path.map((_, n) => up.clone().add(vec(0, 0.4 + 0.6 * (n / bends), 0)).normalize()), { kind, width: wide * rng.range(0.85, 1.15), arch: 0.12, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile }, rng);
  };
  const rings = Math.max(Math.round(13 * less), 2);
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const count = Math.max(Math.round(13 * less), 3);
    for (let k = 0; k < count; k++) {
      const angle = ((k + (i % 2) * 0.5 + rng.range(-0.2, 0.2)) / count) * Math.PI * 2;
      const out = vec(Math.cos(angle), 0, Math.sin(angle));
      const outer = clamp(out.z * side * 0.8 + 0.25);
      const isLow = t > 0.75;
      skin.follow = () => (isLow ? holds.foot : holds.shank);
      // Before the toes they are short, because the foot rolls over them. What hangs on the shank swings with it, so it ends higher.
      const long = feathered * mix(0.075, 0.06 + 0.075 * outer, t) * (1 - 0.45 * Math.max(out.x, 0) * t) * scale * rng.range(0.85, 1.15);
      const from = hock.clone().addScaledVector(axis, mix(-0.02, 0.95, t)).addScaledVector(out, radius * 0.7);
      lay(from, vec(out.x * mix(0.35, 0.9, t), -mix(0.95, 0.5, t), out.z * mix(0.35, 0.9, t)).normalize(), out, long, 0.15, (isLow ? rng.range(0.008, 0.03) : rng.range(0.9, 1.1) * mix(0.14, 0.07, t / 0.75)) * scale);
    }
  }
  skin.follow = () => holds.foot;
  for (const [n, { way, long }] of (detail < 0.5 ? [toes[2]!] : [toes[2]!, toes[0]!]).entries()) {
    const stations = Math.max(Math.round(13 * less), 2);
    for (let i = stations - 1; i >= 0; i--) {
      for (const turn of detail < 0.5 ? [0.6] : n === 0 ? [0.25, 0.7, 1.15] : [0.2, 0.75, -0.5]) {
        const t = (i + rng.range(0, 0.8)) / stations;
        const out = way.clone().applyAxisAngle(vec(0, 1, 0), -(turn + rng.range(-0.15, 0.15)) * side);
        const from = ankle.clone().addScaledVector(way, long * t * 0.86).setY(mix(ankle.y, fat * 1.4, smooth(0, 0.34, t)));
        lay(from, out, vec(0, 1, 0), feathered * (n === 0 ? 0.095 : 0.07) * (1 - 0.35 * t) * scale * rng.range(0.85, 1.15), 0.4, rng.range(0.006, 0.02) * scale);
      }
    }
  }
}
