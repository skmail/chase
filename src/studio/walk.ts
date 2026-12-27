import type { BakedMove } from '../game/objects/baked-file.ts';

export type Moves = Record<string, BakedMove>;
/** Not a move of the library: a lion of the chase has only its gaits, and here it can rest too. */
export const STAND = 'Stand';
const STANDING: BakedMove = { seconds: 5, speed: 0, frames: 0, first: 0 };
/** Seconds of the change from one move to the next. */
const CHANGE = 0.45;
/** Who runs goes in a wide circle, so that it never leaves the light: metres for each metre in a second, and at least. */
const CIRCLE = { each: 4.5, least: 5 } as const;
/** Metres over the ground in which a bird flies, and how fast it comes there. */
const FLIGHT = { up: 2.4, pace: 1.1 } as const;
/** Metres that the moves themselves lift a bird. */
const LIFT = 0.5;
const flies = (name: string, { speed }: BakedMove): boolean => speed > 0 && /^(Fly|Flap|Soar)$/.test(name);

/** Where an animal of the studio is, and what it does. */
export class Walk {
  readonly names: readonly string[];
  now: string;
  before: string;
  /** How much of `now` there is, and the rounds of both moves. */
  weight = 1;
  turns = 0;
  turnsBefore = 0;
  x = 0;
  z = 0;
  up = 0;
  /** Radians. It looks along +x at 0, and turns to the left. */
  angle = 0;
  private readonly moves: Moves;

  constructor(moves: Moves, canStand: boolean) {
    this.moves = canStand ? { [STAND]: STANDING, ...moves } : moves;
    this.names = Object.keys(this.moves);
    this.now = this.before = this.names.find((name) => [STAND, 'Look around', 'Idle', 'Swim', 'Raise trunk', 'Soar'].includes(name)) ?? this.names[0];
    if (flies(this.now, this.moves[this.now])) this.up = FLIGHT.up;
  }

  get isFlying(): boolean { return flies(this.now, this.moves[this.now]); }
  /** Metres from its place on the ground to where its body is now. */
  get lift(): number { return this.up + LIFT * (this.up / FLIGHT.up); }
  move(name: string): BakedMove { return this.moves[name]; }

  play(name: string): void {
    if (name === this.now || !this.moves[name]) return;
    this.before = this.now;
    this.turnsBefore = this.turns;
    this.now = name;
    this.turns = 0;
    this.weight = 0;
  }
  /** The same animal with other settings goes on where it was. */
  goOn(other: Walk): void {
    if (!this.moves[other.now] || !this.moves[other.before]) return;
    const { now, before, weight, turns, turnsBefore, x, z, up, angle } = other;
    Object.assign(this, { now, before, weight, turns, turnsBefore, x, z, up, angle });
  }

  step(seconds: number): void {
    const [now, before] = [this.move(this.now), this.move(this.before)];
    this.weight = Math.min(this.weight + seconds / CHANGE, 1);
    this.turns += seconds / now.seconds;
    this.turnsBefore += seconds / before.seconds;
    const speed = now.speed * this.weight + before.speed * (1 - this.weight);
    this.angle += (speed / Math.max(speed * CIRCLE.each, CIRCLE.least)) * seconds;
    this.x += Math.cos(this.angle) * speed * seconds;
    this.z -= Math.sin(this.angle) * speed * seconds;
    this.up += ((this.isFlying ? FLIGHT.up : 0) - this.up) * (1 - Math.exp(-seconds * FLIGHT.pace * (this.isFlying ? 1 : 3)));
  }
}
