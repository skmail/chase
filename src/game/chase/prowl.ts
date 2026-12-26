import { smooth } from '../world/noise.ts';
import { CHARGE, POUNCE } from './entrance-times.ts';

/** What the body of a creeping lion says while its legs only walk. */
export interface Prowl {
  /** 0 to 1: how much the walk goes through its body. */
  walks: number;
  /** Metres that it sinks to the ground. */
  sinks: number;
  /** Metres to the right by which its hips swing while it gets ready. */
  hips: number;
  /** Metres that it leans back over its hind feet, like a spring. */
  back: number;
  /** From 0 to 1 and back with each breath. */
  breath: number;
  /** How restless the end of its tail is, 0 to 1. */
  tense: number;
}

/** It holds still when a head comes up, and gathers itself before the pounce. */
const FROZEN = { from: -2.1, to: 1.5 } as const;
export function prowlAt(seconds: number, pace: number): Prowl {
  const frozen = smooth(FROZEN.from, FROZEN.from + 0.25, seconds) * smooth(FROZEN.to + 0.5, FROZEN.to, seconds);
  const gathers = smooth(1.5, 2.2, seconds) * smooth(POUNCE + 0.1, POUNCE - 0.12, seconds);
  // After the miss it lies low, eye to eye with the gazelle.
  const stares = smooth(POUNCE + 0.7, POUNCE + 1.4, seconds) * smooth(CHARGE + 0.3, CHARGE, seconds);
  return {
    walks: smooth(0, 0.035, pace) * (1 - frozen),
    sinks: 0.06 + 0.1 * frozen + 0.17 * gathers + 0.12 * stares,
    // Faster and faster, as every cat does before it jumps.
    hips: 0.042 * gathers * Math.sin(9 * (seconds - 1.5) + 3.2 * (seconds - 1.5) ** 2),
    back: 0.11 * smooth(2.45, POUNCE - 0.1, seconds) * smooth(POUNCE + 0.12, POUNCE - 0.08, seconds),
    // It holds its breath while the gazelle looks.
    breath: (0.5 + 0.5 * Math.sin(seconds * 2.3)) * (1 - 0.85 * frozen),
    tense: Math.max(0.25 * frozen, gathers, 0.7 * stares),
  };
}

/** Turns are radians to the left and to the right side down, places are metres. */
export interface Sway { hipYaw: number; hipRoll: number; hipSide: number; chestYaw: number; chestRoll: number; bow: number; high: number; ahead: number }
export const STILL: Readonly<Sway> = { hipYaw: 0, hipRoll: 0, hipSide: 0, chestYaw: 0, chestRoll: 0, bow: 0, high: 0, ahead: 0 };
const TURN = Math.PI * 2;

/** The weight goes from leg to leg: hips and shoulders lean over the foot that stands, one against the other, and a wave goes along the back. */
export function swayOf(phase: number, beats: { leftHind: number; leftFront: number }, { walks, sinks, hips, back, breath }: Prowl): Sway {
  const hind = (phase - beats.leftHind) * TURN;
  const front = (phase - beats.leftFront) * TURN;
  return {
    hipYaw: walks * 0.085 * Math.sin(hind) - hips * 1.9,
    hipRoll: walks * 0.085 * Math.cos(hind) - hips * 1.2,
    hipSide: walks * -0.035 * Math.cos(hind) + hips,
    chestYaw: walks * 0.075 * Math.sin(front),
    chestRoll: walks * 0.11 * Math.cos(front),
    bow: walks * 0.035 * Math.cos(2 * front + 0.6) + 0.018 * breath,
    high: -sinks + 0.008 * breath,
    ahead: -back,
  };
}
