import type { SoundPlace } from '../../engine/audio/audio-out.ts';
import { SPEED } from '../chase/story.ts';
import { homesNear } from '../life/family.ts';
import { GROUP_STEP, groupOf } from '../life/herds.ts';
import type { SpeciesId } from '../life/kinds.ts';
import { breaksOutAt, LANE, PACE, PLANS, RUN, runAfter, stampedesIn } from '../life/stampede.ts';
import { heightAt, wayX } from '../world/land.ts';
import { hash } from '../world/noise.ts';
import type { TakeName } from './takes.ts';

/** How a kind of animal calls. rate: a small one is higher, a large one lower. */
interface Voice { take: TakeName; gain: number; rate: number }
/** A call of one animal: its second of the chase, and its place. near: metres up to which it is loudest. */
export interface Call extends Voice { at: number; place: SoundPlace; near: number }

const DEER: Voice = { take: 'bark', gain: 1.7, rate: 1 };
const ZEBRA: Voice = { take: 'bray', gain: 1.6, rate: 0.95 };
const VOICES: Partial<Record<SpeciesId, Voice>> = {
  stag: { ...DEER, rate: 0.8 }, hind: DEER, fallow: { ...DEER, rate: 1.12 }, fawn: { take: 'bleat', gain: 1.4, rate: 1 },
  zebra: ZEBRA, 'zebra-foal': { ...ZEBRA, gain: 1.1, rate: 1.3 },
  crow: { take: 'caw', gain: 0.8, rate: 0.9 }, duck: { take: 'quack', gain: 1.1, rate: 1 }, heron: { take: 'quack', gain: 1.2, rate: 0.55 },
};
/** Horses and deer blow through the nose much more often than they call. */
const BLOWS: Voice = { take: 'nicker', gain: 1.3, rate: 1 };
/** How likely the first animal of a group that warns calls, and a second one that answers it. */
const ALARM = [{ after: -0.4, chance: 1 }, { after: 1.1, chance: 0.5 }] as const;
/** The voices of a herd that runs beside the chase: how many, the seconds between them, and the part of them that is a real call. */
const HERD = { voices: 7, apart: 1.8, varies: 1.6, calls: 0.35 } as const;
/** Places before and after a group in which no other group warns: most flee without a voice, or the same call comes again and again. */
const ALONE = 2;
/** The part of the warnings of a deer that are only a snort. */
const SNORTS = 0.4;

const luckOf = (cell: number): number => hash(cell, 5, 113);
function warns(cell: number): boolean {
  for (let away = 1; away <= ALONE; away++) if (luckOf(cell - away) < luckOf(cell) || luckOf(cell + away) < luckOf(cell)) return false;
  return true;
}
const NEAR = 8;

const placeAt = (s: number, d: number, high: number): SoundPlace => ({ x: wayX(s) + d, y: heightAt(wayX(s) + d, s) + high, s });

/** Each group that flees, wherever the chase is near. */
function* alarms(near: number): Generator<Call> {
  for (let cell = Math.floor(near / GROUP_STEP) - 2; cell <= near / GROUP_STEP + 3; cell++) {
    const group = groupOf(cell);
    if (!group || !warns(cell)) continue;
    const { who } = group.band;
    for (const [k, { after, chance }] of ALARM.entries()) {
      const own = VOICES[who[Math.floor(hash(k, cell, 79) * who.length)][0]];
      const voice = own?.take === 'bark' && hash(k, cell, 71) < SNORTS ? BLOWS : own;
      if (!voice || hash(k, cell, 73) > chance) continue;
      const at = group.fleeS / SPEED + after + hash(k, cell, 83) * 0.6;
      yield { ...voice, at, near: NEAR, gain: voice.gain * (0.6 + 0.4 * hash(k, cell, 87)), rate: voice.rate * (0.92 + 0.16 * hash(k, cell, 91)), place: placeAt(group.s + Math.max(after, 0) * 7 + (hash(k, cell, 89) - 0.5) * 8, group.d, 1.2) };
    }
  }
}

function* herds(near: number): Generator<Call> {
  for (const herd of stampedesIn(near - RUN, near + LANE.long + 40)) {
    const { who } = PLANS[herd.number % PLANS.length];
    for (let k = 0; k < HERD.voices; k++) {
      const luck = hash(k, herd.number, 73);
      const voice = luck > HERD.calls ? BLOWS : VOICES[who[luck < HERD.calls * 0.25 ? who.length - 1 : 0][0]];
      if (!voice) continue;
      const since = k * HERD.apart + hash(k, herd.number, 97) * HERD.varies;
      // Some are at our side, and others far in front of the herd or on its other edge.
      const s = herd.s + runAfter(since, PACE) + hash(k, herd.number, 101) * LANE.long;
      const d = herd.side * (LANE.near + (LANE.far - LANE.near) * hash(k, herd.number, 103));
      yield { ...voice, at: breaksOutAt(herd) + since, near: NEAR, gain: voice.gain * (0.55 + 0.45 * hash(k, herd.number, 107)), rate: voice.rate * (0.9 + 0.2 * hash(k, herd.number, 109)), place: placeAt(s, d, 1.3) };
    }
  }
}

/**
 * The elephants at the lake talk in deep rumbles, and never trumpet. The mother is heard first, still far away. The bull lifts his trunk and greets the
 * chase, the calf answers with a small voice, and its mother calms it. before: seconds before the chase is beside the bull. dry: metres from the water.
 */
const FAMILY: readonly (Voice & { before: number; after: number; dry: number; high: number })[] = [
  { before: 8.4, take: 'rumble', gain: 1.2, rate: 0.95, after: -2.5, dry: 6, high: 2 },
  { before: 5.8, take: 'rumble', gain: 1.2, rate: 0.8, after: 0, dry: -0.6, high: 2.4 },
  { before: 3.7, take: 'trunk', gain: 0.75, rate: 0.85, after: 0, dry: -0.6, high: 3.2 },
  { before: 2.2, take: 'rumble', gain: 0.55, rate: 1.45, after: -6.5, dry: 1.5, high: 1 },
  { before: 0.8, take: 'rumble', gain: 0.6, rate: 0.98, after: -4, dry: 3, high: 2 },
  { before: -0.7, take: 'trunk', gain: 0.4, rate: 1.3, after: -7, dry: 0, high: 0.6 },
];
/** Metres up to which so large an animal is loudest. */
const LARGE = 14;

function* elephants(near: number): Generator<Call> {
  for (const { s, shore, side } of homesNear(near)) for (const { before, take, gain, rate, after, dry, high } of FAMILY) {
    yield { take, gain, rate, at: s / SPEED - before, near: LARGE, place: placeAt(s + after, side * (shore - dry), high) };
  }
}

/** All calls of the animals beside the way between two seconds of the clock of the chase, which is at `near` metres. */
export function* callsBetween(near: number, from: number, until: number): Generator<Call> {
  for (const call of alarms(near)) if (call.at > from && call.at <= until) yield call;
  for (const call of herds(near)) if (call.at > from && call.at <= until) yield call;
  for (const call of elephants(near)) if (call.at > from && call.at <= until) yield call;
}
