import { smooth } from '../world/noise.ts';
import { LEGS, type Build, type LegName } from './build.ts';
import { leapsOf, type Leap, type Who } from './story.ts';

/** One step: the way of the body when it is right over the foot, and the strides that are done when the foot comes down and goes up. */
export interface Step { s: number; down: number; up: number }

/** From 0 to 1 at an even speed, with soft ends of length `edge`. */
export function ramp(x: number, edge: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const top = 1 / (1 - edge);
  if (x < edge) return (top * x * x) / (2 * edge);
  if (x > 1 - edge) return 1 - (top * (1 - x) ** 2) / (2 * edge);
  return top * (x - edge / 2);
}

const EDGE = 0.9;
/** The metres of a leap that count as nothing for the stride: from 0 to 1 over the flight. */
function flown(leap: Leap, s: number): number {
  const wide = widthOf(leap);
  return ramp((s - leap.s) / wide + 0.5, EDGE / wide);
}
/** Metres in which a leap holds the stride. It must be longer than what it adds, or the stride would go back. */
export const widthOf = ({ extra }: Leap): number => extra * 1.04 + EDGE + 0.12;

/** A leap of the player: the metres that it may add, its height, and the metres in which the body gathers for it. */
const LEAP = { short: 1.7, long: 3.6, high: 0.44 };
const GATHERS = 1.3;

/**
 * The strides as a pure function of the way: each foot has fixed places on the ground, so it cannot slide, however the speed changes.
 * All leaps are in the flight of a stride, so the strides between two leaps become a little longer or shorter to fit.
 */
export class Rhythm {
  private readonly build: Build;
  private readonly who: Who;
  /** Leaps that the player added to those of the story, in the order of the way. */
  private readonly added: Leap[];
  private known = 0;
  private round = Number.NaN;
  leaps: Leap[] = [];
  /** The strides that are done at each leap. */
  private readonly done: number[] = [];
  private readonly steps: Record<LegName, Step[]> = { leftHind: [], rightHind: [], leftFront: [], rightFront: [] };

  constructor(who: Who, build: Build, added: Leap[] = []) {
    this.who = who;
    this.added = added;
    this.build = build;
  }

  /** Makes the leaps and steps around a place, when it comes into another round. */
  at(s: number): this {
    const round = Math.floor(s / 138);
    const newest = this.added.at(-1)?.s ?? 0;
    if (round === this.round && newest === this.known) return this;
    this.round = round;
    this.known = newest;
    this.leaps = [-2, -1, 0, 1].flatMap((k) => leapsOf(this.who, round + k));
    const [first, last] = [this.leaps[0].s, this.leaps[this.leaps.length - 1].s];
    this.leaps.push(...this.added.filter(({ s: at }) => at > first && at < last));
    this.leaps.sort((a, b) => a.s - b.s);
    const { leaps, done, build } = this;
    done.length = 0;
    done.push(build.flight);
    for (let i = 1; i < leaps.length; i++) done.push(done[i - 1] + Math.max(1, Math.round(this.metres(i - 1) / build.stride)));
    for (const leg of LEGS) this.steps[leg] = this.stepsOf(build.beats[leg], build.stance[leg.endsWith('Front') ? 'front' : 'hind']);
    return this;
  }

  /**
   * A leap that the player wants, in the next flight of the stride: all steps before it stay where they are, and it is as long as the strides up to
   * the next leap of the story need. Null if that one comes so soon that there is no room.
   */
  leapSoon(s: number, lunge: boolean): Leap | null {
    const { leaps, done, build: { stride, flight } } = this.at(s);
    let i = 0;
    while (i < leaps.length - 2 && s > leaps[i + 1].s) i++;
    const next = leaps[i + 1];
    let count = Math.max(Math.ceil(this.strides(s) - flight), 1);
    while (this.placeOf(count + flight) < s + GATHERS) count++;
    if (count + flight >= done[i + 1]) return null;
    const from = this.placeOf(count + flight);
    // It has landed from the last one.
    if (from - leaps[i].s < leaps[i].extra / 2 + stride * 0.9) return null;
    const room = next.s - next.extra / 2 - from;
    const strides = Math.round((room - (LEAP.short + LEAP.long) / 2) / stride);
    if (strides < 2) return null;
    const extra = Math.min(Math.max(room - strides * stride, LEAP.short), LEAP.long);
    return { s: from + extra / 2, extra, high: LEAP.high, lunge };
  }

  /** Metres of running between a leap and the next one. */
  private metres(i: number): number {
    const [a, b] = [this.leaps[i], this.leaps[i + 1]];
    return b.s - a.s - (a.extra + b.extra) / 2;
  }

  /** The strides that are done at a place. The rest after the comma is the phase. */
  strides(s: number): number {
    const { leaps } = this;
    let i = 0;
    while (i < leaps.length - 2 && s > leaps[i + 1].s) i++;
    return this.stridesAfter(i, s);
  }

  /** The same for a place that lies between leap `i` and the next one. */
  private stridesAfter(i: number, s: number): number {
    const { leaps, done } = this;
    const [a, b] = [leaps[i], leaps[i + 1]];
    const run = s - a.s - a.extra * (flown(a, s) - 0.5) - b.extra * flown(b, s);
    return done[i] + (run / this.metres(i)) * (done[i + 1] - done[i]);
  }

  private placeOf(strides: number): number {
    const { leaps, done } = this;
    let i = 0;
    while (done[i + 1] < strides) i++;
    let [low, high] = [leaps[i].s, leaps[i + 1].s];
    // 24 halves of at most 200 m: a hundredth of a millimetre.
    for (let round = 0; round < 24; round++) {
      const middle = (low + high) / 2;
      if (this.stridesAfter(i, middle) < strides) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  private stepsOf(beat: number, stance: number): Step[] {
    const { done } = this;
    const steps: Step[] = [];
    for (let k = 1; k + beat < done[done.length - 1]; k++) {
      const s = this.placeOf(k + beat);
      steps.push({ s, down: this.strides(s - stance), up: this.strides(s + stance) });
    }
    return steps;
  }

  /** The number of the step of a leg that comes last before a place: the foot stands on it, or left it. */
  last(leg: LegName, strides: number): number {
    const steps = this.steps[leg];
    let [low, high] = [0, steps.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (steps[middle].down <= strides) low = middle;
      else high = middle - 1;
    }
    return low;
  }
  step(leg: LegName, number: number): Step { return this.steps[leg][number]; }

  /** Metres that the leaps lift the body. */
  high(s: number): number {
    let sum = 0;
    for (const leap of this.leaps) {
      const x = (s - leap.s) / (widthOf(leap) / 2 + 0.6);
      if (x > -1 && x < 1) sum += leap.high * (1 - x * x) ** 2;
    }
    return sum;
  }

  /** How far a pair of feet folds up in a high leap, 0 to 1: the front feet while it rises, the hind feet while it comes down. */
  tuck(kind: 'front' | 'hind', s: number): number {
    for (const leap of this.leaps) {
      const x = (s - leap.s) / (widthOf(leap) / 2);
      if (Math.abs(x) >= 1) continue;
      const own = kind === 'front' ? (x + 0.3) / 0.7 : (x - 0.12) / 0.86;
      return Math.abs(own) < 1 ? (1 - own * own) ** 2 * smooth(0.1, 0.45, leap.high) : 0;
    }
    return 0;
  }

  /** How strongly the lion stretches out its paw, 0 to 1. */
  lunge(s: number): number {
    for (const leap of this.leaps) {
      if (!leap.lunge || Math.abs(s - leap.s) > 5) continue;
      return smooth(-2.8, -1, s - leap.s) * smooth(1.55, 0.3, s - leap.s);
    }
    return 0;
  }
}
