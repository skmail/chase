import type { AudioOut, Music } from '../../engine/audio/audio-out.ts';
import { heldAt } from '../chase/dive.ts';
import { CHARGE, START } from '../chase/entrance-times.ts';
import { TWIG } from '../chase/heart.ts';
import { mix, smooth } from '../world/noise.ts';
import { WORLDS, type Shares } from '../world/worlds.ts';
import type { MusicName } from './takes.ts';

/** The music tells what the lion feels. It is always heard, and the feet, the voices and the nature stay in front of it. */
const STALK = 0.42;
const CHASE = 0.47;
/** How much of the chase it has while the gazelle is far ahead, and the metres of gap for all of it and for the least. */
const CALM = { left: 0.68, near: 1, far: 6 };
/** In a dive the world holds its breath and the music carries the lion. */
const SOARS = 1.9;
/** It steps back for the voice of a lion: how much of it stays, and the seconds in which it goes and comes back. */
const VOICE = { left: 0.5, goes: 0.12, stays: 0.7, back: 1.7 };
/** Seconds in which a level follows, and the longest step of the clock that is no jump. */
const FOLLOWS = 0.12;
const JUMP = 0.3;
/** The piece of the stalk is longer than the film before the twig: it begins in its middle, so that it still breaks off at its height. */
const STALK_BEGINS = -19.7;
const PIECES = WORLDS.map((world) => `music-${world}` as const);

/**
 * The music of the film. It creeps with the lion and breaks off with the twig. The heart, the pounce and the long look have no music at all. It
 * comes back with its first beat when the chase breaks out. Each world has its own piece. All of them run on one beat and in one key, so that one
 * melts into the next like the worlds do.
 */
export class Score {
  private readonly out: AudioOut;
  private readonly stalk: Music;
  private readonly worlds: readonly Music[];
  private seconds = Number.NaN;
  private speaks = Number.NEGATIVE_INFINITY;
  private near = 0;

  constructor(out: AudioOut, files: Record<MusicName, AudioBuffer>) {
    this.out = out;
    this.stalk = out.addMusic(files['music-stalk'], false);
    this.worlds = PIECES.map((name) => out.addMusic(files[name], true));
  }

  /** A lion speaks at this second. */
  makeWay(seconds: number): void { this.speaks = seconds; }

  at(seconds: number, shares: Shares, gap: number): void {
    const passed = seconds - this.seconds;
    this.seconds = seconds;
    const near = smooth(CALM.far, CALM.near, gap);
    if (!(passed >= 0 && passed <= JUMP)) {
      this.stalk.start(seconds - STALK_BEGINS);
      for (const piece of this.worlds) piece.start(seconds - CHARGE);
      this.near = near;
      this.speaks = Number.NEGATIVE_INFINITY;
    } else this.near += (near - this.near) * Math.min(passed / 1.5, 1);
    this.set(this.stalk, STALK * smooth(START, START + 1.5, seconds) * smooth(TWIG + 0.15, TWIG - 0.05, seconds));
    const since = seconds - this.speaks;
    const voice = smooth(-VOICE.goes, 0, since) * smooth(VOICE.back, VOICE.stays, since);
    const level = seconds < CHARGE - 0.05 ? 0 : CHASE * mix(CALM.left, 1, this.near) * mix(1, SOARS, heldAt(seconds)) * mix(1, VOICE.left, voice);
    // Two pieces together keep their loudness.
    for (const [k, piece] of this.worlds.entries()) this.set(piece, level * Math.sqrt(shares[k]));
  }

  private set({ level }: Music, to: number): void { level.setTargetAtTime(to, this.out.context.currentTime, FOLLOWS); }
}
