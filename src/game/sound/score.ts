import type { AudioOut, Music } from '../../engine/audio/audio-out.ts';
import { CHARGE, START } from '../chase/entrance-times.ts';
import { TWIG } from '../chase/heart.ts';
import { smooth } from '../world/noise.ts';
import type { Shares } from '../world/worlds.ts';
import type { MusicName } from './takes.ts';

/** The levels stay below the feet and the voices: the music tells what the lion feels, and nature is always louder. */
const LEVELS: Record<MusicName, number> = { 'music-stalk': 0.12, 'music-chase': 0.065, 'music-night': 0.065 };
/** Seconds in which a level follows, and the longest step of the clock that is no jump. */
const FOLLOWS = 0.12;
const JUMP = 0.3;
/** The piece of the stalk is longer than the film before the twig: it begins in its middle, so that it still breaks off at its height. */
const STALK_BEGINS = -19.7;

/**
 * The music of the film. It creeps with the lion and breaks off with the twig. The heart, the pounce and the long look have no music at all. It
 * comes back with its first beat when the chase breaks out. In the marsh and in the twilight another piece takes over on the same beat.
 */
export class Score {
  private readonly out: AudioOut;
  private readonly pieces: Record<MusicName, Music>;
  private seconds = Number.NaN;

  constructor(out: AudioOut, files: Record<MusicName, AudioBuffer>) {
    this.out = out;
    this.pieces = { 'music-stalk': out.addMusic(files['music-stalk'], false), 'music-chase': out.addMusic(files['music-chase'], true), 'music-night': out.addMusic(files['music-night'], true) };
  }

  at(seconds: number, shares: Shares): void {
    const passed = seconds - this.seconds;
    this.seconds = seconds;
    if (!(passed >= 0 && passed <= JUMP)) {
      this.pieces['music-stalk'].start(seconds - STALK_BEGINS);
      this.pieces['music-chase'].start(seconds - CHARGE);
      this.pieces['music-night'].start(seconds - CHARGE);
    }
    const night = smooth(0.25, 0.75, shares[3] + shares[4]);
    const runs = seconds < CHARGE - 0.05 ? 0 : 1;
    this.set('music-stalk', smooth(START, START + 1.5, seconds) * smooth(TWIG + 0.15, TWIG - 0.05, seconds));
    // The mean of two pieces keeps its loudness.
    this.set('music-chase', runs * Math.cos((night * Math.PI) / 2));
    this.set('music-night', runs * Math.sin((night * Math.PI) / 2));
  }

  private set(name: MusicName, share: number): void { this.pieces[name].level.setTargetAtTime(LEVELS[name] * share, this.out.context.currentTime, FOLLOWS); }
}
