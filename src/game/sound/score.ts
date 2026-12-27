import type { AudioOut, Music } from '../../engine/audio/audio-out.ts';
import { heldAt } from '../chase/dive.ts';
import { CHARGE, POUNCE, START } from '../chase/entrance-times.ts';
import { TWIG } from '../chase/heart.ts';
import { mix, smooth } from '../world/noise.ts';
import { WORLDS, type Shares } from '../world/worlds.ts';
import type { MusicName } from './takes.ts';

/** The music tells what the lion feels. It is always heard, and the feet, the voices and the nature stay in front of it. */
const STALK = 0.24;
const CHASE = 0.26;
/** How much of the chase it has while the gazelle is far ahead, and the metres of gap for all of it and for the least. */
const CALM = { left: 0.68, near: 1, far: 6 };
/** In a dive the world holds its breath and the music carries the lion. */
const SOARS = 1.7;
/** It steps back for the voice of a lion: how much of it stays, and the seconds in which it goes and comes back. */
const VOICE = { left: 0.5, goes: 0.12, stays: 0.7, back: 1.7 };
/** Seconds in which a level follows, and the longest step of the clock that is no jump. */
const FOLLOWS = 0.12;
const JUMP = 0.3;
/** At the twig the stalk sinks below the heart and goes on softly. How much of it stays, and the seconds in which it sinks. */
const HEART = { left: 0.7, sinks: 1.4 };
/** The chase already grows out of the last heartbeats: how much of it is there before it breaks out, and the second from which it comes. */
const DAWNS = { from: POUNCE - 2.6, share: 0.6 };
/** Seconds of one loop: 96 beats, 156 in a minute. The first beat of a loop falls on the charge, and the end of one leads up to it. */
const LOOP = (96 * 60) / 156;
const PIECES = WORLDS.map((world) => `music-${world}` as const);

/**
 * The music of the film. It creeps with the lion, sinks below the heart at the twig, and the music of the chase grows out of it: one line without
 * a gap. The first beat falls on the moment when the chase breaks out. Each world has its own piece. All of them run on one beat and in one key, so that one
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
      this.stalk.start(seconds - START);
      for (const piece of this.worlds) piece.start(seconds - CHARGE + LOOP);
      this.near = near;
      this.speaks = Number.NEGATIVE_INFINITY;
    } else this.near += (near - this.near) * Math.min(passed / 1.5, 1);
    this.set(this.stalk, STALK * smooth(START, START + 1.5, seconds) * mix(1, HEART.left, smooth(TWIG, TWIG + HEART.sinks, seconds)) * smooth(POUNCE + 0.3, POUNCE - 1, seconds));
    const since = seconds - this.speaks;
    const voice = smooth(-VOICE.goes, 0, since) * smooth(VOICE.back, VOICE.stays, since);
    const comes = mix(DAWNS.share * smooth(DAWNS.from, CHARGE, seconds), 1, smooth(CHARGE - 0.4, CHARGE + 0.4, seconds));
    const level = comes * CHASE * mix(CALM.left, 1, this.near) * mix(1, SOARS, heldAt(seconds)) * mix(1, VOICE.left, voice);
    // Two pieces together keep their loudness.
    for (const [k, piece] of this.worlds.entries()) this.set(piece, level * Math.sqrt(shares[k]));
  }

  private set({ level }: Music, to: number): void { level.setTargetAtTime(to, this.out.context.currentTime, FOLLOWS); }
}
