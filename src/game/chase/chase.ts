import type { Clip } from '../../engine/animation/skeleton.ts';

/** Metres each second of the whole chase. Both gaits are near their own speed here: see `Gait`. */
const SPEED = 4.4;
/** Metres between the middles of the two animals when the nose of the lion touches the rump of the gazelle. */
const TOUCH = 2.13;
/** The lion comes near and falls back in two slow waves that never meet in the same way: metres, seconds, and where each begins. */
const GAP = 2.5;
const WAVES = [{ metres: 1.3, seconds: 17, from: 0 }, { metres: 0.7, seconds: 7.3, from: 1.1 }] as const;

/** A movement of the library. `stride` is how far the animal comes in one round of it while its feet stand still on the ground. */
export interface Gait extends Clip { stride: number }

export interface Runner {
  readonly gait: Gait;
  /** Metres along the way. A 64-bit number, so an endless chase stays exact. The way goes along -z. */
  s: number;
  /** 0 to 1 in the round of the gait. */
  phase: number;
}

/** The distance between nose and rump that the two waves add to the middle one. */
function waveAt(seconds: number): number {
  let sum = 0;
  for (const wave of WAVES) sum += wave.metres * Math.sin((seconds / wave.seconds) * Math.PI * 2 + wave.from);
  return sum;
}

function put(runner: Runner, s: number): void {
  runner.s = s;
  // The step comes from the way and not from a clock: a foot on the ground cannot slide, however the speed changes.
  const rounds = s / runner.gait.stride;
  runner.phase = rounds - Math.floor(rounds);
}

/** Where both animals are. A pure function of time: each moment can be shown again. */
export class Chase {
  readonly lion: Runner;
  readonly gazelle: Runner;
  /** The even run between the two. The camera follows it. */
  s = 0;
  /** Metres from the nose of the lion to the rump of the gazelle. */
  gap = 0;

  constructor(gaits: { lion: Gait; gazelle: Gait }) {
    this.lion = { gait: gaits.lion, s: 0, phase: 0 };
    this.gazelle = { gait: gaits.gazelle, s: 0, phase: 0 };
  }

  at(seconds: number): void {
    this.s = seconds * SPEED;
    this.gap = GAP + waveAt(seconds);
    const apart = (this.gap + TOUCH) / 2;
    put(this.lion, this.s - apart);
    put(this.gazelle, this.s + apart);
  }
}
