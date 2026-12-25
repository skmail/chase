/** A wing that folds: every feather stands in a frame that moves along the arm, and the frame knows where it is for each opening from 0 to 1. */
import * as MATHS from "../../maths/index.ts";
import { clamp, mix, smooth, type Spine, type V3, vec } from "../animal/skin.ts";
import { type Hold, strongest } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather, type FeatherKind } from "./feathers.ts";
import { Flank } from "./flank.ts";
import type { Bird } from "./species.ts";

/** Bones that carry the feathers of one wing, from the elbow to the end of the hand. */
export const STATIONS = 9;
/** The part of the row of flight feathers that stands on the lower arm. */
export const ARM = 0.55;

export interface WingFrame {
  at: V3;
  turn: MATHS.Quaternion;
}
export interface WingPose {
  shoulder: V3;
  elbow: V3;
  wrist: V3;
  hand: V3;
  /** `a` goes from the inner flight feather (0) to the outer one (1). The x of a frame points along the feather, its y out of the wing. */
  frame(a: number): WingFrame;
  /** The same frame while the wing is folded. */
  rest(a: number): WingFrame;
}
/** How far a feather of an open wing points away from the body, in radians. Measured on two photos of a bald eagle from below. */
export const fan = (a: number) => (a < 0 ? 0.06 + 0.2 * a : a < ARM ? 0.06 + 0.4 * (a / ARM) ** 2 : 0.46 + 1.12 * ((a - ARM) / (1 - ARM)) ** 0.85);
/** How far a feather of a folded wing hangs under the innermost one, in radians. */
const stepped = (a: number) => 0.34 * smooth(0, 0.3, a) * smooth(0.62, 0.4, a) - 0.1 * smooth(0, -0.6, a);
/** From 0 (folded) to 1 (open), and how far the open wing is raised, in radians. */
export type WingAt = (open: number, raise?: number) => WingPose;

/** The place on the side of the body that is seen at x, y. */
function onSide(spine: Spine, x: number, y: number, side: number): { at: V3; normal: V3 } {
  let [best, key, angle] = [Infinity, 5, 1.6];
  const look = (k: number, a: number) => {
    const p = spine.at(k, a * side);
    const far = Math.hypot(p.x - x, p.y - y);
    if (far < best) [best, key, angle] = [far, k, a];
  };
  for (let k = 0; k <= 10; k += 0.5) for (let a = 0.7; a < 2.7; a += 0.2) look(k, a);
  for (const step of [0.2, 0.07]) {
    const [k0, a0] = [key, angle];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) look(clamp(k0 + i * step, 0, 11), a0 + j * step * 0.45);
  }
  const normal = spine.normal(key, angle * side);
  return { at: spine.at(key, angle * side).setX(x).setY(y), normal };
}

const facing = (way: V3, up: V3): MATHS.Quaternion => {
  const x = way.clone().normalize();
  const y = up.clone().addScaledVector(x, -up.dot(x)).normalize();
  return new MATHS.Quaternion().setFromRotationMatrix(new MATHS.Matrix4().makeBasis(x, y, x.clone().cross(y)));
};

export function wingOf(bird: Bird, side: 1 | -1): WingAt {
  const { species: { wing }, spine, scale } = bird;
  const seen = ([x, y]: readonly [number, number], gap: number) => {
    const p = bird.onTrunk(x, y);
    const { at, normal } = onSide(spine, p.x, p.y, side);
    return { at: at.addScaledVector(normal, gap * scale), normal };
  };
  const [shoulder, elbow, wrist, hand] = [seen(wing.shoulder, -0.02), seen(wing.elbow, -0.012), seen(wing.wrist, -0.014), seen(wing.hand, -0.01)];
  // The upper arm of a bird that flies begins inside the breast, so no light shows between wing and body.
  if (wing.flies) shoulder.at.z *= 0.55;
  const inner = seen(wing.inner ?? [wing.elbow[0] - wing.flight[0], mix(wing.elbow[1], wing.tip[1], 0.25)], 0);
  const outer = seen(wing.tip, 0);
  const pitch = new MATHS.Quaternion().setFromAxisAngle(vec(0, 0, 1), wing.flies?.pitch ?? 0);
  const out = (x: number, y: number, z: number) => vec(x, y, z * side).normalize().applyQuaternion(pitch);
  // A bird that flies has a bend at the wrist: the lower arm goes ahead, and the hand back.
  const open = wing.flies ? [out(-0.2, 0.12, 0.97), out(0.4, 0.06, 0.92), out(-0.21, 0, 0.98)] as const : [out(-0.3, 0.12, 0.95), out(0.34, 0.06, 0.94), out(-0.16, 0, 0.98)] as const;
  const folded = [elbow.at.clone().sub(shoulder.at), wrist.at.clone().sub(elbow.at), hand.at.clone().sub(wrist.at)] as const;
  const long = folded.map((way) => way.length());
  const at: WingAt = (amount, raise = 0) => {
    const swing = new MATHS.Quaternion().setFromAxisAngle(vec(1, 0, 0).applyQuaternion(pitch), -raise * side);
    const way = (i: 0 | 1 | 2) => folded[i].clone().normalize().lerp(open[i], amount).normalize().multiplyScalar(long[i]!).applyQuaternion(swing);
    const [s, u] = [shoulder.at.clone(), way(0)];
    const e = s.clone().add(u);
    const w = e.clone().add(way(1));
    const h = w.clone().add(way(2));
    return {
      shoulder: s,
      elbow: e,
      wrist: w,
      hand: h,
      frame(a) {
        const at = a < 0 ? e.clone().lerp(s, -a) : a < ARM ? e.clone().lerp(w, a / ARM) : w.clone().lerp(h, (a - ARM) / (1 - ARM));
        const rest = a < 0 ? elbow.at.clone() : a < ARM ? elbow.at.clone().lerp(wrist.at, a / ARM) : wrist.at.clone().lerp(hand.at, (a - ARM) / (1 - ARM));
        const lies = facing(inner.at.clone().lerp(outer.at, Math.max(a, 0)).sub(rest), elbow.normal.clone().lerp(wrist.normal, Math.max(a, 0)).lerp(outer.normal, 0.35));
        // Folded, the ends come out from under each other in steps: those of the lower arm lie lower and lower.
        if (wing.flies) lies.multiply(new MATHS.Quaternion().setFromAxisAngle(vec(0, 1), side * stepped(a)));
        const turn = wing.flies ? fan(a) : 0.06 + 1.32 * clamp((a - 0.3) / 0.7) ** 1.5;
        const spread = pitch.clone().multiply(facing(vec(-Math.cos(turn), 0, Math.sin(turn) * side), vec(0, 1, 0)));
        return { at, turn: swing.clone().multiply(lies.slerp(spread, amount)) };
      },
      rest: (a) => closed.frame(a),
    };
  };
  const closed = at(0);
  return at;
}

export interface WingLook {
  open: number;
  /** Tints of the small coverts, the large coverts and the flight feathers. */
  small: Tint;
  large: Tint;
  flight: Tint;
  /** Size of the feathers. */
  size: number;
  detail: number;
  tile: number;
  down: boolean;
  /** The colour of the band across the wing of a rooster or a drake. With it the coverts are many short rows, and the band is one of them. */
  bar?: Tint;
  /** Where the band begins, from 0 at the elbow to 1 at the hand. */
  barFrom?: number;
  /** For a bird that flies: the colour of two bands over the lower arm, of the coverts under the wing, and of single coverts. `row` goes from the long ones (0) to the front edge (1). */
  band?: Tint;
  under?: Tint;
  marks?: (a: number, row: number, index: number) => Tint | undefined;
}

/** Between which bones a place on the wing hangs. `first` is the number of its first bone. */
export function stationHold(a: number, first: number): Hold {
  const t = clamp(a) * (STATIONS - 1);
  const i = Math.min(Math.floor(t), STATIONS - 2);
  return strongest(Array.from({ length: first + STATIONS }, (_, n) => (n === first + i ? 1 - (t - i) : n === first + i + 1 ? t - i : 0)));
}

/** How much wing lies before the arm: the skin between shoulder and wrist. */
const before = (a: number) => 0.05 + 0.17 * clamp(1 - a / ARM);
/** The front edge of the wing, before the arm. */
export const wingFront = (a: number): number => 0.03 + before(a);

/** One feather of a wing, in the frame at `a`. */
interface Quill {
  kind: FeatherKind;
  /** How far its root is before the arm, and over it. */
  ahead: number;
  over: number;
  long: number;
  width: number;
  /** How much it bends to the body. */
  curl: number;
  tint: Tint;
  tilt?: number;
}

const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export function addWing(skins: { feathers: Skin; plumage: Skin }, bird: Bird, pose: WingPose, first: number, look: WingLook, rng: Rng): void {
  const { scale, species: { wing } } = bird;
  const { detail, tile, size } = look;
  const few = detail < 0.5 ? 0.13 : detail < 1 ? 0.7 : 1;
  const { feathers, plumage } = skins;
  const flank = new Flank(bird);
  const side = Math.sign(pose.shoulder.z) || 1;
  /** Where a point of a feather is on the folded wing: on the skin, with the front edge sunk into it. In the frame of that feather. */
  const lying = (a: number, x: number, z: number, over: number): { at: V3; out: V3 } => {
    const { at, turn } = pose.rest(a);
    const { at: on, normal } = flank.on(vec(x, 0, z).multiplyScalar(scale).applyQuaternion(turn).add(at), side);
    const high = mix(-0.026, 0.01, smooth(0, 0.13, x + wingFront(a))) + over * (detail < 1 ? 1.45 : 0.75) + (1 - a) * (detail < 1 ? 0.02 : 0.01);
    const back = turn.clone().invert();
    return { at: on.addScaledVector(normal, high * scale).sub(at).applyQuaternion(back), out: normal.applyQuaternion(back) };
  };
  // Solid feathers of an open wing lie in steps, so no two of them are in one plane.
  let order = 0;
  const put = (a: number, { kind, ahead, over, long, width, curl, tint, tilt = 0 }: Quill) => {
    const { at, turn } = pose.frame(a);
    const bends = kind === "flight" ? Math.max(Math.round(5 * detail), 3) : Math.max(Math.round(2 * detail), 2);
    const loose = rng.range(0, 0.005);
    const step = detail < 1 ? (order++ % 7) * 0.004 * look.open : 0;
    const [path, out]: [V3[], V3[]] = [[], []];
    for (let i = 0; i <= bends; i++) {
      const t = i / bends;
      const [x, z] = [-ahead + long * t, tilt * long * t];
      const local = vec(x, over + loose + step * t - curl * long * t * t + 0.012 * t, z).multiplyScalar(scale);
      const normal = vec(curl * 2 * t, 1).normalize();
      if (look.open < 1) {
        const folded = lying(a, x, z, over + loose + 0.01 * t);
        local.lerp(folded.at, 1 - look.open);
        normal.lerp(folded.out, 1 - look.open).normalize();
      }
      path.push(local.applyQuaternion(turn).add(at));
      out.push(normal.applyQuaternion(turn));
    }
    const hold = stationHold(a, first);
    feathers.follow = () => hold;
    const shade = rng.range(0.94, 1.06);
    feather(feathers, path, out, { kind, width: width * scale, arch: kind === "flight" ? 0.07 : 0.1, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile }, rng);
  };
  const row = (count: number, use: (a: number, i: number) => void) => {
    const n = Math.max(Math.round(count * few), 3);
    for (let i = n - 1; i >= 0; i--) use(clamp((i + rng.range(-0.2, 0.2)) / (n - 1)), i);
  };
  const short = look.down ? "down" : "contour";
  /** Short round coverts in rows from the band to the front edge. The front ones sink under the feathers of the breast. */
  const addRows = (bar: Tint) => {
    const rows = detail < 0.5 ? 2 : detail < 1 ? 4 : 8;
    // Few feathers have to be large enough to reach each other.
    const big = detail < 1 ? Math.max(size, 1) : size;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const shade = (a: number) => blend(a < (look.barFrom ?? 0) ? look.large : bar, look.small, smooth(0.16, 0.44, t));
      const reach = (a: number) => mix(detail < 1 ? -0.05 : -0.1, 0.02 + before(a) * 0.95, t);
      row(20 - r, (a) => put(a * mix(1, 0.86, t), { ahead: reach(a) + rng.range(-0.008, 0.008), over: (detail < 1 ? 0.007 : 0.014) * Math.sin(Math.PI * Math.min(t + 0.25, 1)), long: mix(0.125, 0.09, t) * big * mix(1.1, 0.85, a), width: mix(0.075, 0.056, t) * big, curl: 0.1, tint: shade(a), kind: short, tilt: rng.range(-0.12, 0.12) + 0.12 * t }));
    }
  };
  if (!look.down) row(24, (a) => put(a, { ahead: 0.02, over: 0, long: mix(wing.flight[0], wing.flight[1], a) * (1 - 0.12 * Math.max(a - 0.8, 0) * 5), width: wing.width * mix(1.1, 0.9, a), curl: 0.1, tint: blend(look.large, look.flight, smooth(0.3, 0.85, a)), kind: "flight" }));
  if (look.bar) addRows(look.bar);
  else {
    if (!look.down) row(20, (a) => put(a, { ahead: 0.035, over: 0.008, long: mix(0.19, 0.11, a), width: 0.082 * size, curl: 0.1, tint: look.large, kind: short }));
    if (!look.down) row(18, (a) => put(a, { ahead: 0.045 + before(a) * 0.3, over: 0.013, long: mix(0.15, 0.09, a) * size, width: 0.072 * size, curl: 0.08, tint: look.large, kind: short }));
    for (const [i, part] of [0.55, 0.72, 0.87, 1].entries()) if (detail >= 0.5 || i % 2 === 0) row(15 - i, (a) => put(a * 0.8, { ahead: 0.02 + before(a * 0.8) * part, over: [0.014, 0.01, 0.002, -0.01][i]!, long: 0.105 * size, width: 0.062 * size, curl: 0.12, tint: look.small, kind: short, tilt: rng.range(-0.08, 0.08) }));
  }
  // The arm itself, under the coverts.
  const sides = detail < 0.5 ? 4 : 6;
  const joints = detail < 0.5 ? 1 : 4;
  const arm = (path: readonly V3[], hold: (t: number) => Hold, thick: number) => {
    const holds = new Map<V3, Hold>();
    const up = pose.frame(0.2).turn;
    const normal = vec(0, 1).applyQuaternion(up);
    const rings = path.map((at, i) => {
      const along = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
      const flat = normal.clone().addScaledVector(along, -normal.dot(along)).normalize();
      const wide = along.clone().cross(flat);
      const r = thick * scale * (1 - 0.5 * (i / (path.length - 1)) ** 2) * (i === 0 ? 0.6 : 1);
      return Array.from({ length: sides }, (_, n) => {
        const angle = (n / sides) * Math.PI * 2;
        const p = at.clone().addScaledVector(wide, Math.cos(angle) * r * 1.5).addScaledVector(flat, Math.sin(angle) * r * 0.42 - 0.008 * scale);
        holds.set(p, hold(i / (path.length - 1)));
        return p;
      });
    });
    plumage.follow = (p) => holds.get(p as V3) ?? hold(1);
    plumage.loft(rings, { tint: () => look.large });
  };
  const line = (from: V3, to: V3) => Array.from({ length: joints + 1 }, (_, i) => from.clone().lerp(to, i / joints));
  arm(line(pose.shoulder, pose.elbow), (t) => strongest(Array.from({ length: first + 1 }, (_, n) => (n === 0 ? 1 - t : n === first ? t : 0))), 0.034);
  arm([...line(pose.elbow, pose.wrist), ...line(pose.wrist, pose.hand).slice(1)], (t) => stationHold(t < 0.5 ? t * 2 * ARM : ARM + (t * 2 - 1) * (1 - ARM), first), 0.034);
}
