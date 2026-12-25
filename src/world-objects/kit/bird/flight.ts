/** The wing of a bird that flies: feathers on the upper arm, the lower arm and the hand, over and under it, with ends that bend. */
import * as MATHS from "../../maths/index.ts";
import { clamp, mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Bone, Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather } from "./feathers.ts";
import { Flank } from "./flank.ts";
import type { Bird } from "./species.ts";
import { ARM, fan, STATIONS, type WingLook, type WingPose } from "./wing.ts";

/** Places of the bones that a hen does not have: on the upper arm (below 0, -1 is the shoulder), and in the middle of the long feathers. */
const UPPER = [-0.85, -0.4] as const;
const BENDS = [0.1, 0.55, 1] as const;
const MORE = UPPER.length + BENDS.length;
const names = (side: string) => [...UPPER.map((_, i) => `${side}Arm${i + 1}`), ...BENDS.map((_, i) => `${side}Tip${i + 1}`)];

/** The length of the flight feather at a place, in parts of the height. The longest stand in the middle of the hand. A wing with fingers has short ones at its end, and a pointed one long ones. */
function flightAt({ species: { wing: { flight, flies } } }: Bird, a: number): number {
  if (a < 0) return flight[0] * mix(0.8, 0.86, -a);
  if (a < ARM) return flight[0] * mix(0.8, 1.08, a / ARM);
  const t = (a - ARM) / (1 - ARM);
  const longest = mix(0.85, 0.58, flies!.fingers);
  return mix(flight[0] * 1.08, flight[1], smooth(-0.08, longest, t)) * (1 - mix(0.1, 0.32, flies!.fingers) * smooth(longest, 1.05, t));
}
const middleOf = (bird: Bird, a: number) => vec(flightAt(bird, a) * bird.scale * 0.42, 0, 0);

export function flightBones(bird: Bird, pose: WingPose, side: string): Bone[] {
  const at = [...UPPER.map((a) => pose.frame(a).at), ...BENDS.map((a) => {
    const frame = pose.frame(a);
    return middleOf(bird, a).applyQuaternion(frame.turn).add(frame.at);
  })];
  return names(side).map((name, i) => ({ name, parent: 0, at: at[i]!.toArray() }));
}

/** Where these bones are for a wing. `bent` is how far the ends of the long feathers go up, in radians. */
export function flightPose(bird: Bird, side: string, rest: WingPose, now: WingPose, bent: number): Record<string, { at: V3; turn: MATHS.Quaternion }> {
  const list = names(side);
  const all: Record<string, { at: V3; turn: MATHS.Quaternion }> = {};
  for (const [i, a] of [...UPPER, ...BENDS].entries()) {
    const [from, to] = [rest.frame(a), now.frame(a)];
    const isTip = i >= UPPER.length;
    const bend = new MATHS.Quaternion().setFromAxisAngle(vec(0, 0, 1), isTip ? bent * (0.55 + 0.6 * a) : 0);
    all[list[i]!] = { at: isTip ? middleOf(bird, a).applyQuaternion(to.turn).add(to.at) : to.at, turn: to.turn.clone().multiply(bend).multiply(from.turn.clone().invert()) };
  }
  return all;
}

const between = (places: readonly number[], first: number, a: number): Hold => {
  const next = places.findIndex((other) => other > a);
  if (next < 0) return [[first + places.length - 1, 1]];
  if (next === 0) return [[first, 1]];
  const t = (a - places[next - 1]!) / (places[next]! - places[next - 1]!);
  return [[first + next - 1, 1 - t], [first + next, t]];
};

const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** How much wing lies before the arm: the skin between shoulder and wrist. */
const ahead = (a: number) => (a < 0 ? mix(0.16, 0.07, -a) : 0.045 + 0.115 * clamp(1 - a / ARM));
/** A wing is thick at the body and thin at the hand. */
const thickAt = (a: number) => mix(1, 0.4, Math.max(a, 0));

interface Quill {
  a: number;
  /** From the front edge (below 0) backwards, and how far over the arm, both in parts of the height. */
  from: number;
  over: number;
  long: number;
  width: number;
  curl: number;
  tint: Tint;
  isLong?: boolean;
  isUnder?: boolean;
  /** Lies exactly at its height, so rows never change their order. */
  isEven?: boolean;
  /** Cuts across a covert. One that lies flat needs only two. */
  bends?: number;
  taper?: (t: number) => number;
}

export function addFlightWing(skins: { feathers: Skin; plumage: Skin }, bird: Bird, pose: WingPose, first: number, look: WingLook, rng: Rng): void {
  const { scale, species: { wing } } = bird;
  const { detail, tile, size, open, band } = look;
  const { primaries, secondaries, fingers } = wing.flies!;
  const { feathers, plumage } = skins;
  const side = Math.sign(pose.shoulder.z) || 1;
  const flank = new Flank(bird);
  // The bones of both wings of every bird, the jaw, and then these.
  const own = 14 + 2 * STATIONS + 1 + (side > 0 ? 0 : MORE);
  const stations = Array.from({ length: STATIONS }, (_, i) => i / (STATIONS - 1));
  const holdAt = (a: number): Hold => {
    if (a >= 0) return between(stations, first, a);
    if (a < UPPER[1]) return between(UPPER, own, a);
    const t = 1 - a / UPPER[1];
    return [[own + 1, 1 - t], [first, t]];
  };
  /** A point of the wing in the frame at `a`, for the pose it is built in. Folded, it lies on the side of the body, and what is under the wing lies between the two. */
  const lay = (a: number, local: V3, normal: V3, { x, high }: { x: V3; high: number }) => {
    if (open === 1) return;
    const rest = pose.rest(a);
    const back = rest.turn.clone().invert();
    const { at: on, normal: up } = flank.on(x.clone().multiplyScalar(scale).applyQuaternion(rest.turn).add(rest.at), side);
    local.lerp(on.addScaledVector(up, high * scale).sub(rest.at).applyQuaternion(back), 1 - open);
    normal.lerp(up.applyQuaternion(back), 1 - open);
  };
  const put = ({ a, from, over, long, width, curl, tint, isLong = false, isUnder = false, isEven = false, bends = 2, taper }: Quill) => {
    const { at, turn } = pose.frame(a);
    const cuts = Math.max(Math.round((isLong ? 5 : bends) * detail), isLong || detail < 1 ? 5 : bends);
    const loose = isEven ? 0 : rng.range(0, 0.003);
    const [path, out]: [V3[], V3[]] = [[], []];
    for (let i = 0; i <= cuts; i++) {
      const t = i / cuts;
      const x = from + long * t;
      const local = vec(x, (isUnder ? -1 : 1) * (over + loose) - curl * long * t * t, 0).multiplyScalar(scale);
      const normal = vec(curl * 2 * t, 1);
      lay(a, local, normal, { x: vec(x, 0, 0), high: isUnder ? 0.004 - over * 0.2 : 0.012 + over + loose + 0.008 * t - 0.03 * (1 - smooth(0, 0.1, from + ahead(a))) });
      path.push(local.applyQuaternion(turn).add(at));
      out.push(normal.normalize().applyQuaternion(turn).multiplyScalar(isUnder ? -1 : 1));
    }
    const hold = holdAt(a);
    const tips = between(BENDS, own + UPPER.length, a);
    const root = path[0]!;
    feathers.follow = isLong && a >= 0 ? (p) => {
      const w = smooth(0.2, 0.75, Math.hypot(p.x - root.x, p.y - root.y, p.z - root.z) / (long * scale));
      return [...hold.map(([bone, share]) => [bone, share * (1 - w)] as const), ...tips.map(([bone, share]) => [bone, share * w] as const)].filter(([, share]) => share > 0.003);
    } : () => hold;
    const shade = rng.range(0.92, 1.07);
    feather(feathers, path, out, { kind: isLong ? "flight" : "contour", width: width * scale, arch: isLong ? 0.055 : 0.09, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, ...(isUnder && look.under && { sky: 0.8 }), ...(taper && { taper }) }, rng);
  };
  const few = detail === 1 ? 1 : detail > 0.5 ? 0.6 : 0.1;
  const long = (a: number, i: number, isHand: boolean) => {
    const outer = isHand && detail > 0.5 ? smooth(0.22, 0.6, (a - ARM) / (1 - ARM)) * fingers : 0;
    // The end of a pointed wing is made of narrow ends.
    const narrow = isHand && detail > 0.5 ? smooth(0.2, 0.7, (a - ARM) / (1 - ARM)) * (1 - fingers) : 0;
    // The ends that one sees over the tail are narrow, or they close to one blunt plate.
    const inner = isHand || detail < 1 ? 0 : 1 - open;
    put({ a, from: 0.01, over: 0.004 + 0.016 * (1 - Math.max(a, 0)) + (i % 2) * 0.0015, long: flightAt(bird, a) * (1 - 0.3 * (1 - open) * smooth(-0.02, -0.7, a)), width: wing.width * (isHand ? 1 - 0.22 * outer : 1.18 - 0.25 * (1 - open)) * (detail < 1 ? 1.25 : 1), curl: 0.05 + 0.05 * (1 - Math.max(a, 0)) + 0.16 * smooth(-0.3, -0.95, a), tint: blend(look.large, look.flight, band ? smooth(ARM - 0.06, ARM + 0.08, a) : smooth(-0.4, 0.3, a)), isLong: true, taper: (t) => (1 - 0.56 * outer * smooth(0.4, 0.56, t)) * (1 - 0.6 * narrow * smooth(0.45, 1, t)) * (1 - Math.max(0.4 * outer, 0.3 * (1 - Math.max(a, 0))) * smooth(0.75, 1, t)) * (1 - 0.5 * inner * smooth(0.6, 1, t)) });
  };
  // From the outside to the inside: each lies over the one before.
  const spread = (count: number, from: number, to: number, use: (a: number, i: number) => void) => {
    const n = Math.max(Math.round(count * few), 3);
    for (let i = n - 1; i >= 0; i--) use(mix(from, to, i / (n - 1)), i);
  };
  spread(primaries, ARM + 0.03, 1, (a, i) => long(a, i, true));
  spread(secondaries, 0, ARM, (a, i) => long(a, i, false));
  spread(7, -0.92, -0.08, (a, i) => long(a, i, false));
  // Two bands across the wing: dark coverts, and pale ones over them that leave only their ends free.
  if (band && detail > 0.5) for (const [r, [share, tint]] of ([[0.95, band], [0.82, look.large], [0.68, band], [0.56, look.large]] as const).entries()) {
    spread(18, -0.25, ARM * 1.04, (a, i) => {
      const end = flightAt(bird, a) * (1 - 0.3 * (1 - open) * smooth(-0.02, -0.7, a)) * share * (1 - 0.1 * smooth(0.2, ARM, a));
      put({ a, from: end - 0.19, over: 0.0225 + r * 0.003 + (i % 2) * 0.0012, long: 0.19, width: 0.12, curl: 0.05, tint, isEven: true });
    });
  }
  const rows = detail === 1 ? [0, 0.2, 0.38, 0.54, 0.69, 0.84] : detail > 0.5 ? [0, 0.35, 0.75] : [0, 0.6];
  for (const isUnder of [false, true]) for (const [r, t] of (isUnder && detail === 1 ? [0, 0.24, 0.48, 0.72] : rows).entries()) {
    const count = mix(34, 46, t) * (isUnder ? 0.7 : 1);
    spread(count, -0.96, 1, (at, i) => {
      const a = clamp(at + rng.range(-0.012, 0.012), -1, 1);
      // A pale lining reaches far over the long feathers.
      const isLining = isUnder && look.under !== undefined && r < 2;
      const reach = flightAt(bird, a) * (isLining ? [0.6, 0.38][r]! : r === 0 ? 0.42 : 0.27);
      const small = mix(0.17, 0.1, t) * size;
      put({ a, from: (isLining ? Math.max(reach - 0.28, 0) : mix(0.02, -ahead(a), t)) + rng.range(-0.006, 0.006), over: ((isUnder ? 0.008 : band ? 0.03 : 0.021) + 0.02 * Math.sin(Math.PI * mix(0.12, 0.92, t))) * thickAt(a), long: Math.min(r < 2 ? Math.max(reach, small) : small, 0.3), width: mix(0.105, 0.066, t) * size * (detail < 1 ? 1.3 : 1) * mix(1, 0.72, Math.max(a, 0)), curl: 0.06, tint: (!isUnder && look.marks?.(a, t, i)) || (isUnder && look.under) || blend(isUnder && r === 0 ? look.flight : look.large, look.small, smooth(0.1, 0.6, t)), isUnder, bends: 2 });
    });
  }
  // Arm, hand and the skin before them are one body with a round front edge. The coverts lie on it.
  const line = detail < 0.5 ? [-1, 0, ARM, 1] : [-1, -0.75, -0.5, -0.25, 0, 0.14, 0.28, 0.42, 0.5, ARM, 0.6, 0.68, 0.8, 0.91, 1];
  const holds = new Map<V3, Hold>();
  const rings = line.map((a) => {
    const { at, turn } = pose.frame(a);
    const way = vec(-Math.cos(fan(a)), 0, -Math.sin(fan(a)) * side);
    const [front, thick, hold] = [(ahead(a) + 0.012 - 0.02 * Math.exp(-(((a - ARM) / 0.05) ** 2))) * (1 - 0.8 * smooth(0.6, 1, a)), thickAt(a) * (1 - 0.6 * smooth(0.7, 1, a)), holdAt(a)];
    // How far ahead, and how high.
    return [[1, 0.006], [0.88, 0.024], [0.45, 0.033], [-0.1, 0.03], [-0.5, 0.01], [-0.1, -0.02], [0.45, -0.02], [0.88, -0.009]].map(([far, up]) => {
      const x = way.clone().multiplyScalar(far! > 0 ? far! * front : far! * 0.13 * thick);
      const p = x.clone().setY(up! * thick).multiplyScalar(scale);
      lay(a, p, vec(0, 1), { x, high: up! * 0.6 - 0.02 });
      p.applyQuaternion(turn).add(at);
      holds.set(p, hold);
      return p;
    });
  });
  plumage.follow = (p) => holds.get(p as V3) ?? holdAt(1);
  plumage.loft(side > 0 ? rings : rings.map((ring) => ring.toReversed()), { tint: () => look.small, ends: [true, true] });
}
