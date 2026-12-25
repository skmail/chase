/** How a rabbit moves: it hops with both hind feet at once, and nose and ears never rest. */
import * as MATHS from "../../../maths/index.ts";
import { type Animal, type Bones, clamp, look, mix, type Move, type Pair, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { HeadFrame } from "../../../kit/creature.ts";
import { clipOf, type Hold } from "../../../kit/rig.ts";
import { Body, type Posture, type Reach, type Step } from "./leap.ts";

const turned = (axis: V3, angle: number) => new MATHS.Quaternion().setFromAxisAngle(axis, angle);

/** `turn` is how far the ears swivel, `back` how far they lie back in the wind, `sniff` how fast the nose goes. */
interface Mood { turn: number; back: number; sniff: number }

/** Bones for both ears and the nose, after all others. The nose takes the skin near it along. */
export function addSenses(bones: Bones, frame: HeadFrame, ears: readonly V3[], nose: V3): { ears: readonly Hold[]; nose: (at: V3) => Hold } {
  const [[head]] = bones.head as [[number, number]];
  const first = bones.list.length;
  ["earLeft", "earRight"].forEach((name, i) => bones.list.push({ name, parent: head, at: ears[i]!.toArray() }));
  bones.list.push({ name: "nose", parent: head, at: nose.toArray() });
  MOODS.set(bones, frame);
  return {
    ears: [[[first, 1]], [[first + 1, 1]]],
    nose: (at) => {
      const near = Math.max(1 - at.distanceTo(nose) / (1.5 * frame.cm), 0);
      return near === 0 ? bones.head : [[head, 1 - near], [first + 2, near]];
    },
  };
}
const MOODS = new WeakMap<Bones, HeadFrame>();

/** The same movement with ears and nose that live. Whole swings in each clip, so it ends as it began. */
const alive = (move: Move, seconds: number, { turn, back, sniff }: Mood): Move => (animal: Animal, legs, bones) => {
  const frame = MOODS.get(bones);
  if (!frame) return move(animal, legs, bones);
  const { over, side, cm } = frame;
  const swings = Math.max(Math.round(seconds * sniff), 1);
  const hanging: NonNullable<Bones["hanging"]> = (t, head) => {
    const own = (left: number, late: number) => {
      const swing = Math.sin((t + late) * Math.PI * 2) + 0.4 * Math.sin((t * 3 + late) * Math.PI * 2);
      return head.clone().multiply(turned(over, left * turn * swing)).multiply(turned(side, back + turn * 0.25 * swing));
    };
    // Sniffs come in bursts.
    const burst = 0.35 + 0.65 * Math.sin(t * Math.PI * 2) ** 2;
    const lift = Math.sin(t * Math.PI * 2 * swings) * burst * 0.09 * cm;
    return { earLeft: { turn: own(1, 0) }, earRight: { turn: own(-1, 0.3) }, nose: { turn: head.clone().multiply(turned(side, lift / cm)) } };
  };
  const own = { ...bones, hanging };
  MOODS.set(own, frame);
  return move(animal, legs, own);
};

/** Moments of a movement and a value at each. The line through them has no corner, does not go past them, and ends as it began. */
type Line = readonly Pair[];
function along(line: Line, t: number): number {
  const n = line.length;
  const at = (i: number): Pair => [line[(i + n) % n]![0] + Math.floor(i / n), line[(i + n) % n]![1]];
  const next = line.findIndex(([moment]) => moment > t);
  const i = next < 0 ? n - 1 : next - 1;
  const slope = (k: number) => (at(k + 1)[1] - at(k)[1]) / (at(k + 1)[0] - at(k)[0]);
  const lean = (k: number) => {
    const [a, b] = [slope(k - 1), slope(k)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [[t0, a], [t1, b]] = [at(i), at(i + 1)];
  const [long, u] = [t1 - t0, (t - t0) / (t1 - t0)];
  return a + (b - a) * u * u * (3 - 2 * u) + long * u * (1 - u) * (lean(i) * (1 - u) - lean(i + 1) * u);
}

const STANDS: Step = { x: 0, y: 0, tip: 0 };
const REST: Posture = { hip: [0, 0], pitch: 0, bend: 0, long: 0, tuck: 0, neck: 0, head: 0, tail: 0, front: [STANDS, STANDS], hind: [STANDS, STANDS] };

/** One pair of feet in a gait. Lengths are parts of the height of hips or shoulders. */
interface Pads {
  /** When the right and the left one come down, and the part of the time that they stand. */
  lands: Pair;
  stands: number;
  /** How far before the hip or shoulder the toes come down. */
  ahead: number;
  /** How high they come in the air, and how far the foot is tipped when it leaves, behind the body, and just before it comes down. */
  lift: number;
  /** How far they swing on behind the body after they left the ground. */
  trail: number;
  tips: readonly [leaves: number, behind: number, comes: number];
}
interface Leap {
  seconds: number;
  /** How far one leap goes, in parts of the height of the hips. */
  far: number;
  hind: Pads;
  front: Pads;
  /** Hips forward and up in parts of their height, and all others as in `Posture`. */
  x: Line; y: Line; pitch: Line; bend: Line; long: Line; tuck: Line; neck: Line; head: Line; tail: number;
}

function stepOf({ stands, ahead, lift, trail, tips: [leaves, behind, comes] }: Pads, far: number, p: number): Step {
  // The heel comes up long before the toes leave the ground.
  if (p < stands) return { x: ahead - far * p, y: 0, tip: leaves * smooth(0.35, 1.02, p / stands) };
  const u = (p - stands) / (1 - stands);
  const [from, slope] = [ahead - far * stands, -far * (1 - stands) * trail];
  const x = (2 * u ** 3 - 3 * u * u + 1) * from + (u ** 3 - 2 * u * u + u) * slope + (3 * u * u - 2 * u ** 3) * ahead - (u ** 3 - u * u) * far * (1 - stands) * 0.3;
  const tip = mix(mix(leaves, behind, smooth(0, 0.3, u)), comes, smooth(0.35, 0.8, u)) * (1 - smooth(0.82, 1, u));
  return { x, y: lift * Math.sin(Math.PI * u ** 0.85) ** 1.3 + 0.0001, tip };
}

/** A gait in which both hind feet push together. */
const leap = (plan: Leap): Move => (animal, legs, bones) => {
  const body = new Body(animal, legs, bones);
  const [hips, shoulders] = body.tall;
  const seconds = plan.seconds * Math.sqrt((hips * animal.scale) / 0.105);
  const reach = body.share(0.12);
  const far = plan.far * hips * reach;
  const [bow, turn] = [body.share(0.1), body.share(0.16)];
  const steps = (isFront: boolean, t: number): [Step, Step] => {
    const [pads, tall] = isFront ? [plan.front, shoulders] : [plan.hind, hips];
    const rest = body.ahead(isFront);
    const one = (lands: number): Step => {
      const { x, y, tip } = stepOf({ ...pads, ahead: pads.ahead + ((reach - 1) * plan.far * hips * pads.stands) / tall / 2, lift: pads.lift * mix(1, reach, 0.5), tips: [pads.tips[0] * reach, pads.tips[1] * reach, pads.tips[2]] }, far / tall, t - lands - Math.floor(t - lands));
      return { x: x * tall - rest, y: y * tall, tip };
    };
    return [one(pads.lands[0]), one(pads.lands[1])];
  };
  return clipOf(bones.list, { seconds, frames: 32, speed: (far * animal.scale) / seconds }, (t) => {
    const head = along(plan.head, t) * turn;
    return body.poseOf({
      hip: [along(plan.x, t) * hips, along(plan.y, t) * hips], pitch: along(plan.pitch, t) * turn, bend: along(plan.bend, t) * bow, long: along(plan.long, t) * bow, tuck: along(plan.tuck, t),
      neck: along(plan.neck, t) * turn, head, tail: plan.tail, front: steps(true, t), hind: steps(false, t),
    }, t);
  });
};

/** Front feet, then both hind feet beside them, a round back, and a push that stretches it. */
const HOP: Leap = {
  seconds: 0.6, far: 2.2, tail: 0.3,
  hind: { lands: [0, 0.02], stands: 0.46, ahead: 0.86, lift: 0.16, trail: 0.4, tips: [-0.85, -0.95, -0.1] },
  front: { lands: [0.68, 0.63], stands: 0.38, ahead: 0.54, lift: 0.18, trail: 0.15, tips: [-0.5, -0.8, 0.1] },
  x: [[0, 0.1], [0.22, 0.02], [0.48, 0.04], [0.75, 0]],
  y: [[0, 0.08], [0.2, -0.06], [0.46, 0.12], [0.56, 0.17], [0.8, 0.12]],
  pitch: [[0, -0.12], [0.25, 0.12], [0.42, 0.22], [0.62, -0.02], [0.82, -0.2]],
  bend: [[0, 0.4], [0.22, 0.15], [0.48, -0.2], [0.66, -0.05], [0.86, 0.36]],
  long: [[0, -0.05], [0.25, 0], [0.5, 0.05], [0.75, 0]],
  tuck: [[0, 0.25], [0.15, 0.2], [0.45, 0.9], [0.7, 0.9]],
  neck: [[0, -0.05], [0.25, 0.05], [0.55, -0.25], [0.8, -0.2]],
  head: [[0, 0], [0.4, 0.06], [0.75, -0.08]],
};
/** The same, long and flat: a flight with all legs stretched, and one with the hind feet far before the front feet. */
const RUN: Leap = {
  seconds: 0.31, far: 5.2, tail: 0.7,
  hind: { lands: [0, 0.03], stands: 0.25, ahead: 0.95, lift: 0.3, trail: 0.4, tips: [-0.9, -1, -0.1] },
  front: { lands: [0.56, 0.47], stands: 0.2, ahead: 0.66, lift: 0.32, trail: 0.3, tips: [-0.5, -0.9, 0.1] },
  x: [[0, 0.12], [0.2, 0.05], [0.5, 0], [0.8, 0.05]],
  y: [[0, 0.08], [0.1, 0.02], [0.27, 0.12], [0.38, 0.2], [0.6, 0.1], [0.85, 0.2]],
  pitch: [[0, -0.05], [0.18, 0.12], [0.4, 0.02], [0.62, -0.18], [0.85, -0.12]],
  bend: [[0, 0.55], [0.12, 0.2], [0.3, -0.5], [0.45, -0.35], [0.7, 0.35], [0.88, 0.6]],
  long: [[0, 0], [0.3, 0.2], [0.45, 0.2], [0.8, 0]],
  tuck: [[0, 0.6], [0.1, 0.5], [0.28, 1], [0.75, 1]],
  neck: [[0, -0.2], [0.3, -0.5], [0.45, -0.5], [0.8, -0.25]],
  head: [[0, 0.02], [0.35, 0.08], [0.7, -0.04]],
};

/** Straight up over a hedge and down on the same place: a deep bend, a push, the legs folded at the top, front feet first. */
const jump = ({ seconds, high }: { seconds: number; high: number }): Move => (animal, legs, bones) => {
  const body = new Body(animal, legs, bones);
  const [hips] = body.tall;
  const bow = body.share(0.2);
  const [off, down] = [0.34, 0.34 + (2 * Math.sqrt((2 * high) / 9.81)) / seconds];
  const y: Line = [[0, 0], [0.22, -0.05], [off, 0.3], [down, 0.26], [down + 0.07, -0.05], [down + 0.2, 0]];
  const pitch: Line = [[0, 0], [0.2, 0.3], [off, 0.75], [mix(off, down, 0.5), 0.05], [down, -0.3], [down + 0.1, -0.05], [down + 0.22, 0]];
  const bend: Line = [[0, 0], [0.2, 0.15], [off, -0.45], [mix(off, down, 0.45), 0.4], [down, 0.1], [down + 0.2, 0]];
  const long: Line = [[0, 0], [0.2, -0.03], [off, 0.15], [mix(off, down, 0.5), -0.03], [down, 0.05], [down + 0.2, 0]];
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 30), leaps: true }, (t) => {
    const u = clamp((t - off) / (down - off));
    const air = 4 * u * (1 - u);
    const fold = smooth(0.05, 0.4, u) * (1 - smooth(0.62, 0.96, u));
    const flight = (air * high) / animal.scale;
    // The heels come up in the push. The front feet leave first, and are down first.
    const push = smooth(0.2, off, t) * (1 - smooth(0.02, 0.35, u));
    const early = smooth(0.16, off, t) * (1 - smooth(0.55, 1, u));
    const lands = smooth(0.7, 0.95, u) * (1 - smooth(down, down + 0.05, t));
    const hind: Step = { x: -0.05 * push + 0.12 * fold, y: flight + 0.24 * fold + 0.03 * lands, tip: -0.95 * push - 0.35 * fold };
    const front: Step = { x: 0.12 * early, y: flight + 0.3 * early, tip: -1.1 * early };
    const own = along(pitch, t) * body.share(0.4);
    const head = own * 0.35;
    return body.poseOf({ hip: [along([[0, 0], [off, 0.12], [down, 0.02], [down + 0.2, 0]], t) * hips, along(y, t) * hips + flight], pitch: own, bend: along(bend, t) * bow, long: along(long, t) * bow, tuck: 0.9 * early, neck: mix(own, head, 0.5), head, tail: 0.3 * early, front: [front, front], hind: [hind, hind] }, t);
  });
};

/** Up on the haunches. `reach` says what the paws do there. */
const upright = ({ seconds, pitch, head, reach }: { seconds: number; pitch: number; head: (t: number) => number; reach: (t: number, share: number, frame: HeadFrame) => NonNullable<Posture["reach"]> }): Move => (animal, legs, bones) => {
  const body = new Body(animal, legs, bones);
  const frame = MOODS.get(bones)!;
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 14) }, (t) => {
    const share = smooth(0.04, 0.2, t) * (1 - smooth(0.82, 0.98, t));
    const angle = pitch * body.share(0.45) * share * (1 + 0.012 * Math.sin(t * Math.PI * 8));
    const look = head(t) * share;
    return body.poseOf({ ...REST, hip: [0.1 * share, -0.03 * share], tuck: 0.35 * share, pitch: angle, bend: -0.45 * share, neck: mix(angle, look, 0.8), head: look, reach: reach(t, share, frame) }, t);
  });
};

/** The paws hang before the chest, one a little lower. */
const hanging = (t: number, share: number): NonNullable<Posture["reach"]> => (i, _body, { at, angle }) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const [x, y] = [-0.14 - i * 0.03 + 0.01 * Math.sin(t * Math.PI * 8), -0.54];
  return { at: vec(at.x + x * c - y * s, at.y + x * s + y * c), fore: 0.5, paw: 0.2, inward: 0.1, share: smooth(0.12, 0.7, share) };
};
/** Both paws go over nose and lips, again and again: the head comes down to them. */
const washing = (t: number, share: number, frame: HeadFrame): NonNullable<Posture["reach"]> => (i, { scale }, _chest, head) => {
  const turn = t * 9 - i * 0.08;
  const stroke = 0.5 - 0.5 * Math.cos(turn * Math.PI * 2);
  // Back to the nose it goes through the air.
  const off = Math.max(-Math.sin(turn * Math.PI * 2), 0) * 0.8;
  const place = (x: number, y: number) => frame.at(x + off, y - off * 0.4).setZ(0).divideScalar(scale);
  const zero = frame.at(-4.3, -0.43).setZ(0).divideScalar(scale);
  const to = place(mix(5.2, 4.5, stroke), mix(-2.6, -2.9, stroke)).sub(zero).applyAxisAngle(vec(0, 0, 1), head.angle).add(head.at);
  return { at: to, fore: mix(1.75, 2.35, stroke), paw: mix(2.2, 2.9, stroke), inward: mix(0.3, 0.05, stroke), share: smooth(0.12, 0.8, share) } satisfies Reach;
};

/** Down on the belly with the paws before the breast, as a loaf. */
const loaf = ({ seconds }: { seconds: number }): Move => (animal, legs, bones) => {
  const body = new Body(animal, legs, bones);
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 12) }, (t) => {
    const share = smooth(0.04, 0.2, t) * (1 - smooth(0.82, 0.98, t));
    const breath = 0.004 * Math.sin(t * Math.PI * 2 * Math.round(seconds * 0.8)) * share;
    const front: Step = { x: 0.15 * share, y: 0, tip: 0 };
    return body.poseOf({ ...REST, hip: [0, -0.026 * share + breath], pitch: 0, neck: 0, head: -0.06 * share, front: [front, front] }, t);
  });
};

export const HOPS: Readonly<Record<string, Move>> = {
  Idle: alive(look({ seconds: 7, neckRaise: 0.6 }), 7, { turn: 0.28, back: 0, sniff: 3 }),
  Hop: alive(leap(HOP), 1, { turn: 0.03, back: 0.25, sniff: 1 }),
  Run: alive(leap(RUN), 1, { turn: 0.02, back: 0.5, sniff: 1 }),
  Jump: alive(jump({ seconds: 1.5, high: 0.3 }), 1, { turn: 0.02, back: 0.4, sniff: 1 }),
  "Sit Up": alive(upright({ seconds: 6, pitch: 1.12, head: () => 0.12, reach: hanging }), 6, { turn: 0.15, back: 0, sniff: 2 }),
  Wash: alive(upright({ seconds: 6, pitch: 0.66, head: (t) => -0.62 - 0.15 * Math.cos(t * 9 * Math.PI * 2), reach: washing }), 6, { turn: 0.05, back: 0.15, sniff: 2 }),
  Alert: alive(look({ seconds: 6, neckRaise: 1 }), 6, { turn: 0.12, back: -0.08, sniff: 2 }),
  Lie: alive(loaf({ seconds: 8 }), 8, { turn: 0.1, back: 0.2, sniff: 1 }),
};
