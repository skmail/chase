import type { AudioOut, SoundPlace, Source } from '../../engine/audio/audio-out.ts';
import type { EchoInput } from '../../engine/audio/echo.ts';
import type { Camera } from '../../engine/camera/camera.ts';
import { CUB, GAZELLE, LION, LIONESS } from '../chase/build.ts';
import type { Chase } from '../chase/chase.ts';
import { CHARGE, POUNCE, START } from '../chase/entrance-times.ts';
import { RUNS_FROM, stalkOf } from '../chase/entrance.ts';
import { beatAt, beatsAt, HEART, SECOND_BEAT, TWIG } from '../chase/heart.ts';
import { heldAt, watchedAt, wayAfter } from '../chase/dive.ts';
import type { Runner } from '../chase/runner.ts';
import { GROUP_STEP, groupOf } from '../life/herds.ts';
import { SPECIES } from '../life/kinds.ts';
import { breaksOutAt, LANE, PACE as HERD_PACE, RUN, runAfter, stampedesIn } from '../life/stampede.ts';
import { hash, mix, smooth } from '../world/noise.ts';
import { fallOf, riverNear } from '../world/forms.ts';
import { waterAt, wayX } from '../world/land.ts';
import { SPEED } from '../chase/story.ts';
import { sharesAt, type Shares } from '../world/worlds.ts';
import { CALL_STEP, callerOf } from './callers.ts';
import { Flights } from './flights.ts';
import { Footfalls, type Footfall } from './footfalls.ts';
import { morningBetween } from './morning.ts';
import { Score } from './score.ts';
import { BEDS, MUSIC, TAKES, WATERS, type BedName, type MusicName, type TakeName, type WaterName } from './takes.ts';
import { callsBetween } from './voices.ts';

type Name = TakeName | BedName | WaterName | MusicName;
export type SoundFiles = Record<Name, AudioBuffer>;
const NAMES: readonly Name[] = [...(Object.keys(TAKES) as TakeName[]), ...BEDS, ...WATERS, ...MUSIC];

/** A server can answer with a page in place of a file that is not there. */
const isThere = (file: Response): boolean => file.ok && !file.headers.get('content-type')?.includes('text/html');

/** The public code comes without the sounds, see docs/sounds.md: then the game is silent. One sound that is missing or broken is silent too, and never stops the game. */
export async function readSounds(context: BaseAudioContext): Promise<SoundFiles> {
  const silence = new AudioBuffer({ length: context.sampleRate, sampleRate: context.sampleRate });
  if (!isThere(await fetch(`/sound/${NAMES[0]}.ogg`))) return Object.fromEntries(NAMES.map((name) => [name, silence])) as SoundFiles;
  const read = await Promise.all(NAMES.map(async (name) => {
    try {
      const file = await fetch(`/sound/${name}.ogg`);
      if (!isThere(file)) throw new Error('The server does not have it.');
      return [name, await context.decodeAudioData(await file.arrayBuffer())] as const;
    } catch (error) {
      console.error(`[sound] ${name} is silent.`, error);
      return [name, silence] as const;
    }
  }));
  return Object.fromEntries(read) as SoundFiles;
}

/** What gives sound back: trunks near and soft, and the walls of the canyon one after the other. */
export const ECHOES: readonly Omit<EchoInput, 'rate'>[] = [
  { seconds: 1.1, dark: 0.75, walls: [] },
  { seconds: 2.8, dark: 0.55, walls: [{ after: 0.16, strong: 0.8 }, { after: 0.34, strong: 0.5 }, { after: 0.61, strong: 0.3 }] },
];

/** The level of each bed in each world, in the order of WORLDS. The first five are the life of one world each. */
const BED_LEVELS: Record<Exclude<BedName, 'morning'>, Shares> = {
  forest: [0.27, 0, 0, 0, 0],
  grassland: [0, 0.29, 0, 0, 0],
  canyon: [0, 0, 0.31, 0, 0],
  marsh: [0, 0, 0, 0.34, 0],
  twilight: [0, 0, 0, 0, 0.27],
  // The crowns of the trees.
  trees: [0.17, 0.06, 0, 0.06, 0.12],
  air: [0.1, 0.15, 0.15, 0.11, 0.08],
};
/** The morning before the chase, and the part of the other beds that is heard in it. It goes over into the chase within some seconds. */
const MORNING = { gain: 0.3, others: 0.45, from: CHARGE - 0.5, to: CHARGE + 4 };
const ECHO_LEVELS: readonly Shares[] = [[0.34, 0.05, 0.1, 0.16, 0.5], [0, 0, 0.5, 0, 0]];
/** How often a foot comes down on twigs. */
const TWIGS: Shares = [0.4, 0.06, 0, 0.08, 0.35];
/** What lies under the feet in each world. The rest is earth. */
const GROUNDS = { grass: [0.5, 0.72, 0, 0.25, 0.45], sand: [0, 0.2, 0.84, 0, 0], mud: [0, 0, 0, 0.6, 0], rock: [0, 0, 0.16, 0, 0] } as const satisfies Partial<Record<Ground, Shares>>;
type Ground = 'earth' | 'grass' | 'sand' | 'mud' | 'rock';
/** Metres of the way with one ground: a few strides sound the same, and then others. */
const PATCH = 7;
/** Beside water lie stones, so many metres over it and below. In a marsh there is only mud. */
const STONES = { low: -0.1, high: 0.5, often: 0.6, marsh: 0.4 };
/** How often a leg goes through grass that is high enough to be heard, and the least seconds between two of them: more of them run together into a hiss. */
const GRASS: Shares = [0.45, 0.9, 0.05, 0.6, 0.4];
const SWISH = { gain: 0.2, apart: 1.7, late: 0.03 };
/** Running water: its level, the metres up to which it is loudest, and the metres of the way at which it is not heard any more. */
const WATER = { fall: { gain: 1.5, near: 20, far: 170 }, river: { gain: 1, near: 6, far: 70 } };
const SLOW = 0.4;
/** The long flat rock from which a lion dives: a paw on it is that much louder than on the ground. high: metres from which a foot is on it. */
const ON_ROCK = { gain: 2.2, high: 0.3 };

/** Seconds that a sound is planned ahead: longer than a slow picture and the way to a wireless loudspeaker. */
const AHEAD = 0.35;
/** The same for the feet of a lion that the player leads: only a slow picture, because its next leap is not known earlier. */
const LED = 0.12;
/** A picture is seen about so many pictures after its moment was computed. */
const SEEN_AFTER = 1.5;
/** A longer step of the clock is a jump: nothing that lies between is heard. */
const JUMP = 0.3;
/** Metres before the chase at which an animal calls. */
const CALL_AHEAD = 24;
/** Metres of gap at which the lion puffs: it has come near again. */
const PUFF_AT = 2.6;

/** Recordings of a breath that are air and not a thud. */
const ALIKE: Partial<Record<TakeName, readonly number[]>> = { breath: [2] };
/** The voice of an attack: the lion roars and the lioness snarls. A strike that another one follows within `soon` seconds is only the first try, and softer. Then the cub does it like its mother. */
const ATTACK = { gain: 0.95, near: 7, soon: 3.5, first: 0.45, answer: 0.5, cub: { gain: 0.9, after: 1.05 } };
/** Seconds before the middle of a leap of the player at which the voice begins, as in a strike of the story. */
const VOICE_FIRST = 0.2;

/** Wings that are heard of one flock, the seconds between them, and how fast they beat: herons slowly, crows and ducks faster. */
const FLOCK = { most: 5, apart: 0.13, gain: 0.62, beat: { ground: 0.95, water: 1.1, shallows: 0.68, air: 1 } } as const;
/** The heart of the lion, and the part to which the rest of the wood goes down. */
const BEAT = { gain: 0.3, hush: 0.14 };

/** While the lion hangs in the air over the rock, the world holds its breath: the part of its sound that is left, and how fast it goes and comes back. */
const HELD = { left: 0.22, fast: 0.05 };

/** The voices of the entrance, in seconds of the chase. */
const ENTRANCE: readonly { at: number; take: TakeName; who: 'lion' | 'gazelle'; gain: number }[] = [
  { at: START + 1.2, take: 'breath', who: 'lion', gain: 0.35 }, { at: START + 4.6, take: 'breath', who: 'lion', gain: 0.3 },
  { at: TWIG, take: 'twigs', who: 'lion', gain: 0.42 }, { at: TWIG + 0.6, take: 'snort', who: 'gazelle', gain: 0.4 }, { at: POUNCE - 0.65, take: 'breath', who: 'lion', gain: 0.22 },
  { at: POUNCE, take: 'breath', who: 'lion', gain: 0.5 }, { at: POUNCE + 0.5, take: 'wings', who: 'gazelle', gain: 0.6 },
  { at: POUNCE + 1, take: 'landing', who: 'lion', gain: 0.35 },
  // The whole wood wakes up.
  { at: POUNCE + 0.2, take: 'caw', who: 'gazelle', gain: 0.3 }, { at: POUNCE + 0.45, take: 'bark', who: 'gazelle', gain: 0.45 }, { at: POUNCE + 0.95, take: 'bleat', who: 'gazelle', gain: 0.3 },
  { at: POUNCE + 1.35, take: 'bark', who: 'gazelle', gain: 0.35 }, { at: POUNCE + 1.6, take: 'caw', who: 'gazelle', gain: 0.2 }, { at: POUNCE + 1.75, take: 'breath', who: 'lion', gain: 0.3 }, { at: CHARGE - 0.55, take: 'snort', who: 'gazelle', gain: 0.5 },
];
const HERD = { animals: 14, strides: 6 };
/** Animals of a herd that are heard one by one. */
const THUNDER = { animals: 11, gain: 1.05, near: 13 };
/** The two hooves of a stride that are heard from far, as parts of the stride: close together, and then the flight without a sound. An even beat would be a train. */
const GALLOP = [0, 0.2] as const;

/** How loud each foot is in a gallop. The foot that leads speaks and the others whisper: so one hears the beat of a gallop, and not a rattle. */
const SPEAKS: Record<Footfall['leg'], number> = { leftFront: 1, rightFront: 0.6, rightHind: 0.5, leftHind: 0.3 };

/** Metres from the camera at which a step of the chase is as loud as its recording. The camera is mostly 12 to 18 m away, and nearer in a close picture. */
const STEP = 10;

interface Tread { runner: Runner; height: Chase['land']['height']; falls: Footfalls; foot: 'paw' | 'hoof'; gain: number; /** How much higher its steps and its breath sound: a small animal is quick and light. */ quick?: number; mouth: SoundPlace; /** Up to this second its steps are planned. */ planned: number }
/** Metres behind the story at which a fresh lion is beside the camera. */
const GREETS_AT = 7;

interface Tone { gain: number; near?: number; /** A step: see `Shot`. */ isClose?: boolean; echo?: number; rate?: number; after?: number }

/** The sound of the chase. Each sound has a cause: a foot that lands, a breath of a stride, a bird in a tree. */
export class ChaseSound {
  private readonly out: AudioOut;
  private readonly files: SoundFiles;
  private readonly beds: readonly (readonly [name: BedName, level: AudioParam])[];
  private readonly echoes: readonly AudioParam[];
  private readonly lion: Tread;
  private lioness!: Tread;
  private readonly gazelle: Tread;
  private cub!: Tread;
  /** The lion while it creeps, until it breaks out. */
  private readonly stalk = new Footfalls('lion', stalkOf(LION));
  private readonly shares: Shares = [0, 0, 0, 0, 0];
  private seconds = 0;
  /** Up to this second everything is planned. */
  private planned = 0;
  /** Seconds of a picture, as a calm mean. */
  private picture = 1 / 60;
  private readonly chase: Chase;
  /** The place of the last leap of the player that was heard. */
  private leapt = 0;
  private readonly score: Score;
  private readonly flights = new Flights();
  private readonly fall: Source;
  private readonly river: Source;
  private readonly bed = { d: 0, s: 0, y: 0 };
  private gap = 0;
  /** The lion that is behind the gazelle now, and how tired it is. */
  private hunter: Tread;
  private weary = 0;
  /** Metres that each lion was behind the story in the last picture. */
  private readonly behind = { lion: 0, lioness: 0 };
  private cell = Number.NaN;
  /** The second of the last leg that went through the grass. */
  private swished = 0;
  /** Counts the sounds, and those of each kind: all its recordings are heard before one comes again. */
  private turn = 0;
  private readonly turns = new Map<TakeName, number>();

  constructor(out: AudioOut, files: SoundFiles, { echoes, chase }: { echoes: readonly Float32Array<ArrayBuffer>[]; chase: Chase }) {
    this.out = out;
    this.chase = chase;
    this.files = files;
    this.beds = BEDS.map((name) => [name, out.addBed(files[name])] as const);
    this.score = new Score(out, files);
    this.fall = out.addSource(files.waterfall, WATER.fall.near);
    this.river = out.addSource(files.river, WATER.river.near);
    this.echoes = echoes.map((samples) => out.addEcho(samples));
    this.lion = { runner: chase.lion, height: chase.land.height, falls: new Footfalls('lion', LION, { runsFrom: RUNS_FROM.lion, added: chase.lion.added, place: (at) => chase.placeSoon('lion', at) }), foot: 'paw', gain: 0.32, mouth: { x: 0, y: 0, s: 0 }, planned: 0 };
    this.gazelle = { runner: chase.gazelle, height: chase.land.height, falls: new Footfalls('gazelle', GAZELLE, { runsFrom: RUNS_FROM.gazelle }), foot: 'hoof', gain: 0.55, mouth: { x: 0, y: 0, s: 0 }, planned: 0 };
    this.hunter = this.lion;
    this.meet(chase);
  }

  /** Call it again when the chase has met its lioness, see `Chase.meet`. */
  meet(chase: Chase): void {
    this.lioness = { runner: chase.lioness, height: chase.land.height, falls: new Footfalls('lioness', LIONESS, { added: chase.lioness.added, place: (at) => chase.placeSoon('lioness', at) }), foot: 'paw', gain: 0.35, mouth: { x: 0, y: 0, s: 0 }, planned: 0 };
    this.cub = { runner: chase.cub, height: chase.land.height, falls: new Footfalls('lioness', CUB, { place: (at) => chase.placeSoon('cub', at) }), foot: 'paw', gain: 0.1, quick: 1.35, mouth: { x: 0, y: 0, s: 0 }, planned: 0 };
  }

  /** After the picture of this moment is set. */
  at(seconds: number, chase: Chase, camera: Camera): void {
    const passed = seconds - this.seconds;
    this.seconds = seconds;
    const jumped = passed < 0 || passed > JUMP;
    if (jumped) this.swished = this.planned = this.lion.planned = this.lioness.planned = this.gazelle.planned = this.cub.planned = seconds;
    else this.picture += (passed - this.picture) * 0.1;
    sharesAt(chase.s, this.shares);
    this.flights.move(chase.seconds);
    this.out.hear(camera);
    this.score.at(seconds, this.shares, chase.gap);
    this.setBeds();
    this.setWaters(chase.s);
    this.hunter = chase.hunter.run === chase.lion ? this.lion : this.lioness;
    this.weary = chase.hunter.weary;
    for (const tread of [this.lion, this.lioness, this.gazelle, this.cub]) this.setMouth(tread);
    for (const tread of [this.lion, this.lioness, this.gazelle, this.cub]) this.planSteps(tread, seconds + (tread !== this.gazelle && chase.hand.isHeld ? LED : AHEAD));
    this.plan(seconds + AHEAD);
    this.hearLeap();
    if (!jumped && chase.gap < PUFF_AT && this.gap >= PUFF_AT) this.play('breath', this.hunter.mouth, { gain: 0.6, near: 5, echo: 0.4 });
    this.gap = chase.gap;
    this.greet('lion', chase.lead - chase.lion.s, jumped || seconds < CHARGE + 4);
    this.greet('lioness', chase.lead - chase.lioness.s, jumped);
    this.listenToOthers(chase.s, jumped);
  }

  /** A fresh lion comes past the camera with a strong breath. The tired one falls back, and says nothing. */
  private greet(who: 'lion' | 'lioness', behind: number, isQuiet: boolean): void {
    if (!isQuiet && behind < GREETS_AT && this.behind[who] >= GREETS_AT) this.play('breath', this[who].mouth, { gain: 0.6, near: 9, echo: 0.4, rate: who === 'lion' ? 0.85 : 1.05 });
    this.behind[who] = behind;
  }

  private level(of: Shares): number {
    let sum = 0;
    for (let k = 0; k < of.length; k++) sum += of[k] * this.shares[k];
    return sum;
  }

  private setBeds(): void {
    const now = this.out.context.currentTime;
    // Slow gusts in the crowns.
    const gust = 0.75 + 0.25 * Math.sin(this.seconds * 0.37) * Math.sin(this.seconds * 0.23 + 1);
    const hush = 1 - (1 - BEAT.hush) * smooth(TWIG, TWIG + 0.4, this.seconds) * smooth(POUNCE + 0.15, POUNCE - 0.05, this.seconds);
    const held = heldAt(this.seconds) ** 2;
    const morning = smooth(MORNING.to, MORNING.from, this.seconds);
    for (const [name, level] of this.beds) {
      const loud = name === 'morning' ? MORNING.gain * morning : this.level(BED_LEVELS[name]) * (name === 'trees' ? gust : 1) * mix(1, MORNING.others, morning);
      // The wood falls silent faster than it wakes up.
      level.setTargetAtTime(loud * hush * mix(1, HELD.left, held), now, held > 0.02 ? HELD.fast : hush < 1 ? SLOW * 0.3 : SLOW);
    }
    for (const [k, level] of this.echoes.entries()) level.setTargetAtTime(this.level(ECHO_LEVELS[k]), now, SLOW);
  }

  private setWaters(s: number): void {
    const now = this.out.context.currentTime;
    const { fall, river, bed } = this;
    const at = fallOf(s);
    fall.place.x = wayX(at.s) + at.d;
    fall.place.y = at.foot + 1;
    fall.place.s = at.s;
    // Another fall takes the source only where none is heard.
    fall.level.setTargetAtTime(WATER.fall.gain * smooth(WATER.fall.far, WATER.fall.far * 0.5, Math.abs(at.s - s)), now, SLOW);
    const isNear = riverNear(s, bed);
    if (isNear) {
      river.place.x = wayX(bed.s) + bed.d;
      river.place.y = bed.y;
      river.place.s = bed.s;
    }
    river.level.setTargetAtTime(isNear ? WATER.river.gain * smooth(WATER.river.far, WATER.river.far * 0.4, Math.abs(bed.s - s)) : 0, now, SLOW);
  }

  private setMouth({ runner, mouth }: Tread): void {
    mouth.x = runner.x + Math.cos(runner.yaw) * runner.build.nose;
    mouth.y = runner.y + 0.95;
    mouth.s = runner.s + runner.build.nose;
  }

  private play(take: TakeName, place: SoundPlace, { gain, near = 4, isClose = false, echo = 0.25, rate = 1, after = 0 }: Tone): void {
    const { count, seconds } = TAKES[take];
    this.turn++;
    // It goes through all recordings, and a small change of the tone hides that they come again.
    const alike = ALIKE[take];
    const turn = (this.turns.get(take) ?? 0) + 1;
    this.turns.set(take, turn);
    const from = (alike ? alike[turn % alike.length] : turn % count) * seconds;
    const tone = 0.95 + 0.1 * hash(this.turn, 3, 17);
    this.out.play({ buffer: this.files[take], from, seconds, gain: gain * (0.8 + 0.4 * hash(this.turn, 5, 17)), rate: rate * tone, echo, near, isClose, after }, place);
  }

  private planSteps(tread: Tread, until: number): void {
    if (until <= tread.planned) return;
    // The lioness and her cub wait where nobody sees or hears them.
    if (until > CHARGE || tread === this.lion || tread === this.gazelle) tread.falls.between(tread.planned, until, (fall) => this.land(tread, fall));
    tread.planned = until;
  }

  /** The hunter strikes so many seconds from now, and the gazelle answers. */
  private attack(after: number, isFirst: boolean): void {
    const { hunter, lioness, cub, gazelle } = this;
    const { gain, near, first, answer } = ATTACK;
    this.score.makeWay(this.seconds + after);
    this.play(hunter === lioness ? 'growl' : 'roar', hunter.mouth, { gain: gain * (isFirst ? first : 1), near, echo: 0.7, after });
    this.play('snort', gazelle.mouth, { gain: 1, near: 6, echo: 0.3, after: after + answer });
    if (hunter === lioness && !isFirst) this.play('cub', cub.mouth, { gain: ATTACK.cub.gain, near: 6, echo: 0.4, after: after + ATTACK.cub.after });
  }

  /** The lion takes a breath for a leap of the player, and near the gazelle it roars. */
  private hearLeap(): void {
    const { chase, hunter: { runner, mouth } } = this;
    const leap = runner.added.at(-1);
    if (!leap || leap.s === this.leapt) return;
    this.leapt = leap.s;
    if (leap.lunge) this.attack(Math.max((leap.s - chase.lead) / SPEED - VOICE_FIRST, 0), false);
    else this.play('breath', mouth, { gain: 1, near: 5, echo: 0.4 });
  }

  /** Plans everything until a second that is not seen yet. */
  private plan(until: number): void {
    const from = this.planned;
    if (until <= from) return;
    this.planned = until;
    const strike = this.hunter.falls;
    if (from < CHARGE + 4) this.planEntrance(from, until);
    // The animals beside the way live by the clock of the chase, which stands nearly still in each dive.
    const [since, to] = [wayAfter(from) / SPEED, wayAfter(until) / SPEED];
    this.planHerd(since, to);
    this.planFlocks(since, to);
    for (const { take, at, place, gain, near, rate } of callsBetween(this.gazelle.runner.s, since, to)) this.play(take, place, { gain, near, rate, echo: 0.6, after: this.waitForLife(at) });
    for (const { take, at, place, gain, near, rate } of this.flights.between(this.gazelle.runner.s, since, to)) this.play(take, place, { gain, near, rate, echo: 0.5, after: this.waitForLife(at) });
    const at = strike.strikeBetween(from, until);
    if (at === null) return;
    this.attack(this.wait(at), strike.strikeBetween(at + 0.1, at + ATTACK.soon) !== null);
  }

  private planEntrance(from: number, until: number): void {
    if (from < POUNCE) this.stalk.between(from, Math.min(until, POUNCE), ({ leg, s, at }) => { if (leg.endsWith('Front')) this.sneak(s, at); });
    for (const { at, take, gain, near, place } of morningBetween(from, until, this.gazelle.runner.s)) this.play(take, place, { gain, near, echo: 0.8, after: this.wait(at) });
    for (const { at, take, who, gain } of ENTRANCE) if (at > from && at <= until) this.play(take, this[who].mouth, { gain, near: 6, echo: 0.5, after: this.wait(at) });
    this.planHeart(from, until);
    // The hooves of the whole herd, near at first and then away between the trees.
    for (let one = 0; one < HERD.animals; one++) {
      const starts = POUNCE + 0.25 + hash(one, 3, 23) * 0.7;
      this.gallop({ one, starts, strides: HERD.strides, from, until }, (at) => {
        const s = RUNS_FROM.gazelle + 3 + (at - POUNCE) * 8 + hash(one, 1, 23) * 9;
        const x = this.gazelle.runner.wayAt(s) + (hash(one, 2, 23) - 0.5) * 15;
        const fades = 1 - (at - starts) / 3.4;
        this.play('hoof-earth', { x, y: this.gazelle.height(x, s), s }, { gain: 0.26 * Math.max(fades, 0), near: 9, echo: 0.6, rate: 0.75 + 0.3 * hash(one, 4, 23), after: this.wait(at) });
      });
    }
  }

  /** One step of a cat that hunts. Its hind paw comes down in the print of the front paw without a sound, so only the front paws are heard: few steps, and each one is clear. */
  private sneak(s: number, at: number): void {
    const { runner, height } = this.lion;
    const place: SoundPlace = { x: runner.wayAt(s), y: 0, s };
    place.y = height(place.x, s);
    // First the pad finds the ground, then the leg goes on through the leaves.
    this.play('paw-earth', place, { gain: 0.24, near: 6, isClose: true, echo: 0.2, rate: 0.85, after: this.wait(at) });
    this.play('swish', place, { gain: 0.3, near: 6, isClose: true, echo: 0.1, rate: 0.8, after: this.wait(at) + 0.12 });
    if (hash(this.turn, 21, 17) < 0.3) this.play('twigs', place, { gain: 0.1, near: 6, isClose: true, echo: 0.3, rate: 0.8, after: this.wait(at) + 0.12 });
  }

  /** The hooves of one animal of a herd between two moments. Each has its own stride, and no two strides are the same. */
  private gallop({ one, starts, strides, from, until }: { one: number; starts: number; strides: number; from: number; until: number }, heard: (at: number) => void): void {
    const long = 0.42 + 0.13 * hash(one, 5, 23);
    const first = Math.max(Math.floor((from - starts) / long) - 1, 0);
    for (let k = first; k < strides && starts + k * long <= until; k++) for (const [hoof, beat] of GALLOP.entries()) {
      const at = starts + (k + beat + 0.07 * (hash(k * 2 + hoof, one, 37) - 0.5)) * long;
      if (at > from && at <= until) heard(at);
    }
  }

  /** Two low, soft beats, faster and faster until the pounce. */
  private planHeart(from: number, until: number): void {
    if (until < HEART.from || from > POUNCE) return;
    for (let k = Math.max(Math.ceil(beatsAt(Math.max(from, HEART.from))), 0); k < beatsAt(POUNCE); k++) {
      const at = beatAt(k);
      if (at <= from) continue;
      if (at > until) return;
      this.play('heart', this.lion.mouth, { gain: BEAT.gain, near: 6, echo: 0, rate: 0.85, after: this.wait(at) });
      this.play('heart', this.lion.mouth, { gain: BEAT.gain * 0.6, near: 6, echo: 0, after: this.wait(at) + SECOND_BEAT });
    }
  }

  /** The wings of each flock at the moment when it flies up: a few birds near the way stand for all of them, and large ones beat lower. */
  private planFlocks(from: number, until: number): void {
    const { runner, height } = this.gazelle;
    for (let cell = Math.floor(runner.s / GROUP_STEP) - 2; cell <= runner.s / GROUP_STEP + 3; cell++) {
      const group = groupOf(cell);
      const [id, birds] = group?.band.who[0] ?? [];
      if (!group || !birds || !SPECIES.some((one) => one.id === id && one.climb > 0)) continue;
      for (let one = 0; one < Math.min(birds / 3, FLOCK.most); one++) {
        const at = group.fleeS / SPEED + 0.05 + one * FLOCK.apart + hash(one, cell, 47) * 0.08;
        if (at <= from || at > until) continue;
        const s = group.s + (hash(one, cell, 53) - 0.2) * 9;
        const x = wayX(s) + group.d;
        this.play('wings', { x, y: height(x, s) + 1.2, s }, { gain: FLOCK.gain, near: 7, echo: 0.5, rate: FLOCK.beat[group.band.on] + 0.12 * hash(one, cell, 59), after: this.waitForLife(at) });
      }
    }
  }

  /** The thunder of a herd that runs beside the chase. */
  private planHerd(from: number, until: number): void {
    const { runner, height } = this.gazelle;
    for (const herd of stampedesIn(runner.s - RUN, runner.s + LANE.long + 40)) {
      const starts = breaksOutAt(herd);
      for (let one = 0; one < THUNDER.animals; one++) this.gallop({ one: herd.number * 31 + one, starts: starts + hash(one, herd.number, 41) * 0.8, strides: 60, from, until }, (at) => {
        const way = runAfter(at - starts, HERD_PACE);
        if (way > RUN - 8) return;
        const s = herd.s + way + hash(one, herd.number, 29) * LANE.long;
        const x = wayX(s) + herd.side * (LANE.near + hash(one, herd.number, 31) * (LANE.far - LANE.near));
        // A heavy animal beats through the grass down to the hard earth.
        const ground = this.groundAt(s, Infinity);
        this.play(ground === 'grass' ? 'hoof-earth' : `hoof-${ground}`, { x, y: height(x, s), s }, { gain: THUNDER.gain * (0.6 + 0.4 * hash(one, herd.number, 61)) * smooth(RUN - 6, RUN - 48, way), near: THUNDER.near, echo: 0.4, rate: 0.7 + 0.2 * hash(one, herd.number, 43), after: this.waitForLife(at) });
      });
    }
  }

  /** Seconds from now until a moment of the chase is seen on the screen. */
  private wait(at: number): number { return at - this.seconds + this.picture * SEEN_AFTER; }

  /** The same for a moment on the clock of the chase. */
  private waitForLife(at: number): number { return this.wait(watchedAt(at * SPEED)); }

  /** What a foot steps on. `over`: metres of the ground over the water. */
  private groundAt(s: number, over: number): Ground {
    const [patch, stone] = [hash(Math.floor(s / PATCH), 7, 17), hash(Math.floor(s / PATCH), 11, 17)];
    const isMarsh = this.shares[3] > STONES.marsh;
    if (over > STONES.low && over < STONES.high) return isMarsh || stone > STONES.often ? 'mud' : 'rock';
    let luck = patch;
    for (const kind of ['grass', 'sand', 'mud', 'rock'] as const) if ((luck -= this.level(GROUNDS[kind])) < 0) return kind;
    return 'earth';
  }

  private land(who: Tread, { leg, s, at, leapt }: Footfall): void {
    const { runner, height, foot, gain, quick = 1 } = who;
    const place: SoundPlace = { x: runner.wayAt(s), y: 0, s };
    place.y = height(place.x, s);
    const after = this.wait(at);
    const water = waterAt(place.x, place.s);
    const rock = runner.under(s);
    const step = { near: STEP, isClose: true, after };
    if (rock > ON_ROCK.high) {
      // On the rock each paw is clear, also those that whisper on the ground.
      place.y += rock;
      this.play('paw-rock', place, { ...step, gain: gain * ON_ROCK.gain * Math.max(SPEAKS[leg], 0.6) });
      if (leapt > 0) this.play('boulder', place, { ...step, gain: gain * 2, echo: 0.6 });
    } else if (place.y < water) this.wade(who, { place, leg, after, deep: water - place.y, leapt });
    else {
      const ground = this.groundAt(s, place.y - water);
      this.play(`${foot}-${ground}`, place, { ...step, gain: gain * SPEAKS[leg], rate: quick });
      if (ground !== 'rock' && ground !== 'sand' && hash(this.turn, 9, 17) < this.level(TWIGS)) this.play('twigs', place, { ...step, gain: gain * 0.2 });
      if (ground === 'grass') this.brush(place, leg, at, quick);
      // The first foot after a high leap takes the whole weight.
      if (leapt > 0) this.play('landing', place, { ...step, gain: gain * 0.7 });
    }
    // A runner breathes out with each stride, when the front feet take its weight.
    if (foot === 'paw' && leg === 'leftFront') this.play('breath', who.mouth, { gain: quick > 1 ? 0.05 : 0.07 + 0.22 * this.weary, near: 3, echo: 0.1, rate: 1.15 * quick, after });
  }

  private wade({ foot, gain, quick = 1 }: Tread, { place, leg, after, deep, leapt }: { place: SoundPlace; leg: Footfall['leg']; after: number; deep: number; leapt: number }): void {
    this.play('splash', place, { gain: gain * 1.05, near: STEP, isClose: true, after, rate: (foot === 'paw' ? 0.85 : 1.1) * quick });
    if (leapt > 0) this.play('plunge', place, { gain: gain * 0.7, near: STEP, isClose: true, after });
    // Deep water flies up in front of the chest.
    if (leg === 'leftFront' && deep > 0.1) this.play('plunge', place, { gain: gain * 0.5, after, rate: 1.15 });
  }

  /** A leg goes through high grass, a moment after its foot is down. */
  private brush(place: SoundPlace, leg: Footfall['leg'], at: number, quick: number): void {
    if (!leg.endsWith('Front') || Math.abs(at - this.swished) < SWISH.apart || hash(this.turn, 13, 17) >= this.level(GRASS)) return;
    this.swished = at;
    this.play('swish', place, { gain: SWISH.gain * (quick > 1 ? 0.5 : 1), near: STEP, echo: 0.1, rate: quick, after: this.wait(at) + SWISH.late });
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
