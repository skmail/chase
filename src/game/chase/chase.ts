import type { Bone } from '../../engine/animation/skeleton.ts';
import { GAZELLE, LION } from './build.ts';
import { Runner, type Land } from './runner.ts';
import { wayAfter } from './dive.ts';
import { gapAt, SPEED, type Who } from './story.ts';

/** Half of the metres between the middles of the two animals, when the chase is at `s`. */
const apartAt = (s: number): number => (gapAt(s) + LION.nose + GAZELLE.rump) / 2;
/** Where an animal is at a moment, also one that comes later. */
export const placeOf = (who: Who, seconds: number): number => {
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
  readonly land: Land;

  constructor(bones: { lion: readonly Bone[]; gazelle: readonly Bone[] }, land: Land) {
    this.land = land;
    this.lion = new Runner('lion', LION, bones.lion, land);
    this.gazelle = new Runner('gazelle', GAZELLE, bones.gazelle, land);
  }

  /** `seconds` of the watcher. */
  at(seconds: number): void {
    this.s = wayAfter(seconds);
    this.seconds = this.s / SPEED;
    this.gap = gapAt(this.s);
    this.lion.run(placeOf('lion', seconds));
    this.gazelle.run(placeOf('gazelle', seconds));
  }
}
