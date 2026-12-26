import { obstacleOf, OBSTACLE_STEP } from '../world/obstacles.ts';
import { hasPerch } from '../world/perches.ts';
import { smooth } from '../world/noise.ts';
import { besideAt, gapAt, SPEED } from './story.ts';

/** What the player wants: to the right and ahead from -1 to 1, and a leap that was asked for. */
export interface Wish { aside: number; ahead: number; leap: boolean }

/** The entrance is a film. From this metre on the lion listens. */
const LISTENS = 104;
/** Metres beside the middle of the way in which nothing solid stands, see `from` in planting.ts. */
const LANE = 2.8;
/** The way of the lion is fixed so many metres ahead: its body leans before its feet turn, and a foot never moves on the ground. */
const FIXED = 3.2;
/** Metres between two points of the way, and how many are kept. */
const PART = 0.125;
const KEPT = 4096;
/** Metres each second to the side and ahead, seconds in which it takes up a wish, and the share of the way to a limit that it goes in a second. */
const ASIDE = { speed: 4.6, late: 0.16, brake: 2.2 };
const AHEAD = { speed: 3.2, late: 0.2, brake: 2.2, back: -4.5 };
/** The nose stays so far from the rump: it never catches. */
const NEVER = 0.38;
/** Metres of the way ahead at which it knows how the gazelle will run, so it slows down before the gap gets narrow. */
const KNOWS = [0, 4, 8, 12, 16] as const;
/** Seconds after which the camera goes along when the lion surges. */
const SEEN = 0.4;
/** Seconds without a wish after which the lion goes back to the line of the film, and how fast. */
const FREE = { after: 3, speed: 0.55 };
/** Seconds in which the camera goes behind the lion. */
const BEHIND = 0.9;
/** Seconds that a leap waits for its place. */
const PATIENT = 0.45;
/** A longer step of the clock is a jump to another place: the film begins there again. */
const JUMP = 0.5;

const clamp = (x: number, low: number, high: number): number => Math.min(Math.max(x, low), high);

/** A place that goes after a wished speed without a corner: speed and push both come softly. */
class Glide {
  x = 0;
  speed = 0;
  private wished = 0;

  go(wished: number, { late, seconds }: { late: number; seconds: number }): void {
    const share = 1 - Math.exp(-seconds / late);
    this.wished += (wished - this.wished) * share;
    this.speed += (this.wished - this.speed) * share;
    this.x += this.speed * seconds;
  }
  rest(): void { this.x = this.speed = this.wished = 0; }
}

/** How free the lion is at a place, 0 to 1: at a tree that lies across the way it takes the line of the story, and also up to a rock that it dives from. */
function freeAt(s: number): number {
  let free = 1;
  const near = Math.floor(s / OBSTACLE_STEP);
  for (let index = Math.max(near - 1, 1); index <= near + 1; index++) {
    const before = obstacleOf(index).s - s;
    if (before >= 0) free *= hasPerch(index) ? smooth(46, 62, before) : smooth(8, 24, before);
    else free *= smooth(2, 8, -before);
  }
  return free * smooth(LISTENS, LISTENS + 12, s);
}

/**
 * The hand of the player on the lion. The film stays a pure function of time, and this is what the player adds to it: metres to the side, written
 * down along the way, and metres ahead. Without a wish both go back to 0, and the film runs as if nobody was there.
 */
export class Hand {
  readonly wish: Wish = { aside: 0, ahead: 0, leap: false };
  private readonly side = new Glide();
  private readonly surge = new Glide();
  private readonly camera = new Glide();
  private readonly behind = new Glide();
  private readonly way = new Float64Array(KEPT);
  /** The number of the last point that is fixed. */
  private fixed = Number.NaN;
  /** The exact place, in points, up to which the way is read: it moves evenly, so nothing that looks farther ahead shakes. */
  private edge = 0;
  private seconds = Number.NaN;
  private idle = 0;
  private asked = 0;
  private touched = false;
  /** Somebody played since the film began at this place. */
  get isHeld(): boolean { return this.touched; }

  /** Metres ahead of the story now, and at a second that comes soon. */
  get ahead(): number { return this.surge.x; }
  aheadAt(seconds: number): number { return this.surge.x + (this.touched ? this.surge.speed * (seconds - this.seconds) : 0); }

  /** The part of `ahead` that the camera has gone along with. */
  get seen(): number { return this.camera.x; }

  /** How much somebody plays, 0 to 1: the camera goes behind the lion for them. */
  get leads(): number { return this.behind.x; }

  /** Metres beside the line of the story, for a place of the way. */
  beside(s: number): number {
    if (!this.touched) return 0;
    const at = clamp(s / PART, this.fixed - KEPT + 2, this.edge);
    const low = Math.floor(at);
    const a = this.way[low % KEPT];
    return a + (this.way[Math.min(low + 1, this.fixed) % KEPT] - a) * (at - low);
  }

  /** `s`: the middle of the chase. `lead`: where the hunter of the story is. */
  at(seconds: number, s: number, lead: number): void {
    const passed = seconds - this.seconds;
    this.seconds = seconds;
    const last = Math.floor((lead + this.surge.x + FIXED) / PART);
    if (!(passed >= 0 && passed < JUMP) || lead < LISTENS) { this.forget(last); return; }
    const { wish } = this;
    if (wish.leap) this.asked = PATIENT;
    wish.leap = false;
    this.asked = Math.max(this.asked - passed, 0);
    const wants = wish.aside !== 0 || wish.ahead !== 0 || this.asked > 0;
    this.idle = wants ? 0 : this.idle + passed;
    if (!this.touched && !wants) { this.fixed = this.edge = last; return; }
    this.touched = true;
    this.push(passed, s);
    this.edge = Math.max((lead + this.surge.x + FIXED) / PART, this.edge);
    this.steer(Math.ceil(this.edge));
  }

  /** True while a leap is wished for that has no place yet. */
  get wantsLeap(): boolean { return this.asked > 0; }
  leapt(): void { this.asked = 0; }

  private forget(last: number): void {
    this.side.rest();
    this.surge.rest();
    this.camera.rest();
    this.behind.rest();
    this.way.fill(0);
    this.fixed = this.edge = last;
    this.idle = this.asked = 0;
    this.touched = this.wish.leap = false;
  }

  private push(seconds: number, s: number): void {
    const { surge, camera, wish, idle } = this;
    let gap = Infinity;
    for (const ahead of KNOWS) gap = Math.min(gap, gapAt(s + ahead) + ahead * 0.02);
    const most = gap - NEVER;
    const wished = idle > FREE.after ? clamp(-surge.x, -1, 1) * FREE.speed : wish.ahead * AHEAD.speed;
    surge.go(clamp(wished, (AHEAD.back - surge.x) * AHEAD.brake, (most - surge.x) * AHEAD.brake), { late: AHEAD.late, seconds });
    surge.x = Math.min(surge.x, gapAt(s) - NEVER);
    this.behind.go(((idle > FREE.after ? 0 : 1) - this.behind.x) / BEHIND, { late: BEHIND / 4, seconds });
    camera.go((surge.x - camera.x) / SEEN, { late: SEEN / 5, seconds });
  }

  private steer(last: number): void {
    const { side, way, wish, idle } = this;
    const seconds = PART / SPEED;
    for (let point = this.fixed + 1; point <= last; point++) {
      const s = point * PART;
      const line = besideAt('lion', s);
      const free = freeAt(s);
      const [low, high] = [Math.min(-LANE - line, 0) * free, Math.max(LANE - line, 0) * free];
      const wished = idle > FREE.after ? clamp(-side.x, -1, 1) * FREE.speed * 2 : wish.aside * ASIDE.speed;
      side.go(clamp(wished, (low - side.x) * ASIDE.brake, (high - side.x) * ASIDE.brake), { late: ASIDE.late, seconds });
      way[point % KEPT] = side.x;
    }
    this.fixed = Math.max(last, this.fixed);
  }
}
