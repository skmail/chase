import { BEGIN, CHARGE, POUNCE } from './entrance-times.ts';
import { smooth } from '../world/noise.ts';

/** A twig breaks below the paw of the lion, and the gazelle looks up. */
export const TWIG = -2.3;
/** While the gazelle looks, the lion hears and sees only it: beats of its heart in a second at the start and just before the pounce. */
export const HEART = { from: TWIG + 0.5, slow: 1.1, fast: 2.3 };
/** Beats a second, more in each second. */
const GROWS = (HEART.fast - HEART.slow) / (POUNCE - HEART.from);

/** Beats from the first one until a moment. */
export const beatsAt = (seconds: number): number => { const t = seconds - HEART.from; return HEART.slow * t + (GROWS * t * t) / 2; };
/** The second of beat k: the sum above the other way round. */
export const beatAt = (k: number): number => HEART.from + (Math.sqrt(HEART.slow ** 2 + 2 * GROWS * k) - HEART.slow) / GROWS;

/** How much the lion sees only the gazelle, 0 to 1. It closes with each beat, opens a little after it, and is gone when it leaps. */
export function tunnelAt(seconds: number): number {
  if (seconds < TWIG || seconds > POUNCE + 0.3) return 0;
  const beat = beatsAt(seconds);
  const since = beat - Math.floor(beat);
  const pulse = beat < 0 ? 0 : smooth(0, 0.14, since) * smooth(0.85, 0.14, since);
  return smooth(TWIG, POUNCE - 0.6, seconds) * smooth(POUNCE + 0.25, POUNCE, seconds) * (0.72 + 0.28 * pulse);
}
/** The leap tears the picture along: its edges fly past, 0 to 1. */
export const rushAt = (seconds: number): number => smooth(POUNCE - 0.05, POUNCE + 0.18, seconds) * smooth(POUNCE + 0.9, POUNCE + 0.35, seconds);
/** From the creeping lion to the full run, 0 to 1. While it creeps each leaf can be looked at, and in the run it is only a streak. */
export const hasteAt = (seconds: number): number => smooth(CHARGE, BEGIN + 1.5, seconds);
