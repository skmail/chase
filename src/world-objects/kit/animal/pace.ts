/** A step at the speed that a game wants, with feet that are true to it. */
import type { Gait } from "./moves.ts";

/** Metres a second, and the time of one full step. */
export interface Pace {
  speed?: number | undefined;
  seconds?: number | undefined;
}
/** For a higher speed animals take longer steps, and only a little quicker ones (Heglund and Taylor 1988). */
const QUICKER = 0.3;
/** A foot stands at least this part of the time. */
const LEAST = 0.1;

/**
 * Slower, the feet reach less far. Faster, they stand for a shorter time, because the reach is already what the legs allow, and when that is not
 * enough the steps are quicker.
 * `usual` is what the gait does without a wish, for this animal.
 */
export function atPace(gait: Gait, usual: { speed: number; seconds: number }, { speed = usual.speed, seconds }: Pace): { gait: Gait; seconds: number } {
  const wished = seconds ?? usual.seconds / (speed / usual.speed) ** QUICKER;
  // How much further the animal goes in one step.
  const longer = (speed * wished) / (usual.speed * usual.seconds);
  const reach = Math.min(longer, 1);
  const stands = (gait.stands * reach) / longer;
  const quicker = Math.max(LEAST / stands, 1);
  const grown = ([ahead, behind]: Gait["front"]) => [ahead * reach, behind * reach] as const;
  // A faster foot swings further, so that it comes down with the speed of the ground.
  return { gait: { ...gait, fling: gait.fling * Math.max(longer, 1), stands: stands * quicker, front: grown(gait.front), hind: grown(gait.hind) }, seconds: wished / quicker };
}
