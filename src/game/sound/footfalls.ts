import { LEGS, type Build, type LegName } from '../chase/build.ts';
import type { Leap } from '../chase/story.ts';
import { placeOf, type AnimalName } from '../chase/chase.ts';
import { Rhythm } from '../chase/rhythm.ts';

/** A foot that comes down. s: metres along the way. at: the second of the chase. */
export interface Footfall { leg: LegName; s: number; at: number; /** Metres that the leap before it was high, only for the first front foot after it. */ leapt: number }

/** Metres after a leap in which the first front foot ends it. */
const LANDING = 7;
/** Metres. A lower leap is only a longer stride. */
const HIGH = 0.25;
/** Seconds in which a stride is even. */
const PART = 1 / 60;
/** Seconds between two moments that are the same one. */
const SAME = 1e-6;
/** Metres in such a part: nothing runs faster. */
const FARTHEST = 1;
const parts = (from: number, to: number): number => Math.max(Math.ceil((to - from) / PART), 1);

/**
 * Knows when each foot will come down, before it does. The chase is a pure function of time, so a sound can be planned to the exact moment and
 * does not wait for a picture.
 */
export class Footfalls {
  private readonly rhythm: Rhythm;
  private readonly runsFrom: number;
  /** The place of the last leap that was landed. */
  private landed = 0;
  private readonly added: readonly Leap[];
  private readonly place: (seconds: number) => number;
  /** The second and the place up to which the steps are known: what the player does changes the place of a moment that is still to come. */
  private heard = { until: Number.NaN, s: 0 };

  /** `runsFrom`: metres of the way before which these feet do not run. `added` and `place`: the leaps of the player, and where the animal is at a second. */
  constructor(who: AnimalName, build: Build, { runsFrom = 0, added = [], place }: { runsFrom?: number; added?: Leap[]; place?: (seconds: number) => number } = {}) {
    this.place = place ?? ((seconds) => placeOf(who, seconds));
    this.runsFrom = runsFrom;
    this.added = added;
    this.rhythm = new Rhythm(who === 'gazelle' ? who : 'lion', build, added);
  }

  /** Gives each foot that comes down after `from` and until `to`, in seconds. */
  between(from: number, to: number, heard: (fall: Footfall) => void): void {
    // The stride is not even in a leap, so a long time goes in small parts.
    const count = parts(from, to);
    for (let k = 0; k < count; k++) this.within(from + ((to - from) * k) / count, from + ((to - from) * (k + 1)) / count, heard);
  }

  private within(from: number, to: number, heard: (fall: Footfall) => void): void {
    const { rhythm } = this;
    const start = Math.abs(this.heard.until - from) < SAME ? this.heard.s : this.place(from);
    const end = Math.max(this.place(to), start);
    this.heard = { until: to, s: end };
    // Out of the picture a hunter goes ahead to its next hiding place: nobody hears that.
    if (Math.abs(end - start) > FARTHEST * parts(from, to)) return;
    rhythm.at(end);
    const [before, after] = [rhythm.strides(start), rhythm.strides(end)];
    for (const leg of LEGS) {
      for (let number = rhythm.last(leg, before) + 1; number <= rhythm.last(leg, after); number++) {
        const { s, down } = rhythm.step(leg, number);
        if (s < this.runsFrom) continue;
        heard({ leg, s, at: from + ((to - from) * (down - before)) / (after - before), leapt: leg.endsWith('Front') ? this.endOfLeap(s) : 0 });
      }
    }
  }

  private endOfLeap(s: number): number {
    for (const leap of this.rhythm.leaps) {
      if (leap.high < HIGH || leap.s >= s || s - leap.s > LANDING || leap.s === this.landed) continue;
      this.landed = leap.s;
      return leap.high;
    }
    return 0;
  }

  /** The second in which the lion of the story strikes, between two moments, or null. */
  strikeBetween(from: number, to: number): number | null {
    const [start, end] = [this.place(from), this.place(to)];
    for (const leap of this.rhythm.leaps) {
      const s = leap.s - STRIKE;
      if (leap.lunge && s > start && s <= end && !this.added.includes(leap)) return from + ((to - from) * (s - start)) / (end - start);
    }
    return null;
  }
}
/** Metres before the middle of its lunge the lion opens its mouth. */
const STRIKE = 2.4;
