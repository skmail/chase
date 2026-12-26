import type { Bone } from '../../engine/animation/skeleton.ts';
import { smooth } from '../world/noise.ts';
import { GAZELLE, LION, LIONESS, type Build } from './build.ts';
import { asideOf, hunterAt, wearyAt, type Hunter } from './relay.ts';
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
export const placeOf = (name: AnimalName, seconds: number): number => (name === 'gazelle' ? storyOf(name, seconds) : hunterAt(name, storyOf('lion', seconds)));

const PACE = 0.05;
/** The part of the full speed that an animal has at a moment. */
const paceOf = (name: AnimalName, seconds: number): number => {
  const pace = (placeOf(name, seconds) - placeOf(name, seconds - PACE)) / PACE / SPEED;
  // Out of the picture a hunter goes ahead in no time to its next hiding place, and lies there.
  return pace > UNSEEN ? 0 : Math.min(Math.max(pace, 0), 1);
};
const UNSEEN = 4;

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
  private lead = 0;

  constructor(name: Hunter, build: Build, { bones, land }: { bones: readonly Bone[]; land: Land }) {
    this.name = name;
    this.run = new Runner('lion', build, bones, land);
    this.stalk = new Runner('lion', stalkOf(build), bones, land);
    this.run.aside = this.stalk.aside = (s) => asideOf(this.name, this.lead, s);
  }

  at(seconds: number, lead: number): void {
    const { name, run, stalk } = this;
    this.lead = lead;
    const s = hunterAt(name, lead);
    this.pace = name === 'lion' && seconds >= BEGIN && s === lead ? 1 : paceOf(name, seconds);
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
  readonly female: HuntingLion;
  readonly lion: Runner;
  readonly lioness: Runner;
  readonly gazelle: Runner;
  /** The even run between the gazelle and its hunter. The camera follows it. */
  s = 0;
  /** Where the hunter of the story is. */
  lead = 0;
  /** The clock of the world: it goes slowly while the lion dives, and everything that moves by it hangs in the air too. */
  seconds = 0;
  /** Metres from the nose of the hunter to the rump of the gazelle. */
  gap = 0;
  readonly land: Land;

  constructor(bones: Record<AnimalName, readonly Bone[]>, land: Land) {
    this.land = land;
    this.male = new HuntingLion('lion', LION, { bones: bones.lion, land });
    this.female = new HuntingLion('lioness', LIONESS, { bones: bones.lioness, land });
    this.lion = this.male.run;
    this.lioness = this.female.run;
    this.gazelle = new Runner('gazelle', GAZELLE, bones.gazelle, land);
  }

  /** The one that is nearer to the gazelle. */
  get hunter(): HuntingLion { return Math.abs(this.lead - this.lioness.s) < Math.abs(this.lead - this.lion.s) ? this.female : this.male; }

  /** `seconds` of the watcher. */
  at(seconds: number): void {
    this.lead = storyOf('lion', seconds);
    const gazelle = storyOf('gazelle', seconds);
    const isRunning = seconds >= BEGIN;
    this.s = isRunning ? wayAfter(seconds) : (this.lead + gazelle) / 2;
    this.seconds = isRunning ? this.s / SPEED : seconds;
    this.gap = gazelle - this.lead - LION.nose - GAZELLE.rump;
    this.gazelle.run(gazelle, isRunning ? 1 : paceOf('gazelle', seconds));
    this.male.at(seconds, this.lead);
    this.female.at(seconds, this.lead);
  }
}
