import type { Bone } from '../../engine/animation/skeleton.ts';
import { smooth } from '../world/noise.ts';
import { CUB, GAZELLE, LION, LIONESS, type Build } from './build.ts';
import { Hand } from './hand.ts';
import { asideOf, cubAt, heedsAt, hunterAt, wearyAt, type Hunter } from './relay.ts';
import { Runner, type Land } from './runner.ts';
import { wayAfter } from './dive.ts';
import { BEGIN } from './entrance-times.ts';
import { prowlAt } from './prowl.ts';
import { creepingAt, entranceOf, stalkOf } from './entrance.ts';
import { apartAt, SPEED, type Who } from './story.ts';

export type AnimalName = Who | 'lioness';

/** Where an animal of the story is at a moment, also one that comes later. The hunter of the story is the one that leads at that moment. */
export const storyOf = (who: Who, seconds: number): number => {
  if (seconds < BEGIN) return entranceOf(who, seconds);
  const s = wayAfter(seconds);
  return s + (who === 'lion' ? -1 : 1) * apartAt(s);
};
/** `ahead`: metres that the player has brought the hunter ahead of the story. */
export const placeOf = (name: AnimalName, seconds: number, ahead = 0): number => (name === 'gazelle' ? storyOf(name, seconds) : hunterAt(name, storyOf('lion', seconds) + ahead));

const PACE = 0.05;
/** The part of the full speed that an animal has at a moment. */
const paceOf = (name: AnimalName, seconds: number, ahead = 0): number => {
  const pace = (placeOf(name, seconds, ahead) - placeOf(name, seconds - PACE, ahead)) / PACE / SPEED;
  // Out of the picture a hunter goes ahead in no time to its next hiding place, and lies there.
  return pace > UNSEEN ? 0 : Math.min(Math.max(pace, 0), 1);
};
const UNSEEN = 4;

/** Metres of gap from which a leap of the player is a strike with the paw. It misses. */
const STRIKES = 2.4;

/** One of the lions. It gallops, and while it is slow it creeps and lies in wait. */
export class HuntingLion {
  readonly run: Runner;
  /** The part of its full speed that it has, and how tired it is. */
  pace = 0;
  weary = 0;
  /** How much of its pose is that of a creeping lion. */
  creeps = 0;
  private readonly stalk: Runner;
  private readonly name: Hunter;
  private readonly hand: Hand;
  private lead = 0;

  constructor(name: Hunter, build: Build, { bones, land, hand }: { bones: readonly Bone[]; land: Land; hand: Hand }) {
    this.hand = hand;
    this.name = name;
    this.run = new Runner('lion', build, bones, land);
    this.stalk = new Runner('lion', stalkOf(build), bones, land);
    this.run.aside = this.stalk.aside = (s) => asideOf(this.name, this.lead, s) + (hand.isHeld ? hand.beside(s) * heedsAt(this.name, this.lead, s) : 0);
  }

  at(seconds: number, lead: number): void {
    const { name, run, stalk } = this;
    this.lead = lead;
    const s = hunterAt(name, lead);
    this.pace = name === 'lion' && seconds >= BEGIN && s === lead ? 1 : paceOf(name, seconds, this.hand.ahead);
    this.weary = wearyAt(name, lead);
    this.creeps = seconds < BEGIN && name === 'lion' ? creepingAt(seconds) : smooth(0.4, 0.12, this.pace);
    run.run(s, this.pace);
    if (this.creeps <= 0) return;
    stalk.prowl = prowlAt(seconds, this.pace);
    stalk.run(s, this.pace);
    stalk.idle(seconds);
    run.pose.near(stalk.pose, this.creeps);
  }
}

/** Where all animals of the chase are and how they move. A pure function of time: each moment can be shown again. */
export class Chase {
  readonly male: HuntingLion;
  female!: HuntingLion;
  readonly lion: Runner;
  lioness!: Runner;
  readonly gazelle: Runner;
  /** The cub of the lioness, always a bit behind her. */
  cub!: Runner;
  /** The even run between the gazelle and its hunter. The camera follows it. */
  s = 0;
  /** Where the hunter of the story is. */
  lead = 0;
  /** The same for the camera, that goes along a little later when a player surges. */
  seen = 0;
  /** The clock of the world: it goes slowly while the lion dives, and everything that moves by it hangs in the air too. */
  seconds = 0;
  /** Metres from the nose of the hunter to the rump of the gazelle. */
  gap = 0;
  readonly land: Land;
  /** What the player does with the hunter. */
  readonly hand = new Hand();

  constructor(bones: Record<AnimalName | 'cub', readonly Bone[]>, land: Land) {
    const { hand } = this;
    this.land = land;
    this.male = new HuntingLion('lion', LION, { bones: bones.lion, land, hand });
    this.lion = this.male.run;
    this.gazelle = new Runner('gazelle', GAZELLE, bones.gazelle, land);
    this.meet(bones);
  }

  /** The lioness and her cub come. On a first visit they are built last, and until then two shadows with other bones run in their places. */
  meet(bones: Record<'lioness' | 'cub', readonly Bone[]>): void {
    const { hand, land } = this;
    this.female = new HuntingLion('lioness', LIONESS, { bones: bones.lioness, land, hand });
    this.lioness = this.female.run;
    this.cub = new Runner('lion', CUB, bones.cub, land);
    this.cub.aside = (s) => this.lioness.aside(s) + cubAt(this.lead).beside;
  }

  /** The one that is nearer to the gazelle. */
  get hunter(): HuntingLion { return Math.abs(this.lead - this.lioness.s) < Math.abs(this.lead - this.lion.s) ? this.female : this.male; }

  /** Where an animal will be at a second that comes soon, when the player goes on in the same way. */
  placeSoon(name: AnimalName | 'cub', seconds: number): number {
    const ahead = this.hand.aheadAt(seconds);
    return name === 'cub' ? placeOf('lioness', seconds, ahead) - cubAt(storyOf('lion', seconds) + ahead).behind : placeOf(name, seconds, ahead);
  }

  /** `seconds` of the watcher. */
  at(seconds: number): void {
    const { hand } = this;
    const [story, gazelle] = [storyOf('lion', seconds), storyOf('gazelle', seconds)];
    hand.at(seconds, (story + gazelle) / 2, story);
    this.lead = story + hand.ahead;
    this.seen = story + hand.seen;
    const isRunning = seconds >= BEGIN;
    this.s = isRunning ? wayAfter(seconds) : (this.lead + gazelle) / 2;
    this.seconds = isRunning ? this.s / SPEED : seconds;
    this.gap = gazelle - this.lead - LION.nose - GAZELLE.rump;
    this.gazelle.run(gazelle, isRunning ? 1 : paceOf('gazelle', seconds));
    this.male.at(seconds, this.lead);
    this.female.at(seconds, this.lead);
    this.cub.run(this.lioness.s - cubAt(this.lead).behind, this.female.pace);
    this.leap();
  }

  /** A leap that the player wants. It begins in the next flight, so the pose of this moment is the same with it. */
  private leap(): void {
    const { hand, lion, lioness, hunter } = this;
    if (!hand.isHeld) for (const one of [lion, lioness]) one.forgetLeaps();
    else if (hand.wantsLeap && hunter.creeps === 0 && hunter.run.leap(this.gap < STRIKES)) hand.leapt();
  }
}
