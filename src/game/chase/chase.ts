import type { Bone } from '../../engine/animation/skeleton.ts';
import { GAZELLE, LION } from './build.ts';
import { Runner, type Land } from './runner.ts';
import { wayAfter } from './dive.ts';
import { BEGIN } from './entrance-times.ts';
import { creepingAt, entranceOf, stalkOf } from './entrance.ts';
import { apartAt, SPEED, type Who } from './story.ts';

/** Where an animal is at a moment, also one that comes later. */
export const placeOf = (who: Who, seconds: number): number => {
  if (seconds < BEGIN) return entranceOf(who, seconds);
  const s = wayAfter(seconds);
  return s + (who === 'lion' ? -1 : 1) * apartAt(s);
};

/** Where both animals are and how they move. A pure function of time: each moment can be shown again. */
export class Chase {
  readonly lion: Runner;
  readonly gazelle: Runner;
  /** The even run between the two. The camera follows it. */
  s = 0;
  /** The clock of the world: it goes slowly while the lion dives, and everything that moves by it hangs in the air too. */
  seconds = 0;
  /** Metres from the nose of the lion to the rump of the gazelle. */
  gap = 0;
  /** The part of its full speed that the lion has. */
  pace = 1;
  readonly land: Land;
  /** The lion while it creeps. */
  private readonly stalk: Runner;

  constructor(bones: { lion: readonly Bone[]; gazelle: readonly Bone[] }, land: Land) {
    this.land = land;
    this.lion = new Runner('lion', LION, bones.lion, land);
    this.stalk = new Runner('lion', stalkOf(LION), bones.lion, land);
    this.gazelle = new Runner('gazelle', GAZELLE, bones.gazelle, land);
  }

  /** `seconds` of the watcher. */
  at(seconds: number): void {
    const [lion, gazelle] = [placeOf('lion', seconds), placeOf('gazelle', seconds)];
    const isRunning = seconds >= BEGIN;
    this.s = isRunning ? wayAfter(seconds) : (lion + gazelle) / 2;
    this.seconds = isRunning ? this.s / SPEED : seconds;
    this.gap = gazelle - lion - LION.nose - GAZELLE.rump;
    this.pace = isRunning ? 1 : Math.min((lion - placeOf('lion', seconds - 0.05)) / 0.05 / SPEED, 1);
    this.lion.run(lion, this.pace);
    this.gazelle.run(gazelle, isRunning ? 1 : Math.min((gazelle - placeOf('gazelle', seconds - 0.05)) / 0.05 / SPEED, 1));
    const creeps = creepingAt(seconds);
    if (creeps <= 0) return;
    this.stalk.run(lion, this.pace);
    this.stalk.idle(seconds);
    this.lion.pose.near(this.stalk.pose, creeps);
  }
}
