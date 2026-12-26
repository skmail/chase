import { hash, mix, smooth } from '../world/noise.ts';
import { GAZELLE, LION } from './build.ts';
import { hasPerch, PERCH_OUT, SIDE } from '../world/perches.ts';
import { obstacleOf, sideOf, type Obstacle } from '../world/obstacles.ts';

/** Metres each second of the chase: a hunt at full speed. */
export const SPEED = 12;

/** A flight that is longer and higher than that of a normal stride. `s` is its middle, `extra` the metres that it adds to the stride. */
export interface Leap { s: number; extra: number; high: number; lunge: boolean }

/**
 * The story of one round, between two obstacles, in metres of the way before the obstacle: the lion comes near, the gazelle looks back, the lion lunges
 * and misses, the gazelle cuts to the side, leaps over the obstacle, and is away again.
 */
const LUNGE = 27;
const GLANCE = { from: 56, to: 40 };
/** The lion is heavier: it cuts later, slower, and comes too far to the outside. */
const CUTS = { gazelle: { from: 24, to: 11 }, lion: { from: 22, to: 5.5 } } as const;
/** Free metres after an obstacle, and before the next story begins. */
const REST = 24;
/** Metres from the nose to the rump: at so many metres before (-) or after an obstacle. */
const GAPS = [[-60, 2.5], [-42, 1.25], [-LUNGE, 0.42], [-13, 2.2], [0, 3.6], [20, 6.4], [30, 6.2]] as const;

/** The lion comes from between the trees at the start: metres to the side of where it will run. */
export const FROM_TREES = -6.2;
export function sneakAt(s: number): number {
  if (s < 0 || s > 92) return 0;
  // It goes from trunk to trunk: around one on the left, one on the right, and one on the left again.
  const weaves = 0.8 * Math.sin(((s - 52) / 9) * Math.PI * 2) * smooth(49.5, 53, s) * smooth(69, 64, s);
  return FROM_TREES * smooth(92, 60, s) + weaves;
}
/** The trunks that it uses as cover, and ferns that it goes through. */
export const COVER: readonly { id: string; s: number; d: number; size: number }[] = [
  { id: 'forest-oak', s: 54.3, d: -8.75, size: 0.85 }, { id: 'forest-oak', s: 58.6, d: -5.35, size: 0.8 }, { id: 'forest-oak', s: 63.4, d: -8.7, size: 0.95 },
  { id: 'fern', s: 53.6, d: -4.9, size: 1 }, { id: 'fern', s: 55.6, d: -6.6, size: 0.9 }, { id: 'fern', s: 60.2, d: -5.5, size: 1.05 }, { id: 'fern', s: 61.6, d: -7.6, size: 1.1 }, { id: 'fern', s: 65.2, d: -4.6, size: 1 }, { id: 'fern', s: 67.4, d: -6.3, size: 0.9 },
];

export type Who = keyof typeof CUTS;

/** The two obstacles around a place: only made again when the place comes to the next ones. */
class Between {
  private index = Number.NaN;
  from: Obstacle = obstacleOf(0);
  to: Obstacle = obstacleOf(1);

  at(s: number): this {
    if (s >= this.from.s && s < this.to.s && this.index === this.from.index) return this;
    let index = Math.floor(s / 138) - 2;
    while (obstacleOf(index + 1).s <= s) index++;
    this.index = index;
    this.from = obstacleOf(index);
    this.to = obstacleOf(index + 1);
    return this;
  }
}
const between = new Between();

/** How the gap changes with the way where one round ends and the next begins: the lion comes nearer again. */
const CLOSING = -0.06;

/** Metres between the nose of the lion and the rump of the gazelle, when the middle of the chase is at `s`. */
export function gapAt(s: number): number {
  const { from, to } = between.at(s);
  const [first, last] = [GAPS[0], GAPS[GAPS.length - 1]];
  const [start, end] = [from.s + last[0], to.s + first[0]];
  if (s > start && s < end) return hermite((s - start) / (end - start), last[1], first[1], CLOSING * (end - start), CLOSING * (end - start));
  const at = s >= end ? s - to.s : s - from.s;
  let i = 0;
  while (i < GAPS.length - 2 && at > GAPS[i + 1][0]) i++;
  const wide = GAPS[i + 1][0] - GAPS[i][0];
  return hermite((at - GAPS[i][0]) / wide, GAPS[i][1], GAPS[i + 1][1], KNOTS[i] * wide, KNOTS[i + 1] * wide);
}

/** Half of the metres between the middles of the two animals, when the chase is at `s`. */
export const apartAt = (s: number): number => (gapAt(s) + LION.nose + GAZELLE.rump) / 2;

const hermite = (t: number, a: number, b: number, slopeA: number, slopeB: number): number => {
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * slopeA + (3 * t2 - 2 * t3) * b + (t3 - t2) * slopeB;
};

/** The slopes at the points of GAPS: 0 at a turning point, so that the curve never swings over it. */
const KNOTS = GAPS.map(([, gap], k) => {
  if (k === 0 || k === GAPS.length - 1) return CLOSING;
  const a = (gap - GAPS[k - 1][1]) / (GAPS[k][0] - GAPS[k - 1][0]);
  const b = (GAPS[k + 1][1] - gap) / (GAPS[k + 1][0] - GAPS[k][0]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
});

/** How far an animal runs beside the middle of the clearing: a pure function of its own place. */
export function besideAt(who: Who, s: number): number {
  const { from, to } = between.at(s);
  const cut = CUTS[who];
  // The soft step is steepest in its middle: three powers make the turn in and the turn out equally hard.
  const start = to.d - sideOf(to.index) * SIDE;
  const drift = mix(from.d, start, soft(from.s + REST, to.s - GLANCE.to, s));
  const over = who === 'lion' ? -sideOf(to.index) * 0.7 * bump((s - (to.s - cut.from + 1)) / 9) : 0;
  // It swings out to the rock, over it, and in again to the gazelle.
  const out = who === 'lion' && hasPerch(to.index) ? -sideOf(to.index) * PERCH_OUT * bump((s - to.s + 31) / 16) : 0;
  return mix(drift, to.d, soft(to.s - cut.from, to.s - cut.to, s)) + over + out + (who === 'lion' ? sneakAt(s) : 0);
}

/** From 0 to 1 with an even start and end, also in the turn itself. */
function soft(from: number, to: number, s: number): number {
  const t = Math.min(Math.max((s - from) / (to - from), 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
const bump = (x: number): number => (Math.abs(x) < 1 ? (1 - x * x) ** 3 : 0);

/** How far the gazelle looks back, 0 to 1, and to which side: away from the side to which it will cut. */
export function glanceAt(s: number): number {
  const { to } = between.at(s);
  const before = to.s - s;
  return smooth(GLANCE.from, GLANCE.from - 6, before) * smooth(GLANCE.to, GLANCE.to + 6, before) * -sideOf(to.index);
}

/** The two leaps of the attack from the rock, before an obstacle at `s`: one stride lies between them, with all four feet on the rock. */
export function diveOf(s: number): { onto: Leap; dive: Leap } {
  const dive = { s: s - LUNGE + 0.6, extra: 4.4, high: 0.34, lunge: true };
  return { onto: { s: dive.s - 4.6 - (2.2 + dive.extra) / 2, extra: 2.2, high: 0.26, lunge: false }, dive };
}

/** The pounce of the entrance, that misses. */
const POUNCES: Leap = { s: 76, extra: 2.7, high: 0.5, lunge: true };
/** Metres of the way before which nothing leaps. */
const FIRST_LEAP = 104;

/** The leaps of the attack before an obstacle. */
function leapsAt(next: Obstacle): Leap[] {
  if (hasPerch(next.index)) {
    const { onto, dive } = diveOf(next.s);
    return [onto, dive];
  }
  // The lunge begins when the gap is smallest: the lion is then behind the middle of the chase.
  return [{ s: next.s - LUNGE + 0.6, extra: 2.6, high: 0.16, lunge: true }];
}

/** All leaps between one obstacle and the next one, with the leap over the first of them. */
export function leapsOf(who: Who, index: number): Leap[] {
  const [here, next] = [obstacleOf(index), obstacleOf(index + 1)];
  // Before the first obstacle there is only the entrance. The strides need a place to count from.
  const from = { s: here.s, extra: 0, high: 0, lunge: false };
  if (index < 0) return [from];
  if (who === 'lion' && index === 0) return [from, POUNCES, ...leapsAt(next)];
  const over = index < 1 ? from : { s: here.s, extra: who === 'lion' ? 4.4 : 5, high: here.height * (who === 'lion' ? 0.74 : 0.84), lunge: false };
  if (who === 'lion') return [over, ...leapsAt(next)];
  const leaps: Leap[] = [over];
  // Two or three high bounds, for no reason but strength.
  const count = 2 + Math.round(hash(index, 6, 5));
  for (let i = 0; i < count; i++) {
    leaps.push({ s: mix(here.s + 22, next.s - 58, (i + 0.25 + hash(index, 7 + i, 5) * 0.5) / count), extra: 2.2, high: 0.3, lunge: false });
  }
  // At the start of the chase it stands: no bound before it runs.
  return leaps.filter((leap) => leap === over || leap.s > FIRST_LEAP);
}
