import type { SoundPlace } from '../../engine/audio/audio-out.ts';
import { flyAt, flybysNear, type Flyby } from '../life/flyby.ts';
import type { SpeciesId } from '../life/kinds.ts';
import { hash } from '../world/noise.ts';
import type { TakeName } from './takes.ts';

/** A sound that flies: its place goes with the bird until its end. at: its second of the chase. */
export interface Flight { take: TakeName; at: number; gain: number; near: number; rate: number; place: SoundPlace }
interface Flying { flyby: Flyby; bird: number; until: number; place: SoundPlace }

/** Birds of a flock that are heard one by one: the first one and those at both ends of its wedge. */
const HEARD = [0, 3, 4] as const;
/** Seconds before and after the meeting in which the wings are heard, and between two sounds of one bird. */
const WINGS = { from: -3.4, to: 4.2, each: 0.95, gain: 0.5, near: 5 } as const;
const BEATS: Partial<Record<SpeciesId, number>> = { crow: 0.86, duck: 1.12 };
/** One calls when it sees the lion below it, and another one answers when they are ahead. */
const CALLS = [{ after: -0.7, bird: 0, gain: 0.5 }, { after: 1.9, bird: 3, gain: 0.45 }] as const;
const VOICES: Partial<Record<SpeciesId, TakeName>> = { crow: 'caw', duck: 'quack' };
/** Metres of the way around the chase in which a flock can be heard. */
const FAR = 90;
/** Seconds that a sound lives at most. */
const LIVES = 1.6;

/** The flocks that come from behind, over the head of the watcher. */
export class Flights {
  private flying: Flying[] = [];

  /** Each picture: all sounds that fly go on. */
  move(seconds: number): void {
    for (const { flyby, bird, place } of this.flying) flyAt(flyby, bird, seconds, place);
    if (this.flying.length > 0 && this.flying[0].until < seconds) this.flying = this.flying.filter(({ until }) => until >= seconds);
  }

  /** What begins between two seconds of the chase, which is at `s` metres. */
  * between(s: number, from: number, until: number): Generator<Flight> {
    for (const flyby of flybysNear(s, FAR)) {
      const { cell, id, meets } = flyby;
      for (const bird of HEARD) for (let k = Math.max(Math.ceil((from - meets - WINGS.to) / WINGS.each), 0); k * WINGS.each < WINGS.to - WINGS.from; k++) {
        const at = meets + WINGS.from + (k + 0.7 * hash(k * 5 + bird, cell, 173)) * WINGS.each;
        if (at > from && at <= until) yield { take: 'wings', at, gain: WINGS.gain, near: WINGS.near, rate: (BEATS[id] ?? 1) * (0.94 + 0.12 * hash(bird, cell, 179)), place: this.follow(flyby, bird, at) };
      }
      for (const { after, bird, gain } of CALLS) {
        const at = meets + after + 0.5 * hash(bird, cell, 181);
        if (at > from && at <= until) yield { take: VOICES[id]!, at, gain, near: 7, rate: 0.92 + 0.14 * hash(bird, cell, 191), place: this.follow(flyby, bird, at) };
      }
    }
  }

  private follow(flyby: Flyby, bird: number, at: number): SoundPlace {
    const place = { x: 0, y: 0, s: 0 };
    flyAt(flyby, bird, at, place);
    this.flying.push({ flyby, bird, until: at + LIVES, place });
    return place;
  }
}
