import { clamp, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { Bird, BirdSpecies } from "../../../kit/bird.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

type XY = readonly [number, number];
/** The legs of a wader in parts of the height unit, with the foot on the ground. */
export interface LegPlan {
  /** What the kit needs, so that its thigh ends where the feathers of the shin end. */
  table: BirdSpecies["legs"];
  /** `legLength` of the kit, and how far the trunk goes up over the table with it. */
  length: number;
  lift: number;
  knee: XY;
  hock: XY;
  ankle: XY;
  shin: number;
  shank: number;
  /** The part of the shin that has feathers. */
  feathers: number;
  aside: number;
}
interface LegForm {
  legLength: number;
  legThickness: number;
  legBend: number;
  legsApart: number;
  thighs: number;
  fluff: number;
}
const MIDDLE: XY = [0, 0.72];
/** Shin, shank and the height of the ankle for a grey heron. */
const [SHIN, SHANK, ANKLE] = [0.46, 0.345, 0.0195];

/** The joint of a leg that bends backwards. */
export function jointOf(knee: V3, ankle: V3, shin: number, shank: number): V3 {
  const way = ankle.clone().sub(knee);
  const far = clamp(way.length(), Math.abs(shin - shank) * 1.02 + 1e-5, (shin + shank) * 0.9995);
  const angle = Math.acos(clamp((shin * shin + far * far - shank * shank) / (2 * shin * far), -1, 1));
  return knee.clone().addScaledVector(way.normalize().applyAxisAngle(vec(0, 0, 1), -angle), shin);
}

/** The kit lifts the trunk by a longer leg and works its joint out by itself. This looks for the numbers that bring its joint to `end`. */
function tableFor(knee: XY, low: XY, end: XY, lift: number): { hock: XY; ankle: XY; length: number } {
  const down: XY = [end[0] - knee[0], end[1] - knee[1]];
  let best = { hock: end, ankle: [end[0] + 0.12, end[1] - 0.3] as XY, length: 1, off: Infinity };
  for (let n = -44; n <= 260; n += 2) {
    const more = n / 100;
    if (Math.abs(more) < 0.015 ? Math.abs(lift) > 0.004 : more * lift <= 0) continue;
    const hock: XY = [low[0] + down[0] / (1 + more * 0.35), low[1] + down[1] / (1 + more * 0.35)];
    const drop = Math.abs(more) < 0.015 ? 0.3 : lift / (1.25 * more);
    const [m, high] = [(1 + more) ** 2, end[1] - (hock[1] - drop)];
    // The ankle lies where both circles meet: (end - x)² + high² = m ((hock - x)² + drop²).
    const [a, b, c] = [1 - m, -2 * end[0] + 2 * m * hock[0], end[0] ** 2 + high ** 2 - m * (hock[0] ** 2 + drop ** 2)];
    const root = b * b - 4 * a * c;
    const found = Math.abs(a) < 1e-6 ? [end[0] + 0.12] : root < 0 ? [] : [(-b + Math.sqrt(root)) / (2 * a), (-b - Math.sqrt(root)) / (2 * a)];
    for (const x of found) {
      const ankle: XY = [x, hock[1] - drop];
      const [hang, shank] = [Math.hypot(...down), Math.hypot(hock[0] - x, drop) * (1 + more)];
      const at = jointOf(vec(...knee), vec(...ankle), hang, shank);
      const off = Math.hypot(at.x - end[0], at.y - end[1]) + 0.002 * Math.abs(more);
      if (off < best.off) best = { hock, ankle, length: 1 + more, off };
    }
  }
  return best;
}

export function planLegs({ legLength, legThickness, legBend, legsApart, thighs, fluff }: LegForm): LegPlan {
  const [shin, shank] = [SHIN * mix(1, legLength, 0.85), SHANK * legLength];
  const low: XY = [0.1, MIDDLE[1] - 0.115];
  const ankle: XY = [0.035, ANKLE * legThickness];
  const far = (shin + shank) * mix(0.992, 0.88, legBend);
  const high = ankle[1] + Math.sqrt(Math.max(far * far - (low[0] - ankle[0]) ** 2, 0.01));
  const lift = high - low[1];
  const knee: XY = [low[0], high];
  const joint = jointOf(vec(...knee), vec(...ankle), shin, shank);
  // Feathers go down to the hock on a night heron, and only over a third of the shin on a flamingo.
  const feathers = Math.max(thighs, 0.17 / shin);
  const end: XY = [mix(knee[0], joint.x, feathers), mix(knee[1], joint.y, feathers)];
  const { hock, ankle: under, length } = tableFor(knee, low, end, lift);
  const aside = (0.08 + 0.02 * fluff) * legsApart;
  return {
    table: { from: 3, to: 5, aside, hip: [low[0] - 0.12, low[1] + 0.09], knee: low, hock, ankle: under, thick: [0.062, 0.0118] },
    length, lift, knee, hock: [joint.x, joint.y], ankle, shin, shank, feathers, aside,
  };
}

export interface LegLook {
  thick: number;
  tint: Tint;
  /** The joint has a colour of its own on a flamingo. */
  joint: Tint;
  claw: Tint;
  webs: number;
  /** Their colour on their own surface. */
  web: Tint;
  hind: number;
  detail: number;
}
/** The bones that a leg hangs on. */
export interface LegHolds {
  shin: number;
  /** Turns half as far as the shank, and the next one half as far as the foot: a joint that folds up stays round. */
  hock: number;
  shank: number;
  ankle: number;
  foot: number;
  inner: number;
  outer: number;
}
/** Turned in from the way ahead, and length against the middle toe: the middle one, the inner, the outer and the one behind. */
export const TOE_TURN = { inner: 0.5, outer: -0.46 } as const;
const TOES = [[-0.04, 1], [0.5, 0.72], [-0.46, 0.84], [2.95, 0.5]] as const;
/** Plates over each other: a small step at each lower edge. */
const plate = (t: number) => (t - Math.floor(t)) ** 1.8;
const lit = ([r, g, b]: Tint, by: number): Tint => [r * by, g * by, b * by];

/** The bones for a place on the leg: shin, shank or foot, by how far down it is. */
function legHold([top, hock, ankle]: readonly [V3, V3, V3], radius: number, holds: LegHolds): (p: { x: number; y: number; z: number }) => Hold {
  const upper = top.distanceTo(hock);
  const all = upper + hock.distanceTo(ankle);
  return (p) => {
    const at = vec(p.x, p.y, p.z);
    const [a, b] = [at.distanceTo(top), at.distanceTo(ankle)];
    const far = clamp((all + a - b) / (2 * all)) * all;
    const [bend, straight] = [smooth(-radius * 3.6, 0, far - upper), smooth(0, radius * 3.6, far - upper)];
    return ([[holds.shin, 1 - bend], [holds.hock, bend * (1 - straight)], [holds.shank, straight]] as const).filter(([, share]) => share > 0.004);
  };
}

/** From inside the feathers down over the hock to the toes: one skin, bent at the joint. Above the hem of the feathers it is thin, so both skins never lie in each other. */
function addShank(skin: Skin, points: readonly [V3, V3, V3], [radius, hem]: readonly [number, number], holds: LegHolds, look: LegLook): void {
  const [top, hock, ankle] = points;
  const { detail, tint, joint, thick } = look;
  const [upper, lower] = [top.distanceTo(hock), hock.distanceTo(ankle)];
  const knob = radius * 3.4;
  const rows = detail < 0.5 ? 6 : Math.round(46 * detail);
  // Far from the joint a few rows are enough, and at the joint they stand close.
  const stops = Array.from({ length: rows + 1 }, (_, i) => {
    const t = (i / rows) * 2 - 1;
    const bent = Math.sign(t) * (0.28 * Math.abs(t) + 0.72 * Math.abs(t) ** 2.4);
    return bent < 0 ? upper + bent * upper : upper + bent * lower;
  });
  // The path bends in a curve as wide as the joint, or the rows on its inner side would fold.
  const curve = Math.min(radius * 2.4, upper * 0.8, lower * 0.8);
  const path = stops.map((far) => {
    const near = far - upper;
    const round = Math.max(curve - Math.abs(near), 0) ** 2 / (4 * curve);
    const p = far < upper ? top.clone().lerp(hock, far / upper) : hock.clone().lerp(ankle, near / lower);
    p.addScaledVector(top.clone().sub(hock).normalize(), near > 0 ? round : 0).addScaledVector(ankle.clone().sub(hock).normalize(), near > 0 ? 0 : round);
    p.addScaledVector((near > 0 ? ankle : top).clone().sub(hock).normalize(), round);
    // The joint is round behind and flat in front.
    return p.add(vec(-radius * 0.22 * Math.exp(-((near / knob) ** 2)), 0, 0));
  });
  skin.follow = legHold(points, radius, holds);
  const farOf = (t: number) => stops[Math.min(Math.round(t * rows), rows)]!;
  const isClose = detail === 1;
  skin.tube(path, (t) => {
    const near = farOf(t) - upper;
    return radius * mix(0.5 / Math.max(thick, 1), 1, smooth(-0.5, 1, (farOf(t) - hem) / radius)) * (1.02 + 0.62 * Math.exp(-((near / knob) ** 2)) + 0.26 * Math.exp(-(((near - lower) / (radius * 3)) ** 2)) - 0.08 * smooth(knob, knob * 3, near));
  }, {
    sides: Math.max(Math.round(14 * detail), 5), up: vec(1, 0, 0),
    // Broad plates in front, a flat side, and a sinew behind.
    shape: (t, angle) => 1 - 0.13 * Math.abs(Math.cos(angle)) + (isClose ? 0.055 * plate((farOf(t) / radius) * 0.62) * smooth(-0.2, 0.6, Math.sin(angle)) : 0),
    tint: (_, t) => {
      const near = (farOf(t) - upper) / knob;
      const at = Math.exp(-(near * near) * 0.7);
      const by = isClose ? 0.88 + 0.15 * plate((farOf(t) / radius) * 0.62) : 1;
      return [mix(tint[0], joint[0], at) * by, mix(tint[1], joint[1], at) * by, mix(tint[2], joint[2], at) * by];
    },
  });
}

/** The end of the shank, a round knuckle where all toes begin. Shank and toes turn in it, so no skin bends there. */
function addKnuckle(skin: Skin, ankle: V3, size: number, hold: Hold, detail: number): void {
  const [rows, sides] = [Math.round(9 * detail), Math.round(14 * detail)];
  const rings = Array.from({ length: rows }, (_, i) => {
    const up = Math.PI * mix(0.06, 0.94, i / (rows - 1));
    return Array.from({ length: sides }, (__, n) => {
      const a = (-n / sides) * Math.PI * 2;
      const p = vec(Math.sin(up) * Math.cos(a), -Math.cos(up), Math.sin(up) * Math.sin(a)).multiplyScalar(size).add(ankle);
      return p.setY(Math.max(p.y, 0.0006 + 0.12 * (p.y + size - ankle.y)));
    });
  });
  skin.follow = () => hold;
  skin.loft(rings, { crease: 60 });
}

/** One leg of a wader on the ground. `top` is a place inside the feathers of the shin. */
export function addWaderLeg({ scales, claws, webs }: { scales: Skin; claws: Skin; webs: Skin }, bird: Bird, { points, side, holds, radius, hem }: { points: readonly [V3, V3, V3]; side: number; holds: LegHolds; radius: number; hem: number }, look: LegLook, rng: Rng): void {
  const { scale, species: { toes } } = bird;
  const { thick } = look;
  const detail = look.detail < 0.5 ? 0.2 : look.detail;
  const [, , ankle] = points;
  addShank(scales, points, [radius, hem], holds, { ...look, detail });
  const fat = toes.thick * mix(1, thick, 0.85) * scale;
  const holdOf = (yaw: number): Hold => {
    const share = smooth(0.03, 0.42, Math.abs(yaw)) * smooth(2, 1.2, Math.abs(yaw));
    return ([[holds.foot, 1 - share], [yaw > 0 ? holds.inner : holds.outer, share]] as const).filter(([, w]) => w > 0.004);
  };
  if (detail > 0.5) addKnuckle(scales, ankle, radius * 1.33, [[holds.ankle, 1]], detail);
  const around = Math.max(Math.round(10 * detail), 4);
  const ways: { way: V3; long: number; yaw: number }[] = [];
  for (const [n, [yaw, share]] of TOES.entries()) {
    const isHind = n === 3;
    const turn = -(yaw + rng.range(-0.04, 0.04)) * side;
    const way = vec(Math.cos(turn), 0, Math.sin(turn));
    const long = toes.length * scale * share * (isHind ? look.hind : 1);
    ways.push({ way, long, yaw });
    const count = detail < 0.5 ? 1 : Math.round((7 + 15 * share) * detail);
    const [pads, thin] = [isHind ? 2.2 : 3.4, isHind ? 0.86 : 1 - 0.02 * n];
    const r = (t: number) => fat * thin * (1.1 - (detail < 0.5 ? 0.75 : 0.4) * t) * (0.93 + 0.12 * (0.5 + 0.5 * Math.cos(t * pads * Math.PI * 2 - 0.5)));
    // The sole lies on the ground, and no two of them in one plane.
    const over = ((n + (side > 0 ? 2 : 0)) % 4) * Math.max(0.0005 * scale, 0.00042);
    const path = Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count;
      return ankle.clone().addScaledVector(way, long * mix(-0.03, 1, t)).setY(mix(Math.max(ankle.y, r(0)), r(t), smooth(0, 0.16, t)) + over);
    });
    scales.follow = () => holdOf(isHind ? 0 : yaw);
    claws.follow = scales.follow;
    scales.tube(path, r, { sides: around, up: vec(0, 1, 0), shape: (t, angle) => 0.98 + (detail === 1 ? 0.07 * plate(t * 13 * share) * smooth(0, 0.7, Math.sin(angle)) : 0), tint: (_, t) => lit(look.tint, detail === 1 ? 0.86 + 0.16 * plate(t * 13 * share) : 1) });
    // With few triangles the toe itself is the claw.
    if (detail < 0.5) continue;
    const [root, r1] = [path[count]!, r(1)];
    const talon = toes.claw * scale * (isHind ? 1.05 : share);
    const cuts = detail === 1 ? 6 : 3;
    const bent = Array.from({ length: cuts + 1 }, (_, i) => {
      const t = i / cuts;
      return root.clone().addScaledVector(way, talon * (t - 0.2)).setY(Math.max(root.y + r1 * (0.2 + 0.5 * Math.sin(t * 2.2)) - r1 * 1.2 * t * t, r1 * 0.75 * (1 - t) + 0.0004));
    });
    claws.tube(bent, (t) => Math.max(r1 * 0.74 * (1 - t) ** 0.7, r1 * 0.07), { sides: Math.round(8 * detail), tint: () => look.claw });
  }
  if (look.webs > 0.04) for (const other of [1, 2] as const) addWeb(webs, { ankle, side, fat, holdOf }, [ways[0]!, ways[other]!], { ...look, detail }, other);
}

/** The skin between two toes. Its edge is hollow, and deep between the toes when there is little of it. */
function addWeb(skin: Skin, { ankle, side, fat, holdOf }: { ankle: V3; side: number; fat: number; holdOf: (yaw: number) => Hold }, [middle, outer]: readonly [{ long: number; yaw: number }, { long: number; yaw: number }], { webs, detail, web }: LegLook, n: number): void {
  const [rows, columns] = [Math.max(Math.round(10 * detail) - 1, 1), Math.max(Math.round(12 * detail), 2)];
  const yaws = new Map<V3, number>();
  // It begins where the two toes part. Before that it would lie inside them.
  const first = clamp((1.5 * fat) / (outer.long * Math.abs(outer.yaw - middle.yaw)), 0.05, 0.5);
  const rings = Array.from({ length: rows + 1 }, (_, r) => {
    const t = mix(first, Math.max(mix(0.2, 0.96, webs), first + 0.1), r / rows);
    const place = (u: number, isTop: boolean) => {
      const yaw = mix(middle.yaw + Math.sign(outer.yaw - middle.yaw) * 0.012, outer.yaw, u);
      const long = mix(middle.long, outer.long, u) * t * (1 - mix(0.5, 0.17, webs) * Math.sin(Math.PI * u) * smooth(0, 0.6, t));
      const high = fat * (0.72 - 0.24 * Math.sin(Math.PI * u)) + n * Math.max(0.0004, fat * 0.12);
      const p = ankle.clone().add(vec(Math.cos(-yaw * side), 0, Math.sin(-yaw * side)).multiplyScalar(long)).setY(high + (isTop ? fat * 0.14 : -fat * 0.1));
      yaws.set(p, yaw);
      return p;
    };
    const over = Array.from({ length: columns + 1 }, (_, c) => place(c / columns, true));
    const under = Array.from({ length: columns + 1 }, (_, c) => place(1 - c / columns, false));
    const ring = [...over, ...under];
    return (outer.yaw > 0 ? 1 : -1) * side < 0 ? ring : ring.reverse();
  });
  skin.follow = (p) => holdOf(yaws.get(p as V3) ?? 0);
  skin.loft(rings, { crease: 50, tint: () => lit(web, 0.86) });
}
