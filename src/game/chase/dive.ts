import { smooth } from '../world/noise.ts';
import { obstacleOf } from '../world/obstacles.ts';
import { hasPerch, PERCH_EVERY, perchNear, perchOf, topAt, type Perch } from '../world/perches.ts';
import type { Land } from './runner.ts';
import { diveOf, SPEED } from './story.ts';

/** Seconds that a dive takes longer than it should, and the metres of the way in which time stretches. */
const LONGER = 0.5;
const WIDE = 20;

/** The place of the dive that is nearest, made again only when it is another one. */
class Nearest {
  private index = Number.NaN;
  middle = 0;

  /** How many dives are done at a place: a part of one while it lasts. And how fast that grows. */
  done(s: number): { count: number; slope: number } {
    const index = perchNear(s);
    if (index !== this.index) {
      this.index = index;
      this.middle = diveOf(obstacleOf(index).s).dive.s + 0.6;
    }
    const t = Math.min(Math.max((s - this.middle) / WIDE + 0.5, 0), 1);
    return { count: Math.floor(index / PERCH_EVERY) + t * t * t * (t * (t * 6 - 15) + 10), slope: (30 * t * t * (1 - t) * (1 - t)) / WIDE };
  }
}
const nearest = new Nearest();

/** Metres of the way at a second. The clock of the watcher goes evenly; the chase hangs in the air while the lion dives. */
export function wayAfter(seconds: number): number {
  let s = seconds * SPEED;
  // Time never goes back, so a few steps of Newton come down to the place exactly.
  for (let k = 0; k < 24; k++) {
    const { count, slope } = nearest.done(s);
    const wrong = s / SPEED + count * LONGER - seconds;
    if (Math.abs(wrong) < 1e-10) break;
    s -= wrong / (1 / SPEED + LONGER * slope);
  }
  return s;
}

/** The second of the watcher at which the chase comes to a place: the other way round. */
export const watchedAt = (s: number): number => s / SPEED + nearest.done(s).count * LONGER;

/** How much the time stretches at a second of the watcher: 1 is in the middle of a dive. */
export const heldAt = (seconds: number): number => (nearest.done(wayAfter(seconds)).slope * WIDE) / 1.875;

/** How the lion stands on the rock: the ground of its feet, and the line on which its body goes up and down again. */
export class Climb {
  private readonly land: Land;
  private index = Number.NaN;
  private perch: Perch | null = null;
  private base = 0;
  private up = 0;
  private down = 0;

  constructor(land: Land) { this.land = land; }

  at(s: number): this {
    const index = perchNear(s);
    if (index === this.index) return this;
    this.index = index;
    this.perch = hasPerch(index) ? perchOf(index, 1) : null;
    const { onto, dive } = diveOf(obstacleOf(index).s);
    this.up = onto.s;
    this.down = dive.s;
    return this;
  }

  /** The ground below the middle of the rock. The side does not matter for `s`, so the runner gives its own x. */
  stand(x: number): void { if (this.perch) this.base = this.land.height(x, this.perch.s); }

  get middle(): number { return this.perch?.s ?? Number.NaN; }

  /** Metres that the rock is higher than the land at a place of a foot. */
  under(x: number, s: number): number {
    const top = topAt(s - this.middle);
    return top === null ? 0 : Math.max(this.base + top - this.land.height(x, s), 0);
  }

  /** Metres that the body is higher than on the land. */
  body(s: number): number {
    if (!this.perch || s < this.up - 5 || s > this.down + 8) return 0;
    const top = topAt(Math.min(Math.max(s - this.perch.s, -2), 2)) ?? 0;
    return top * smooth(this.up - 2.4, this.up + 1.5, s) * smooth(this.down + 3, this.down - 1.5, s);
  }
}
