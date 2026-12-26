import { smooth } from '../world/noise.ts';
import { POUNCE } from './entrance-times.ts';

/** What the face of the lion does. Angles in radians, positive to the right and up. All others go from 0 to 1. */
export interface Mood {
  blink: number;
  /** The lids come together to a narrow look. */
  squint: number;
  /** Where the eyes look, against the head. */
  aside: number;
  up: number;
  jaw: number;
  /** The corners of the mouth come up. */
  smile: number;
  /** The brow comes down to the eye. */
  brow: number;
  /** The nose opens with each breath. */
  flare: number;
  /** Each ear by itself: 1 turns its opening to the side. */
  earRight: number;
  earLeft: number;
  /** Both ears lie back. */
  flat: number;
}

/** From each moment on, the value goes to a new one and stays there. */
type Track = readonly (readonly [seconds: number, value: number])[];
function follow(track: Track, long: number, seconds: number): number {
  let value = track[0][1];
  for (let k = 1; k < track.length && seconds > track[k][0]; k++) value += (track[k][1] - track[k - 1][1]) * smooth(track[k][0], track[k][0] + long, seconds);
  return value;
}

/** Where the attention of the lion is. The eyes jump there and hold, and the head comes after them: that is what makes a look alive. */
const ASIDE: Track = [[-99, 0.05], [-7.9, 0.2], [-6.8, 0]];
const UP: Track = [[-99, -0.1], [-7.9, 0.09], [-6.8, 0]];
const EYES = 0.07;
const HEAD = { long: 0.75, late: 0.1, share: 0.8 };
const headAt = (track: Track, seconds: number): number => HEAD.share * follow(track, HEAD.long, seconds - HEAD.late);
export const headAside = (seconds: number): number => headAt(ASIDE, seconds);
export const headUp = (seconds: number): number => headAt(UP, seconds);

const BEHIND = 0.16;
/** How far the ends of the mane are behind the head while it turns. */
export const lateAside = (seconds: number): number => headAside(seconds) - headAside(seconds - BEHIND);
export const lateUp = (seconds: number): number => headUp(seconds - BEHIND) - headUp(seconds);

const SQUINT: Track = [[-99, 0.35], [-6.5, 0.45], [0.3, 0.15], [3.9, 0.5], [POUNCE - 0.3, 0.2]];
const EAR_RIGHT: Track = [[-99, 0.3], [-8.05, 1], [-6.7, 0], [1.7, 0.5], [2.6, 0]];
const EAR_LEFT: Track = [[-99, 0.5], [-7.3, 0.5], [-6.4, 0], [-1.5, 0.7], [-0.6, 0]];
const FLAT: Track = [[-99, 0.15], [0.3, 0], [3.7, 0.45], [POUNCE, 0.6]];
/** Its look is fixed and hungry, but not angry. */
const BROW: Track = [[-99, 0.3], [0.3, 0.1], [3.9, 0.5], [POUNCE, 0.2]];
/** Its lips part once when it smells the herd. */
const JAW: Track = [[-99, 0], [-5.1, 0.12], [-3.7, 0], [POUNCE - 0.2, 0.3]];
const BLINKS = [-4.9, -2.1] as const;

const blinkAt = (since: number): number => smooth(0, 0.08, since) * smooth(0.27, 0.11, since);
/** An ear twitches: a fly, or a sound. */
const twitch = (seconds: number, every: number, late: number): number => {
  const since = seconds + late - Math.floor((seconds + late) / every) * every;
  return Math.sin(Math.min(since / 0.32, 1) * Math.PI) * Math.sin(since * 34) * 0.5;
};

export const calmMood = (): Mood => ({ blink: 0, squint: 0, aside: 0, up: 0, jaw: 0, smile: 0, brow: 0, flare: 0, earRight: 0, earLeft: 0, flat: 0 });

/** The face of the lion at a moment. `runs`: how much it is in the chase already, `phase` of its stride, the metres to the gazelle, and how tired it is. */
export function setMood(mood: Mood, { seconds, runs, phase, gap, weary }: { seconds: number; runs: number; phase: number; gap: number; weary: number }): void {
  const breath = Math.sin(seconds * 2.3) * 0.5 + 0.5;
  // In a gallop each stride is one breath: the body presses the air out.
  const pant = Math.sin(phase * Math.PI * 2) * 0.5 + 0.5;
  const near = smooth(3.6, 1.6, gap);
  const still = 1 - runs;
  mood.blink = 0;
  for (const at of BLINKS) mood.blink = Math.max(mood.blink, blinkAt(seconds - at));
  const every = 5.3;
  mood.blink = Math.max(mood.blink, runs * blinkAt(seconds - Math.floor(seconds / every) * every - 2));
  // Small jumps of the eyes: they never stand completely still.
  const small = 0.025 * Math.sin(Math.floor(seconds * 1.7) * 12.9);
  mood.aside = still * (follow(ASIDE, EYES, seconds) - headAside(seconds)) + small;
  mood.up = still * (follow(UP, EYES, seconds) - headUp(seconds)) + small * 0.5;
  mood.squint = still * follow(SQUINT, 0.35, seconds) + runs * 0.35 * weary;
  mood.brow = still * follow(BROW, 0.4, seconds) + runs * (0.25 + 0.25 * near) * (1 - 0.6 * weary);
  mood.smile = runs * 0.35;
  mood.jaw = still * follow(JAW, 0.55, seconds) * (0.85 + 0.15 * breath) + runs * (0.1 + 0.12 * pant + 0.1 * near * (1 - weary)) + weary * (0.14 + 0.12 * pant);
  mood.flare = still * breath + runs * pant;
  mood.earRight = still * (follow(EAR_RIGHT, 0.22, seconds) + twitch(seconds, 6.1, 0.4)) + weary * 0.6;
  mood.earLeft = still * (follow(EAR_LEFT, 0.22, seconds) + twitch(seconds, 7.7, 3)) + weary * 0.6;
  mood.flat = still * follow(FLAT, 0.4, seconds) + runs * 0.4 * (1 - 0.3 * weary);
}
