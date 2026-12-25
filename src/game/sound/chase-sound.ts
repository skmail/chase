import type { AudioOut, SoundPlace } from '../../engine/audio/audio-out.ts';
import type { EchoInput } from '../../engine/audio/echo.ts';
import type { Camera } from '../../engine/camera/camera.ts';
import { LEGS, LION } from '../chase/build.ts';
import type { Chase } from '../chase/chase.ts';
import type { Runner } from '../chase/runner.ts';
import { hash } from '../world/noise.ts';
import { WATER } from '../world/land.ts';
import { sharesAt, type Shares } from '../world/worlds.ts';
import { BEDS, TAKES, type BedName, type TakeName } from './takes.ts';
import { CALL_STEP, callerOf } from './callers.ts';

export type SoundFiles = Record<TakeName | BedName, AudioBuffer>;
const NAMES: readonly (TakeName | BedName)[] = [...(Object.keys(TAKES) as TakeName[]), ...BEDS];

export async function readSounds(context: BaseAudioContext): Promise<SoundFiles> {
  const read = await Promise.all(NAMES.map(async (name) => {
    const file = await fetch(`/sound/${name}.ogg`);
    if (!file.ok) throw new Error(`The sound ${name} is missing.`);
    return [name, await context.decodeAudioData(await file.arrayBuffer())] as const;
  }));
  return Object.fromEntries(read) as SoundFiles;
}

/** What gives sound back: trunks near and soft, and the walls of the canyon one after the other. */
export const ECHOES: readonly Omit<EchoInput, 'rate'>[] = [
  { seconds: 1.1, dark: 0.75, walls: [] },
  { seconds: 2.8, dark: 0.55, walls: [{ after: 0.16, strong: 0.8 }, { after: 0.34, strong: 0.5 }, { after: 0.61, strong: 0.3 }] },
];

/** For each world, in the order of WORLDS. */
interface Levels { wind: Shares; canyon: Shares; brush: Shares; wood: Shares; walls: Shares }
const LEVELS: Levels = {
  wind: [0.4, 0.62, 0.12, 0.34, 0.2],
  canyon: [0, 0, 0.5, 0, 0.12],
  // How much high grass is on the way.
  brush: [0.55, 1, 0.1, 0.5, 0.3],
  wood: [0.34, 0.05, 0.1, 0.16, 0.5],
  walls: [0, 0, 0.5, 0, 0],
};
const AIR = 0.2;
/** Seconds in which a bed goes to a new level. */
const SLOW = 0.4;
/** A longer step of the clock is a jump: nothing that lies between is heard. */
const JUMP = 0.3;
/** Seconds between two brushes through grass. */
const BRUSH_REST = 0.42;

/** Metres before the chase at which an animal calls. */
const CALL_AHEAD = 24;

/** The feet of an animal. */
interface Tread { take: TakeName; gain: number }
const PAWS: Tread = { take: 'paws', gain: 0.42 };
const HOOVES: Tread = { take: 'hooves', gain: 0.3 };

/** What an animal did in the frame before. */
interface Heard { stands: boolean[]; high: number }
const heardNothing = (): Heard => ({ stands: LEGS.map(() => true), high: 0 });

/** The sound of the chase. Each sound has a cause in the picture: a foot that lands, a breath of a stride, a bird in a tree. */
export class ChaseSound {
  private readonly out: AudioOut;
  private readonly files: SoundFiles;
  private readonly beds: Record<BedName, AudioParam>;
  private readonly echoes: AudioParam[];
  private readonly lion = heardNothing();
  private readonly gazelle = heardNothing();
  private readonly mouth: SoundPlace = { x: 0, y: 0, s: 0 };
  private readonly shares: Shares = [0, 0, 0, 0, 0];
  private seconds = 0;
  private phase = 0;
  private lunged = 0;
  private brushed = 0;
  private cell = Number.NaN;
  /** Counts the sounds, so that two in a row are never the same recording. */
  private turn = 0;

  constructor(out: AudioOut, files: SoundFiles, echoes: readonly Float32Array<ArrayBuffer>[]) {
    this.out = out;
    this.files = files;
    this.beds = { wind: out.addBed(files.wind), air: out.addBed(files.air), canyon: out.addBed(files.canyon) };
    this.echoes = echoes.map((samples) => out.addEcho(samples));
  }

  /** After the picture of this moment is set. */
  at(seconds: number, chase: Chase, camera: Camera): void {
    const passed = seconds - this.seconds;
    this.seconds = seconds;
    const jumped = passed < 0 || passed > JUMP;
    sharesAt(chase.s, this.shares);
    this.out.hear(camera);
    this.setBeds();
    this.listenTo(chase.lion, this.lion, PAWS, jumped);
    this.listenTo(chase.gazelle, this.gazelle, HOOVES, jumped);
    this.listenToLion(chase.lion, jumped);
    this.listenToOthers(chase.s, jumped);
  }

  private level(of: Shares): number {
    let sum = 0;
    for (let k = 0; k < of.length; k++) sum += of[k] * this.shares[k];
    return sum;
  }

  private setBeds(): void {
    const now = this.out.context.currentTime;
    // Slow gusts.
    const gust = 0.8 + 0.2 * Math.sin(this.seconds * 0.37) * Math.sin(this.seconds * 0.23 + 1);
    this.beds.wind.setTargetAtTime(this.level(LEVELS.wind) * gust, now, SLOW);
    this.beds.canyon.setTargetAtTime(this.level(LEVELS.canyon), now, SLOW);
    this.beds.air.setTargetAtTime(AIR * (1.6 - gust * 0.6), now, SLOW);
    this.echoes[0].setTargetAtTime(this.level(LEVELS.wood), now, SLOW);
    this.echoes[1].setTargetAtTime(this.level(LEVELS.walls), now, SLOW);
  }

  private play(take: TakeName, place: SoundPlace, { gain, near = 4, echo = 0.25, rate = 1 }: { gain: number; near?: number; echo?: number; rate?: number }): void {
    const { count, seconds } = TAKES[take];
    this.turn++;
    // It goes through all recordings, and a small change of the tone hides that they come again.
    const from = (this.turn % count) * seconds;
    const tone = 0.95 + 0.1 * hash(this.turn, 3, 17);
    this.out.play({ buffer: this.files[take], from, seconds, gain: gain * (0.8 + 0.4 * hash(this.turn, 5, 17)), rate: rate * tone, echo, near }, place);
  }

  private listenTo(runner: Runner, heard: Heard, { take, gain }: Tread, jumped: boolean): void {
    heard.high = Math.max(heard.high, runner.rhythm.high(runner.s));
    for (let k = 0; k < LEGS.length; k++) {
      const foot = runner.feet[LEGS[k]];
      const stands = foot.through <= 1;
      const lands = stands && !heard.stands[k];
      heard.stands[k] = stands;
      if (!lands || jumped) continue;
      const isWet = foot.y < WATER;
      this.play(isWet ? 'splash' : take, foot, { gain: isWet ? gain * 0.9 : gain });
      // The first foot after a high leap takes the whole weight.
      if (heard.high > 0.25 && runner.rhythm.high(runner.s) < heard.high * 0.5) {
        this.play(isWet ? 'splash' : 'landing', foot, { gain: gain * 1.5, rate: isWet ? 0.72 : 1 });
        heard.high = 0;
      }
    }
  }

  /** The lion breathes out with each stride, when the front feet take its weight, and snarls when it strikes. Its chest parts the grass. */
  private listenToLion(lion: Runner, jumped: boolean): void {
    const { mouth, phase } = this;
    mouth.x = lion.x + Math.cos(lion.yaw) * LION.nose;
    mouth.y = lion.y + 0.95;
    mouth.s = lion.s + LION.nose;
    this.phase = lion.phase;
    const front = LION.beats.leftFront;
    const lunge = lion.rhythm.lunge(lion.s);
    const strikes = lunge > 0.25 && this.lunged <= 0.25;
    this.lunged = lunge;
    if (jumped) return;
    if (strikes) this.play('snarl', mouth, { gain: 0.85, near: 5, echo: 0.5 });
    if (lunge === 0 && phase < front && lion.phase >= front) this.play('breath', mouth, { gain: 0.3, near: 3, echo: 0.1 });
    if (this.seconds - this.brushed < BRUSH_REST || lion.rhythm.high(lion.s) > 0.1) return;
    this.brushed = this.seconds;
    const high = this.level(LEVELS.brush);
    if (hash(Math.floor(lion.s), 9, 17) < high) this.play('grass', mouth, { gain: 0.3 * high, echo: 0 });
  }

  /** An animal calls when the chase comes near to its place. */
  private listenToOthers(s: number, jumped: boolean): void {
    const cell = Math.floor((s + CALL_AHEAD) / CALL_STEP);
    if (cell === this.cell) return;
    this.cell = cell;
    const caller = jumped ? null : callerOf(cell);
    if (caller) this.play(caller.take, caller.place, { ...caller, echo: 0.9 });
  }
}
