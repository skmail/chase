import type { SoundPlace } from '../../engine/audio/audio-out.ts';
import { TWIG } from '../chase/heart.ts';
import { heightAt, wayX } from '../world/land.ts';
import type { TakeName } from './takes.ts';

/** A voice of the morning wood. before: seconds before the twig breaks. ahead: metres of the way in front of the gazelle. beside: metres from the way, to the right above 0. */
interface Voice { before: number; take: TakeName; ahead: number; beside: number; high: number; gain: number; near: number }
export interface MorningCall extends Pick<Voice, 'take' | 'gain' | 'near'> { at: number; place: SoundPlace }

const SONG = { ahead: -4, high: 7, near: 9 };
const BITE = { take: 'graze', high: 0.3, gain: 0.95, near: 9 } as const;
/**
 * While the lion creeps, the wood knows nothing: birds answer each other from side to side, a woodpecker works far away, and the herd tears off grass.
 * The last bird is over just before the twig breaks, so that the silence comes at once.
 */
const VOICES: readonly Voice[] = [
  { ...SONG, before: 7.3, take: 'robin', beside: -13, gain: 0.85 },
  { ...BITE, before: 6.1, ahead: 0, beside: 0 },
  { before: 5.5, take: 'woodpecker', ahead: 25, beside: 38, high: 11, gain: 1.5, near: 14 },
  { ...BITE, before: 5.2, ahead: 2, beside: -5 },
  { ...SONG, before: 4.5, take: 'songbird', beside: 16, gain: 0.7 },
  { ...BITE, before: 4, ahead: 1, beside: 4 },
  { before: 3.6, take: 'pigeon', ahead: 10, beside: -30, high: 13, gain: 0.75, near: 12 },
  { ...BITE, before: 2.9, ahead: 0, beside: 0 },
  { ...SONG, before: 2.5, take: 'robin', beside: 12, gain: 0.8 },
  { ...BITE, before: 1.9, ahead: 3, beside: -4 },
  { ...BITE, before: 0.8, ahead: 0, beside: 0 },
];

/** The voices between two seconds. `gazelle`: where it stands along the way. */
export function* morningBetween(from: number, until: number, gazelle: number): Generator<MorningCall> {
  for (const { before, take, ahead, beside, high, gain, near } of VOICES) {
    const at = TWIG - before;
    if (at <= from || at > until) continue;
    const s = gazelle + ahead;
    const x = wayX(s) + beside;
    yield { at, take, gain, near, place: { x, y: heightAt(x, s) + high, s } };
  }
}
