/** The body of a frog in clay: trunk, mounds of the eyes, folds, warts, and four limbs with their toes. */
import { clamp, mix, type V3, vec } from "../../../kit/animal.ts";
import { Clay, type Slice } from "../../../kit/clay.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Body, Frame, Limb, Section } from "./frame.ts";

export interface Shape extends Body {
  eyeSize: number; eyeOut: number; eyeAhead: number; brow: number; horns: number; drum: number; glands: number; fold: number; warts: number; wartSize: number; tail: number;
  breath: number; toeLong: number; toeThick: number; pads: number; fingers: number; heel: number;
}
export interface Toe { from: V3; joint: V3; tip: V3; thick: number }
/** The limbs are bodies of their own that go into the trunk, so nothing tears when a leg swings back. */
export interface Made { trunk: Clay; limbs: readonly (readonly Bar[])[]; toes: readonly (readonly Toe[])[]; eyes: readonly { at: V3; out: V3; r: number }[]; feet: readonly { at: V3; reach: number }[] }

const sliceOf = ({ at, up, over, under, half }: Section): Slice => ({ at, up, side: vec(0, 0, 1), over, under, half });
/** A round rod through places, each with its half thickness. */
function rod(clay: Clay, places: readonly (readonly [V3, number])[], melt: number): void {
  clay.run(places.map(([at, r], i) => {
    const along = places[Math.min(i + 1, places.length - 1)]![0].clone().sub(places[Math.max(i - 1, 0)]![0]).normalize();
    const side = Math.abs(along.y) > 0.95 ? vec(0, 0, 1) : vec(-along.z, 0, along.x).normalize();
    return { at, up: side.clone().cross(along).normalize(), side, over: r, under: r, half: r };
  }), { melt, isEven: true });
}

function addEyes(clay: Clay, p: Shape, frame: Frame): Made["eyes"] {
  const place = frame.at(0.84 + 0.03 * p.eyeAhead);
  const r = 0.054 * p.eyeSize;
  return [1, -1].map((side) => {
    const base = place.at.clone().addScaledVector(place.up, place.over * 0.66 + r * 0.25 * p.eyeOut).add(vec(0, 0, side * Math.max(place.half * 0.66, r * 1.15)));
    const out = place.along.clone().multiplyScalar(0.3).addScaledVector(place.up, 0.36).add(vec(0, 0, side)).normalize();
    // The mound holds the ball up to the edge of the iris, with a lid over it and a fold under it.
    clay.ball(base.clone().addScaledVector(out, -r * 0.32), [r * 1.17, r * 1.17, r * 1.17], { melt: 0.03 });
    clay.ball(base.clone().addScaledVector(place.up, r * 0.8).addScaledVector(out, r * (0.18 * p.brow - 0.1)), [r * 0.92, r * (0.26 + 0.2 * p.brow), r * (0.5 + 0.25 * p.brow)], { melt: 0.016 });
    clay.ball(base.clone().addScaledVector(place.up, -r * 0.92).addScaledVector(out, r * 0.05), [r * 0.95, r * 0.24, r * 0.5], { melt: 0.016 });
    if (p.horns > 0.03) rod(clay, [0, 0.5, 1].map((t) => [base.clone().addScaledVector(place.up, r * (0.6 + 1.7 * p.horns * t)).addScaledVector(out, r * (0.1 + 0.55 * p.horns * t)), r * mix(0.62, 0.1, t)] as const), 0.02);
    return { at: base, out, r };
  });
}

function addHead(clay: Clay, p: Shape, frame: Frame): void {
  for (const side of [1, -1]) {
    const cheek = frame.at(0.7);
    if (p.drum > 0.03) {
      // The ear drum lies flat in the skin, in a low ring.
      const at = cheek.at.clone().addScaledVector(cheek.up, cheek.over * 0.18).add(vec(0, 0, side * cheek.half));
      clay.ball(at, [0.036 * p.drum + 0.012, 0.036 * p.drum + 0.012, 0.011], { melt: 0.01 });
      clay.ball(at.clone().add(vec(0, 0, side * 0.012)), [0.026 * p.drum + 0.006, 0.026 * p.drum + 0.006, 0.009], { melt: 0.005, cut: true });
    }
    if (p.glands > 0.03) {
      const place = frame.at(0.64);
      clay.ball(place.at.clone().addScaledVector(place.up, place.over * 0.72).add(vec(0, 0, side * place.half * 0.62)), [0.05 + 0.05 * p.glands, 0.028 * p.glands + 0.012, 0.036 * p.glands + 0.012], { axes: [place.along, place.up, vec(0, 0, 1)], melt: 0.02 });
    }
    if (p.fold > 0.03) rod(clay, [0.14, 0.3, 0.45, 0.6, 0.74].map((t) => {
      const { at, up, over, half } = frame.at(t);
      return [at.clone().addScaledVector(up, over * 0.74).add(vec(0, 0, side * half * 0.66)), 0.011 * p.fold + 0.004] as const;
    }), 0.014);
    const nose = frame.at(0.965);
    // A breath fills the skin of the throat.
    if (p.breath > 0.02 && side > 0) { const { at, up, along, under, half } = frame.at(0.78); clay.ball(at.clone().addScaledVector(up, -under * 0.72), [0.085, 0.02 + 0.016 * p.breath, half * 0.62], { axes: [along, up, vec(0, 0, 1)], melt: 0.03 }); }
    clay.ball(nose.at.clone().addScaledVector(nose.up, nose.over * 0.8).add(vec(0, 0, side * nose.half * 0.5)), [0.0075, 0.006, 0.006], { melt: 0.006, cut: true });
  }
}
/** The line of the mouth: around the snout, a little below the widest place. */
export function mouthLine(clay: Clay, frame: Frame, open: number): V3[] {
  const line: V3[] = [];
  const stations = [0.715, 0.735, 0.755, 0.78, 0.805, 0.83, 0.855, 0.88, 0.9, 0.92, 0.938, 0.955, 0.97];
  const from = (t: number, side: number) => {
    const { at, up, under } = frame.at(t);
    const base = at.clone().addScaledVector(up, -under * (0.3 + 0.12 * open + 0.35 * clamp((0.78 - t) / 0.07, 0, 1)));
    const way = vec(0, 0, side).addScaledVector(frame.at(1).along, clamp((t - 0.88) / 0.1, 0, 1) * 1.1).normalize();
    return clay.hit(base.clone().addScaledVector(way, 0.45), way.clone().negate(), 0.5);
  };
  for (const t of stations) line.push(from(t, 1));
  const tip = frame.at(0.95);
  line.push(clay.hit(tip.at.clone().addScaledVector(tip.up, -tip.under * 0.3).addScaledVector(tip.along, 0.5), tip.along.clone().negate(), 0.6));
  for (const t of stations.toReversed()) line.push(from(t, -1));
  return line;
}

function toesOf(p: Shape, limb: Limb, isHind: boolean, side: number): Toe[] {
  const long = (isHind ? 0.3 : 0.15) * p.toeLong;
  const shares = isHind ? [0.42, 0.62, 0.82, 1, 0.74] : [0.78, 0.8, 1, 0.84];
  const spread = isHind ? 1.15 : 1.9;
  return shares.map((share, i) => {
    // The first toe is the inner one.
    const angle = ((i / (shares.length - 1)) - 0.5) * spread * (0.75 + 0.25 * p.fingers) * side;
    const way = limb.way.clone().applyAxisAngle(vec(0, 1, 0), -angle);
    const thick = 0.0125 * p.toeThick * (isHind ? 1 : 1.1);
    const from = limb.palm.clone().addScaledVector(way, 0.012);
    const isLow = limb.palm.y < 0.03;
    const joint = from.clone().addScaledVector(way, long * share * 0.5);
    const tip = from.clone().addScaledVector(way, long * share);
    // The toe bows up a little and lies on its end.
    if (isLow) [joint.y, tip.y] = [thick * 1.5 + 0.004, thick * 0.9];
    else tip.y -= long * 0.4;
    return { from, joint, tip, thick };
  });
}

type Rod = readonly (readonly [V3, number])[];
/** One bone of a limb as rods and flat balls, so few faces and many can both be made from it. */
export interface Bar { bone: number; rods: readonly { places: Rod; melt: number }[]; balls: readonly { at: V3; reach: V3; melt: number }[] }

// It begins a little behind the joint, so the two balls cross and never lie skin on skin.
const start = (from: V3, to: V3, r: number) => [from.clone().addScaledVector(to.clone().sub(from).normalize(), -0.4 * r), r] as const;
function barsOf(p: Shape, limb: Limb, isHind: boolean, toes: readonly Toe[]): Bar[] {
  const k = isHind ? p.legThick : p.armThick;
  const [a, b, c, d] = [limb.root, limb.joint, limb.end, limb.palm];
  // Knee, heel and elbow are a ball in a ball: skin over so tight a fold would tear when the limb opens.
  const [upper, lower, foot]: readonly Rod[] = isHind
    ? [
        [[a.clone().lerp(b, 0.02), 0.052 * k], [a.clone().lerp(b, 0.3), 0.066 * k], [a.clone().lerp(b, 0.65), 0.053 * k], [b, 0.033 * k]],
        [start(b, c, 0.028 * k), [b.clone().lerp(c, 0.28), 0.03 * k + 0.014 * k * p.calf], [b.clone().lerp(c, 0.62), 0.028 * k + 0.006 * k * p.calf], [c, 0.021 * k]],
        [start(c, d, 0.0162 * k), [c.clone().lerp(d, 0.4), 0.0185 * k], [d, 0.019 * k]],
      ]
    : [
        [[a, 0.05 * k], [a.clone().lerp(b, 0.5), 0.047 * k], [b, 0.036 * k]],
        [start(b, c, 0.031 * k), [b.clone().lerp(c, 0.35), 0.041 * k], [c, 0.021 * k]],
        [start(c, d, 0.0162 * k), [d, 0.0205 * k]],
      ];
  const balls: { at: V3; reach: V3; melt: number }[] = [];
  if (isHind && p.heel > 0.03) balls.push({ at: d.clone().addScaledVector(limb.way, -0.02).setY(0.012), reach: vec(0.022 * p.heel, 0.011, 0.012), melt: 0.006 });
  for (const { joint, tip, thick } of toes) {
    balls.push({ at: joint, reach: vec(1.22, 1.12, 1.22).multiplyScalar(thick), melt: 0.004 });
    const pad = thick * (0.7 + 1.35 * p.pads);
    if (p.pads > 0.04) balls.push({ at: tip, reach: vec(pad, thick * 0.95, pad), melt: 0.004 });
  }
  const long = toes.map(({ from, joint, tip, thick }) => ({ places: [[from, thick * 1.05], [joint, thick], [tip, thick * mix(0.74, 0.84, Math.min(p.pads, 1))]] as const, melt: 0.005 }));
  return [{ bone: 0, rods: [{ places: upper!, melt: 0.01 }], balls: [] }, { bone: 1, rods: [{ places: lower!, melt: 0.012 }], balls: [] }, { bone: 2, rods: [{ places: foot!, melt: 0.01 }, ...long], balls }];
}
/** The same bone in clay. */
export function clayOf({ rods, balls }: Bar): Clay {
  const clay = new Clay(true);
  for (const { places, melt } of rods) rod(clay, places, melt);
  for (const { at, reach, melt } of balls) clay.ball(at, reach.toArray(), { melt });
  return clay;
}

export function shapeFrog(p: Shape, frame: Frame, rng: Rng, detail: number): Made {
  const clay = new Clay(true);
  clay.run(frame.sections.map(sliceOf));
  const eyes = addEyes(clay, p, frame);
  addHead(clay, p, frame);
  // The two bones of the hip make the corner in the back of a sitting frog.
  if (p.hump > 0.03) for (const side of [1, -1]) {
    const { at, up, over, half, along } = frame.at(0.3);
    clay.ball(at.clone().addScaledVector(up, over * 0.66).add(vec(0, 0, side * half * 0.34)), [0.11, 0.03 + 0.03 * p.hump, 0.035], { axes: [along, up, vec(0, 0, 1)], melt: 0.03 });
  }
  if (p.tail > 0.03) {
    const { at, along } = frame.at(0.03);
    const back = vec(-1, 0, 0).lerp(along.clone().negate(), 0.25).normalize();
    rod(clay, [0, 0.35, 0.7, 1].map((t) => [at.clone().addScaledVector(back, 0.02 + 0.6 * p.tail * t).setY(Math.max(at.y * (1 - t * 0.6), 0.03)), mix(0.05, 0.012, t)] as const), 0.05);
  }
  if (p.warts > 0.03 && detail > 0.4) {
    const count = Math.round(110 * p.warts);
    for (let i = 0; i < count; i++) {
      const { at, up } = frame.at(rng.range(0.08, 0.74));
      const angle = rng.range(-1.75, 1.75);
      const way = up.clone().multiplyScalar(Math.cos(angle)).add(vec(0, 0, Math.sin(angle)));
      const place = clay.hit(at.clone().addScaledVector(way, 0.6), way.clone().negate(), 0.7);
      const r = p.wartSize * (0.006 + 0.011 * rng.range(0, 1) ** 2.2);
      clay.ball(place.addScaledVector(way, -r * 0.35), [r, r, r], { melt: r * 0.7 });
    }
  }
  const limbs = [...frame.hind, ...frame.front];
  const toes = limbs.map((limb, i) => toesOf(p, limb, i < 2, i % 2 === 0 ? 1 : -1));
  const forms = limbs.map((limb, i) => barsOf(p, limb, i < 2, toes[i]!));
  return { trunk: clay, limbs: forms, toes, eyes, feet: limbs.map((limb, i) => ({ at: limb.palm.clone().addScaledVector(limb.way, i < 2 ? 0.12 : 0.05), reach: (i < 2 ? 0.2 : 0.12) * Math.max(p.toeLong, 0.8) })) };
}
