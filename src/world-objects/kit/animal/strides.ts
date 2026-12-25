/**
 * The gaits of any four-legged animal, calculated from its legs and its weight. Animals of all sizes walk in the same way when
 * their speed goes with the root of the leg length (Alexander and Jayes 1983), so a mouse trips and a giraffe swings.
 */
import { foldedTo, type Gait, gait, graze, look } from "./moves.ts";
import { clamp, mix, smooth } from "./numbers.ts";
import { rest } from "./rests.ts";
import type { Animal, Leg, Move } from "./species.ts";

/** What the body says about its way to move. */
interface Gauge {
  /** From the ground to the hip, in metres and in parts of the height. */
  leg: number;
  part: number;
  /** Leg length against the distance between shoulder and hip. */
  tall: number;
  /** So far a foot can go over the ground until the leg is straight, when the body does not sink further than the leg can fold. */
  room: number;
  /** How much shorter the leg gets when it folds, in parts of the height. */
  folds: number;
  /** 0 is a deer, 1 an elephant. */
  heavy: number;
  /** 1 has paws and a back that bends. */
  soft: number;
}

function builtOf({ scale, drop, build }: Animal, legs: readonly Leg[]): Gauge {
  const [front, , hind] = legs as readonly [Leg, Leg, Leg];
  const part = (front.joints[0].y + hind.joints[0].y) / 2 / scale - drop;
  const thin = Math.min(...front.sections.filter(({ along }) => along > 1 && along < 2).map(({ half }) => half)) / scale;
  const long = Math.abs(front.joints[0].x - hind.joints[0].x) / scale;
  const rooms = [front, hind].map(({ lengths: [a, b] }) => 1.7 * Math.sqrt(Math.max((a + b) ** 2 - foldedTo([a, b]) ** 2, 0)));
  const folds = Math.min(...[front, hind].map(({ lengths }) => lengths[0] + lengths[1] - foldedTo(lengths)));
  return {
    leg: part * scale, part, tall: part / long, room: Math.min(...rooms) / part, folds,
    heavy: clamp(smooth(0.05, 0.13, thin / part) * 0.75 + smooth(1.2, 2.6, build.height) * 0.35 - 0.1 + build.belly * 0.12),
    soft: front.shape.foot.kind === "paw" ? 1 : 0,
  };
}

interface Kind {
  /** Speed against the root of leg length and gravity: 1 is where a walk must end. */
  froude: number;
  stands: number;
  /** How far a foot goes over the ground while it stands, at most, in parts of the leg. */
  most: number;
}
/** Seconds of a step and the way of a standing foot, in parts of the leg length. */
function strideOf({ leg, room }: Gauge, { froude, stands, most }: Kind): { seconds: number; way: number } {
  const speed = Math.sqrt(froude * 9.81 * leg);
  const seconds = (2.4 * froude ** 0.34 * leg) / speed;
  return { seconds, way: Math.min((speed * seconds * stands) / leg, most, room) };
}
/** Half before the hip and half behind it. The front legs reach out further, the hind legs push longer. */
const reaches = (way: number, part: number, ahead: number) => [way * part * ahead, way * part * (1 - ahead)] as const;

type Plan = (built: Gauge) => Gait;
const walk: Plan = (built) => {
  const { part, leg, tall, heavy, soft } = built;
  const { seconds, way } = strideOf(built, { froude: mix(0.17, 0.11, heavy), stands: 0.64, most: mix(0.72, 0.5, heavy) });
  // Long legs under a short body go nearly in pairs of one side, or the feet hit each other.
  const lag = mix(0.25, 0.13, smooth(1.05, 1.7, tall));
  return {
    seconds: seconds * mix(1, 1.12, heavy), height: leg, stands: mix(0.63, 0.7, heavy), lands: [lag, lag + 0.5, 0, 0.5],
    front: reaches(way, part, 0.52), hind: reaches(way, part, 0.54), fling: 0.85,
    lift: [mix(mix(0.05, 0.075, soft), 0.05, heavy), mix(mix(0.035, 0.05, soft), 0.035, heavy)], tip: [mix(1.2, 0.5, heavy), mix(0.85, 0.4, heavy)],
    beats: 2, bounce: 0.003 * (1 - heavy), lowest: [lag - 0.19, 0.31], swing: [mix(0.72, 0.6, soft), mix(0.95, 0.8, soft)], neck: [0.25, 0.68, mix(0.022, 0.01, soft)], tail: 0.07,
  };
};
const trot: Plan = (built) => {
  const { part, leg, heavy, soft } = built;
  const { seconds, way } = strideOf(built, { froude: 0.95, stands: 0.43, most: mix(0.66, 0.52, heavy) });
  return {
    seconds: seconds * mix(0.92, 1.05, heavy), height: leg, stands: 0.43, lands: [0.5, 0, 0, 0.5],
    front: reaches(way, part, 0.51), hind: reaches(way, part, 0.52), fling: 0.88,
    lift: [mix(0.11, 0.06, heavy), mix(0.08, 0.045, heavy)], tip: [mix(1.5, 0.7, heavy), mix(1.1, 0.6, heavy)],
    beats: 2, bounce: 0.014 * (1 - heavy * 0.7), lowest: [0.21, 0.21], swing: [mix(0.72, 0.6, soft), mix(0.95, 0.85, soft)], neck: [0.35, 0.78, 0.008], tail: mix(0.3, 0.12, soft),
  };
};
/** Heavy animals never leave the ground: they walk faster and faster. Light ones gallop, and those with a soft back fold it. */
const run: Plan = (built) => {
  const { part, leg, heavy, soft } = built;
  if (heavy > 0.62) return { ...walk(built), seconds: 0.62 * Math.sqrt(leg) * 0.95, stands: 0.52, lift: [0.07, 0.05], neck: [0.4, 0.6, 0.015] };
  const { seconds, way } = strideOf(built, { froude: 3.4, stands: 0.27, most: mix(0.82, 0.6, heavy) });
  return {
    seconds: seconds * 0.92, height: leg, stands: 0.27, lands: soft > 0.5 ? [0.47, 0.34, 0, 0.11] : [0.27, 0.46, 0, 0.14],
    front: reaches(way, part, 0.5), hind: reaches(way, part, 0.54), fling: mix(1.3, 0.8, soft),
    lift: [mix(0.2, 0.1, heavy), mix(0.15, 0.08, heavy)], tip: [1.6, 1.25],
    beats: 1, bounce: mix(0.05, 0.02, heavy), lowest: soft > 0.5 ? [0.52, 0.18] : [0.44, 0.24], swing: [mix(1.05, 0.75, soft), mix(1.1, 0.85, soft)], neck: [0.7, 0.55, 0.045], tail: mix(0.8, 0.5, soft),
    flex: [mix(0.05, 0.17, soft) * (1 - heavy), 0.98],
  };
};
/** Both hind feet together, then both front feet: a hare, a marten, a deer over a bush. */
const bound: Plan = (built) => {
  const own = run(built);
  const { leg, part, soft, heavy } = built;
  if (heavy > 0.62) return own;
  const { seconds, way } = strideOf(built, { froude: 2.6, stands: 0.26, most: 0.72 });
  return { ...own, seconds: seconds * 1.05, height: leg, stands: 0.26, lands: [0.5, 0.46, 0, 0.03], front: reaches(way, part, 0.5), hind: reaches(way, part, 0.55), bounce: 0.06, lowest: [0.62, 0.14], flex: [mix(0.08, 0.2, soft), 0.98] };
};

/** Works for any table and any setting: everything is worked out from the finished legs. */
const strides = (plan: Plan): Move => (animal, legs, bones) => {
  const built = builtOf(animal, legs);
  const { legLength } = animal.build;
  // `gait` lets the reach grow with the legs, and the reach here is already that of these legs.
  const own = plan({ ...built, part: built.part / legLength });
  // The kit makes the steps of a larger animal slower. Here that is done already.
  return gait({ ...own, roll: 0.6 * smooth(0.03, 0.13, built.folds), height: animal.build.height * legLength })(animal, legs, bones);
};

/** All movements that suit the feet and the food: `eats` is what it looks for, grass or meat. */
export function movesOf({ eats, soft }: { eats: "grass" | "meat"; soft: boolean }): Readonly<Record<string, Move>> {
  return {
    Walk: strides(walk), Trot: strides(trot), Run: strides(run), Bound: strides(bound),
    ...(eats === "grass" && { Graze: graze({ seconds: 11, bites: 12 }) }),
    "Look around": look({ seconds: 8, neckRaise: 0.8, ...(soft && { wag: 0.1 }) }),
    ...(soft && { Sit: rest({ seconds: 6, pitch: 0.62, sink: 0.05, thigh: 0.78, flat: 0 }), Lie: rest({ seconds: 8, pitch: 0, sink: -0.005, thigh: 0.34, flat: 1 }) }),
  };
}
