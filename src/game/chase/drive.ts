import { mix } from '../world/noise.ts';
import { sharesAt, type Shares } from '../world/worlds.ts';
import { SPEED } from './story.ts';

/** A place of the car behind the chase. `angle` in turns: 0 is right behind the lion, 0.25 would be level with it on the right, and below 0 is the left side. */
interface Station {
  /** Seconds in the round of the drive. */
  at: number;
  angle: number;
  /** Metres to the animal that it is about, and over the ground: always over the tops of the grass. */
  far: number;
  high: number;
  /** What it is about, and what it looks at: 0 is the lion, 1 the gazelle. `lookHigh` in metres. */
  about: number;
  look: number;
  lookHigh: number;
}

/** One round of the drive, like somebody who hunts them with a car: it always stays behind, hangs on to the lion, pulls out to one side, draws almost level, and falls back. */
const ROUND = 66;
const STATIONS: readonly Station[] = [
  { at: 0, angle: 0.03, far: 5.2, high: 2.35, about: 0, look: 0.55, lookHigh: 0.8 },
  { at: 7, angle: 0.085, far: 4.3, high: 2.0, about: 0, look: 0.45, lookHigh: 0.8 },
  { at: 15, angle: 0.16, far: 4.7, high: 1.9, about: 0.25, look: 0.5, lookHigh: 0.72 },
  { at: 23, angle: 0.08, far: 6.6, high: 2.9, about: 0, look: 0.5, lookHigh: 0.75 },
  { at: 30, angle: -0.03, far: 4.2, high: 2.1, about: 0, look: 0.5, lookHigh: 0.85 },
  { at: 38, angle: -0.15, far: 4.6, high: 1.9, about: 0.3, look: 0.5, lookHigh: 0.75 },
  { at: 46, angle: -0.11, far: 7.6, high: 3.6, about: 0.1, look: 0.5, lookHigh: 0.6 },
  { at: 54, angle: -0.05, far: 4.4, high: 2.0, about: 0, look: 0.55, lookHigh: 0.85 },
  { at: 60, angle: 0.01, far: 4.8, high: 2.2, about: 0, look: 0.55, lookHigh: 0.8 },
];
/** The numbers of a station that change on the way to the next one. */
type Number = Exclude<keyof Station, 'at'>;

function valueAt(index: number, key: Number): number {
  return STATIONS[index - Math.floor(index / STATIONS.length) * STATIONS.length][key];
}
function timeAt(index: number): number {
  const round = Math.floor(index / STATIONS.length);
  return STATIONS[index - round * STATIONS.length].at + round * ROUND;
}

/** The part of the time that the car holds a place before it goes to the next one. */
const HOLD = 0.28;

/** The value at a moment. Each move eases out of one place and into the next: speed and push both begin and end at nothing. */
export function glide(seconds: number, key: Number): number {
  const time = seconds - Math.floor(seconds / ROUND) * ROUND;
  let i = 0;
  while (timeAt(i + 1) <= time) i++;
  const t = Math.max(((time - timeAt(i)) / (timeAt(i + 1) - timeAt(i)) - HOLD) / (1 - HOLD), 0);
  const eased = t * t * t * (t * (t * 6 - 15) + 10);
  return valueAt(i, key) + (valueAt(i + 1, key) - valueAt(i, key)) * eased;
}

/** In the high golden grass it stays close behind them: from the side the stalks cover the legs. This is the share of each angle that is left. */
export const TIGHT = 0.35;
/** For a relay of the lions it goes so far back and up, and turns so many metres to the side of the fresh one. */
export const RELAY = { far: 4, high: 0.7, aside: 2.6 };
const shares: Shares = [0, 0, 0, 0, 0];

/** How far the picture is turned away from the way, as a slope to the right: a large form of the land lies where the camera looks. */
export function lookAside(seconds: number, golden: number): number {
  const angle = glide(seconds, 'angle') * mix(1, TIGHT, golden) * Math.PI * 2;
  const far = glide(seconds, 'far');
  return (-Math.sin(angle) * far) / (Math.cos(angle) * far + 3);
}

/** Metres that the car is beside the way at a place, when it has gone back for a relay of the lions. */
export function carAside(s: number): number {
  const seconds = s / SPEED;
  const [, golden] = sharesAt(s, shares);
  return Math.sin(glide(seconds, 'angle') * mix(1, TIGHT, golden) * Math.PI * 2) * (glide(seconds, 'far') + RELAY.far);
}

/** The car is so many metres behind the lion when the gap is normal, and it follows the cuts of the animals so far to the side. */
const BEHIND = 5;
const SWERVE = 4;

/** The strip beside the way that the car needs at a place, also when it goes back for a relay: no crown and no high plant stands in it. */
export function carLane(s: number): { from: number; to: number } {
  const out = carAside(s + BEHIND);
  const near = out * (1 - RELAY.far / (glide((s + BEHIND) / SPEED, 'far') + RELAY.far));
  return { from: Math.min(near, out) - SWERVE, to: Math.max(near, out) + SWERVE };
}
