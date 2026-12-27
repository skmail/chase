import { BEGIN, CHARGE, POUNCE } from './entrance-times.ts';
import { smooth } from '../world/noise.ts';

/** A twig breaks below the paw of the lion, and the gazelle looks up. */
export const TWIG = 0;
/** While the gazelle looks, the lion hears and sees only it: beats of its heart in a second at the start and just before the pounce. */
export const HEART = { from: TWIG + 0.5, slow: 1.1, fast: 2.3 };
/** Beats a second, more in each second. */
const GROWS = (HEART.fast - HEART.slow) / (POUNCE - HEART.from);

/** Beats from the first one until a moment. */
export const beatsAt = (seconds: number): number => { const t = seconds - HEART.from; return HEART.slow * t + (GROWS * t * t) / 2; };
/** The second of beat k: the sum above the other way round. */
export const beatAt = (k: number): number => HEART.from + (Math.sqrt(HEART.slow ** 2 + 2 * GROWS * k) - HEART.slow) / GROWS;

/** Seconds from the first beat of the heart to its second, softer one. */
export const SECOND_BEAT = 0.24;
/** One beat of the eye: it is on the prey in the moment when the beat is heard, and lets go slowly like a muscle. */
const PULSE = { grips: 0.1, lets: 0.22, second: 0.6 };
const squeeze = (since: number): number => (since > 0 ? 1 / (1 + (since / PULSE.lets) ** 3) : smooth(-PULSE.grips, 0, since));
/** How much the lion sees only the gazelle between two beats, and at a beat: at the first one and just before the pounce. */
const HELD = { rest: [0.05, 0.4], beat: [0.6, 1] } as const;

/** How much the lion sees only the gazelle, 0 to 1. Its eye grips with both beats of the heart, lets go again, and holds more each time. The leap ends it. */
export function tunnelAt(seconds: number): number {
  if (seconds < TWIG || seconds > POUNCE + 0.3) return 0;
  const beat = Math.floor(beatsAt(Math.max(seconds, HEART.from)));
  let pulse = 0;
  for (let k = Math.max(beat - 1, 0); k <= beat + 1; k++) {
    const at = beatAt(k);
    if (at < POUNCE) pulse = Math.max(pulse, squeeze(seconds - at), PULSE.second * squeeze(seconds - at - SECOND_BEAT));
  }
  const grown = smooth(TWIG, POUNCE - 0.6, seconds);
  const [rest, most] = [HELD.rest, HELD.beat].map(([first, last]) => first + (last - first) * grown);
  return smooth(TWIG, HEART.from, seconds) * smooth(POUNCE + 0.2, POUNCE, seconds) * (rest + (most - rest) * pulse);
}
/** The leap tears the picture along: its edges fly past, 0 to 1. */
export const rushAt = (seconds: number): number => smooth(POUNCE - 0.05, POUNCE + 0.18, seconds) * smooth(POUNCE + 0.9, POUNCE + 0.35, seconds);
/** From the creeping lion to the full run, 0 to 1. While it creeps each leaf can be looked at, and in the run it is only a streak. */
export const hasteAt = (seconds: number): number => smooth(CHARGE, BEGIN + 1.5, seconds);
