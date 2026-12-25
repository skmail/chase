import type { Bone } from '../../engine/animation/skeleton.ts';
import { GAZELLE, LION } from './build.ts';
import { Runner, type Land } from './runner.ts';
import { gapAt, SPEED } from './story.ts';

/** Where both animals are and how they move. A pure function of time: each moment can be shown again. */
export class Chase {
  readonly lion: Runner;
  readonly gazelle: Runner;
  /** The even run between the two. The camera follows it. */
  s = 0;
  seconds = 0;
  /** Metres from the nose of the lion to the rump of the gazelle. */
  gap = 0;
  readonly land: Land;

  constructor(bones: { lion: readonly Bone[]; gazelle: readonly Bone[] }, land: Land) {
    this.land = land;
    this.lion = new Runner('lion', LION, bones.lion, land);
    this.gazelle = new Runner('gazelle', GAZELLE, bones.gazelle, land);
  }

  at(seconds: number): void {
    this.seconds = seconds;
    this.s = seconds * SPEED;
    this.gap = gapAt(this.s);
    const apart = (this.gap + LION.nose + GAZELLE.rump) / 2;
    this.lion.run(this.s - apart);
    this.gazelle.run(this.s + apart);
  }
}
