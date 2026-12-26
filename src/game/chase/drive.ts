import { hash, mix } from '../world/noise.ts';
import { sharesAt, type Shares } from '../world/worlds.ts';
import { SPEED } from './story.ts';

/** A view from behind the chase. `angle` in turns: 0 is right behind the lion. It is never more than about 16 degrees: from the side there is only a flank and empty ground. */
interface Shot {
  angle: number;
  /** Metres to the animal that it is about, and over the ground: always over the tops of the grass. */
  far: number;
  high: number;
  /** What it is about: 0 is the lion, 1 the gazelle. */
  about: number;
  /** The middle between the two is so much below the middle of the picture, as a part of half its height: what lies ahead gets this room. */
  ahead: number;
  /** The angle of the lens from the lower to the upper edge, in radians. */
  fov: number;
}

/** What the views show: they differ in height, in distance and in what lies ahead, and not in the side. */
const SHOTS: readonly Shot[] = [
  // Over the shoulder of the lion.
  { angle: 0.034, far: 4.6, high: 2.3, about: 0, ahead: 0.1, fov: 0.72 },
  // High up: the way of the gazelle through the land.
  { angle: 0.014, far: 8.6, high: 5, about: 0.1, ahead: 0, fov: 0.7 },
  // Close above the mane through a wide lens: the ground flies past, and the gazelle is right in front.
  { angle: 0.02, far: 3.9, high: 2.55, about: 0, ahead: 0.12, fov: 0.9 },
  // Far back through a long lens: the hills come near and stand large over the two.
  { angle: 0.02, far: 12, high: 2.9, about: 0, ahead: 0.2, fov: 0.4 },
  // A little to one side, so that the gap between the two is seen.
  { angle: 0.044, far: 6, high: 2.5, about: 0.2, ahead: 0.08, fov: 0.62 },
  // The follow of a car.
  { angle: 0.022, far: 6, high: 2.9, about: 0, ahead: 0.12, fov: 0.68 },
];

/** Seconds of a view with the move into the next one, as a mean, and how much earlier or later a move begins. */
const LASTS = 8;
const UNEVEN = 2.4;
const timeAt = (index: number): number => index * LASTS + (hash(index, 1, 71) - 0.5) * UNEVEN;

/** The views of a round in an order of its own: all of them come once before one comes again. */
const orders = new Map<number, number[]>();
function orderOf(round: number): number[] {
  const known = orders.get(round);
  if (known) return known;
  const order = SHOTS.map((_, k) => k);
  for (let k = order.length - 1; k > 0; k--) {
    const other = Math.floor(hash(round, k, 73) * (k + 1));
    [order[k], order[other]] = [order[other], order[k]];
  }
  orders.set(round, order);
  return order;
}
function shotAt(index: number): Shot {
  const count = SHOTS.length;
  const round = Math.floor(index / count);
  const order = orderOf(round);
  const k = index - round * count;
  // Never the same view twice in a row, where one round goes over into the next.
  const again = k < 2 && order[0] === orderOf(round - 1)[count - 1];
  return SHOTS[order[again ? 1 - k : k]];
}

/** The value of a view, a little different each time. */
function valueAt(index: number, key: keyof Shot): number {
  const value = shotAt(index)[key];
  if (key === 'angle') return value * (hash(index, 4, 71) < 0.5 ? -1 : 1) * mix(0.7, 1, hash(index, 5, 71));
  return key === 'far' ? value * mix(0.94, 1.1, hash(index, 6, 71)) : value;
}

/** The part of the time that the car holds a view before it goes to the next one. */
const HOLD = 0.28;

/** The value at a moment. Each move eases out of one view and into the next: speed and push both begin and end at nothing. */
export function glide(seconds: number, key: keyof Shot): number {
  let i = Math.floor(seconds / LASTS) - 1;
  while (timeAt(i + 1) <= seconds) i++;
  const t = Math.max(((seconds - timeAt(i)) / (timeAt(i + 1) - timeAt(i)) - HOLD) / (1 - HOLD), 0);
  return mix(valueAt(i, key), valueAt(i + 1, key), t * t * t * (t * (t * 6 - 15) + 10));
}

/** In the high golden grass it stays close behind them: from the side the stalks cover the legs. This is the share of each angle that is left. */
export const TIGHT = 0.35;
/** For a relay of the lions it goes so far back and up, opens its lens by so many radians, and shows so many metres more to each side for each metre ahead: the fresh one comes from one side, the tired one leaves to the other, and the gazelle runs between them. */
export const RELAY = { far: 4, high: 0.7, fov: 0.28, aside: 0.24 };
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
