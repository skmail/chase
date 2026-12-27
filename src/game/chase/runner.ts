import { STILL, swayOf, type Prowl, type Sway } from './prowl.ts';
import { Leg } from '../../engine/animation/leg.ts';
import { JOINT, Pose, type Bone } from '../../engine/animation/skeleton.ts';
import { keep, multiply, setAngles, turn } from '../../engine/animation/turns.ts';
import { mix, smooth } from '../world/noise.ts';
import { LEGS, type Build, type LegName } from './build.ts';
import { Climb } from './dive.ts';
import { Rhythm } from './rhythm.ts';
import { headAside, headUp } from './attention.ts';
import { besideAt, glanceAt, SPEED, type Leap, type Who } from './story.ts';

const TURN = Math.PI * 2;
const GRAVITY = 9.81;
/** Metres of the way by which long hair is behind the body in a leap. */
const FLOATS = 1.6;
/** Metres after which nothing asks for a leap any more. */
const LONG_AGO = 600;

/** The land and the way that the animals run on. All are pure functions of the place. */
export interface Land {
  /** The middle of the clearing. */
  wayX: (s: number) => number;
  /** Height of the ground. */
  height: (x: number, s: number) => number;
}

/** One foot at this moment, for everything that reacts to it. */
export interface Foot {
  /** The foot joint in the world, with `s` along the way. */
  x: number;
  y: number;
  s: number;
  /** Metres over the ground, below the toes. */
  high: number;
  /** The number of its step, and how far it is through it: below 1 it stands, from 1 to 2 it swings. */
  step: number;
  through: number;
  /** Metres that the leg was too short. */
  missed: number;
}

const target = new Float64Array(3);
const footTurn = new Float64Array(4);
const inWorld = new Float64Array(4);

/** Metres that a foot in the air is ahead of its middle. It leaves the ground and lands at the speed of the ground, stays stretched at both ends, and goes through fast between them. `far`: metres of the body in a swing. */
function swung(t: number, { stance, far, snatch }: { stance: number; far: number; snatch: number }): number {
  const end = Math.min(t, 1 - t);
  const most = stance + (far * snatch) / 2;
  if (end < snatch) return (stance + far * (end - (end * end) / (2 * snatch))) * (t < 0.5 ? -1 : 1);
  const x = (t - snatch) / (1 - 2 * snatch);
  return most * (x * x * x * (x * (x * 6 - 15) + 10) * 2 - 1);
}

/** An animal that runs: brings body, legs, neck and tail into their pose for a place on the way. A pure function of `s`. */
export class Runner {
  readonly pose: Pose;
  readonly rhythm: Rhythm;
  /** Leaps that the player added. */
  readonly added: Leap[] = [];
  readonly feet: Record<LegName, Foot>;
  /** Metres along the way. A 64-bit number, so an endless chase stays exact. The way goes along -z. */
  s = 0;
  x = 0;
  /** Height of the ground below the body. */
  y = 0;
  /** 0 to 1 in the stride. */
  phase = 0;
  /** Radians: the way that it looks, and how far it leans to the right. */
  yaw = 0;
  lean = 0;
  readonly build: Build;
  private readonly who: Who;
  private readonly land: Land;
  /** Only the lion jumps on rocks. */
  private readonly climb: Climb | null;
  private readonly legs: Record<LegName, Leg>;
  private readonly spine: { pelvis: number; back: number; chest: number; neck: number[]; head: number; tail: number[]; mane: number };

  constructor(who: Who, build: Build, bones: readonly Bone[], land: Land) {
    this.who = who;
    this.build = build;
    this.land = land;
    this.climb = who === 'lion' ? new Climb(land) : null;
    this.pose = new Pose(bones);
    this.rhythm = new Rhythm(who, build, this.added);
    const { pose } = this;
    const leg = (name: LegName) => new Leg(pose, name, name.endsWith('Front') ? build.legs.front : build.legs.hind);
    this.legs = { leftHind: leg('leftHind'), rightHind: leg('rightHind'), leftFront: leg('leftFront'), rightFront: leg('rightFront') };
    const foot = (): Foot => ({ x: 0, y: 0, s: 0, high: 0, step: 0, through: 0, missed: 0 });
    this.feet = { leftHind: foot(), rightHind: foot(), leftFront: foot(), rightFront: foot() };
    const all = (start: string) => bones.flatMap(({ name }, b) => (name.startsWith(start) ? [b] : []));
    this.spine = {
      pelvis: pose.find('pelvis'), back: pose.find('back'), chest: pose.find('chest'), neck: all('neck'), head: pose.find('head'), tail: all('tail'), mane: bones.findIndex(({ name }) => name === 'mane'),
    };
  }

  /** Where the middle of the animal is over the ground, when it is at `s`. */
  wayAt(s: number): number { return this.lineAt(s) + this.aside(s); }
  /** The same without what this one does beside the story: the camera follows this line. */
  lineAt(s: number): number { return this.land.wayX(s) + besideAt(this.who, s); }
  /** What the body does while it creeps. */
  prowl: Prowl | null = null;
  private sway: Readonly<Sway> = STILL;
  /** Metres beside the line of the story at a place. */
  aside: (s: number) => number = () => 0;

  /** Metres that the body is over the land, because it goes up on a rock or dives from it. */
  raised(s: number): number {
    const { climb } = this;
    if (!climb) return 0;
    climb.at(s).stand(this.lineAt(climb.middle));
    return climb.body(s);
  }

  /** Leaps in the next flight of the stride, if there is room for it. */
  leap(lunge: boolean): boolean {
    const { added, s } = this;
    const leap = this.rhythm.leapSoon(s, lunge);
    if (!leap) return false;
    while (added.length > 0 && added[0].s < s - LONG_AGO) added.shift();
    added.push(leap);
    return true;
  }
  /** The film goes on from another place. */
  forgetLeaps(): void { this.added.length = 0; }

  /** The same for a foot that stands at a place of its way. */
  under(way: number): number { return this.climb?.under(this.wayAt(way), way) ?? 0; }

  /** Radians to the left by which the ends of the mane are behind in a turn. */
  lateAt(s: number): number { return this.headingAt(s - 1.6) - this.headingAt(s + 0.6); }

  private headingAt(s: number): number { return Math.atan2(1, (this.wayAt(s + 0.35) - this.wayAt(s - 0.35)) / 0.7); }

  /** Radians to the right: what a turn at this speed needs. The body is slower than the way, so it takes the mean of some metres. */
  /** Metres that the body is lower than a moment before: long hair is still up there. Less than 0 while it rises. */
  fallenAt(s: number): number {
    const high = (at: number) => this.rhythm.high(at) + this.raised(at);
    return high(s - FLOATS) - high(s + FLOATS * 0.3);
  }

  private leanAt(s: number): number {
    const reach = 1.7;
    const bend = (this.wayAt(s + reach) - 2 * this.wayAt(s) + this.wayAt(s - reach)) / (reach * reach);
    const wanted = Math.atan((SPEED * SPEED * bend) / GRAVITY) * this.build.lean;
    return this.build.mostLean * Math.tanh(wanted / this.build.mostLean);
  }

  /** What moves while it creeps or stands: the end of the tail twitches, and the head goes where the eyes look. */
  idle(seconds: number): void {
    const { pose, build, sway, spine: { tail, head, neck } } = this;
    const tense = this.prowl?.tense ?? 0;
    const twitch = Math.max(Math.sin(seconds * 1.3), 0) ** 6;
    for (let i = 1; i < tail.length; i++) pose.bend(tail[i], (0.05 + (0.3 * twitch + 0.32 * tense) * (i / tail.length) ** 2) * Math.sin(seconds * 2.6 - i * 0.7) + 0.16 * tense * (i / tail.length) ** 2 * Math.sin(seconds * 9 - i * 0.8), 0, 0.05 + 0.06 * Math.sin(seconds * 0.9 - i * 0.5));
    const aside = -headAside(seconds) + 0.012 * Math.sin(seconds * 0.6);
    const up = headUp(seconds) + 0.012 * Math.sin(seconds * 2.3);
    // The neck carries most of a turn, so the mane goes with the head in one form.
    const share = 0.68 / neck.length;
    // The head stays on its aim, and the body moves behind it.
    const [yaw, roll] = [-sway.chestYaw / neck.length, -sway.chestRoll / neck.length];
    for (const joint of neck) pose.bend(joint, aside * share + yaw, roll, build.neck.low / neck.length + up * share);
    pose.bend(head, aside * 0.32, 0, build.neck.head - build.neck.low + up * 0.32);
  }

  /** `pace`: the part of the full speed that it has. It leans only as much as that needs. */
  run(s: number, pace = 1): void {
    const { rhythm, build } = this;
    this.s = s;
    rhythm.at(s);
    const strides = rhythm.strides(s);
    this.phase = strides - Math.floor(strides);
    this.x = this.wayAt(s);
    this.y = this.land.height(this.x, s) + this.raised(s);
    this.yaw = this.headingAt(s);
    // It leans into a turn a little before it: the body falls to the inside, and the feet follow.
    this.lean = ((this.leanAt(s - 0.4) + this.leanAt(s + 0.9) * 2) / 3) * pace * pace;
    this.sway = this.prowl ? swayOf(this.phase, build.beats, this.prowl) : STILL;
    this.setGround();
    this.bendBody(rhythm.high(s), rhythm.lunge(s));
    for (const leg of LEGS) this.step(leg, strides);
    this.bendNeck(rhythm.lunge(s));
    this.bendTail();
    if (this.spine.mane >= 0) this.pose.bend(this.spine.mane, 0, 0, 0.07 * Math.sin((this.phase - build.flight) * 2 * TURN));
  }

  private setGround(): void {
    const { pose: { joints, solved, ground } } = this;
    setAngles(joints, ground * JOINT, this.yaw, this.lean, 0);
    for (let k = 0; k < 4; k++) solved[ground * JOINT + k] = k === 3 ? 1 : 0;
  }

  private bendBody(leapt: number, lunge: number): void {
    const { pose, build, phase, spine, s, sway } = this;
    const beat = (at: number, times = 1) => Math.cos((phase - at) * TURN * times);
    const { height } = this.land;
    const slope = Math.atan((height(this.wayAt(s + 0.55), s + 0.55) - height(this.wayAt(s - 0.55), s - 0.55)) / 1.1);
    const climb = (this.rhythm.high(s + 0.3) - this.rhythm.high(s - 0.3) + (this.raised(s + 0.3) - this.raised(s - 0.3)) * 0.8) / 0.6;
    // The hind feet push the front up, and the front feet catch it: the body rocks once in a stride.
    const rock = build.rock * beat(build.flight - 0.2) + climb * 0.75 + slope - lunge * 0.05;
    // The back is long in one flight and round in the other one.
    const round = (1 - beat(build.flight + 0.06)) / 2;
    const coil = build.coil * (round - 0.3) * (1 - lunge * 0.4) - lunge * 0.1 + sway.bow;
    const long = build.stretch * beat(build.flight);
    const bend = (this.headingAt(s + 0.55) - this.headingAt(s - 0.55)) / 2;
    const { pelvis, back, chest } = spine;
    const at = pose.bones[pelvis].at;
    const high = -build.low + build.bob * beat(build.flight, 2) + leapt - lunge * 0.075 - 0.1 * (this.lean / build.mostLean) ** 2 + sway.high;
    // The body turns around its middle and not around the hips, and a round back lifts it there.
    const angle = rock + coil;
    const arm = at[0] - build.middle;
    pose.bend(pelvis, sway.hipYaw - bend, sway.hipRoll, angle);
    pose.shift(pelvis, (Math.cos(rock) - 1) * arm - long - build.middle + sway.ahead, Math.sin(rock) * arm + high + coil * 0.05, sway.hipSide - bend * arm);
    // Half of the way from the hips to the shoulders is in each joint of the back.
    const [yaw, roll] = [(sway.chestYaw - sway.hipYaw) / 2, (sway.chestRoll - sway.hipRoll) / 2];
    pose.bend(back, bend + yaw, roll, -coil);
    pose.shift(back, long, 0, 0);
    pose.bend(chest, bend + yaw, roll, -coil * 0.9);
    pose.shift(chest, long, 0, 0);
    pose.solve(pelvis);
    pose.solve(back);
    pose.solve(chest);
  }

  /** Brings a foot to its place: on the ground it stays where it came down, and between two steps it folds, swings through and reaches ahead. */
  private step(name: LegName, strides: number): void {
    const { rhythm, build, pose, s } = this;
    const foot = this.feet[name];
    const kind = name.endsWith('Front') ? 'front' : 'hind';
    const side = name.startsWith('right') ? 1 : -1;
    const leg = this.legs[name];
    const number = rhythm.last(name, strides);
    const now = rhythm.step(name, number);
    const next = rhythm.step(name, number + 1);
    const hip = pose.bones[leg.bones[0]].at[0] - build.middle + build.ahead[kind];
    const stands = strides <= now.up;
    let way = now.s;
    let pitch = 0;
    let lift = 0;
    let reach = 0;
    let lead = 0;
    let rock = this.under(now.s + hip);
    if (stands) {
      foot.through = (strides - now.down) / (now.up - now.down);
      pitch = -build.rollOff * smooth(0.55, 1.12, foot.through) * 1.05;
    } else {
      const t = (strides - now.up) / (next.down - now.up);
      foot.through = 1 + t;
      // Onto a rock and down from it the foot flies with the body, and only at the end it reaches for the ground.
      rock = mix(mix(rock, this.raised(s), smooth(0, 0.35, t)), this.under(next.s + hip), smooth(0.66, 1, t));
      const { stride, snatch } = build;
      const stance = build.stance[kind];
      // Beside the body, so that a foot in a long leap waits in its place. Its speed over the ground is 0 at both ends.
      way = s + swung(t, { stance, far: stride - stance * 2, snatch });
      const start = build.rollOff * smooth(0.55, 1.12, 1) * 1.05;
      pitch = -mix(start, 0, smooth(0.45, 0.95, t)) - (build.curl[kind] - start) * smooth(0.04, 0.42, t) * smooth(0.93, 0.55, t) + 0.25 * smooth(0.6, 0.85, t) * smooth(1, 0.88, t);
      lift = build.lift[kind] * (kind === 'hind' ? 6.75 * t * t * (1 - t) : (4 * t * (1 - t)) ** 1.3) + rhythm.high(s) * smooth(0, 0.08, t) * smooth(1, 0.94, t) * (kind === 'front' ? 1.15 : 1);
      // The upper leg goes first and the foot still hangs behind. Before the foot lands, the upper leg is already on its way back.
      lead = build.lead[kind] * Math.sin(Math.min(t * 1.25, 1) * TURN) * (1 - t) * 1.6;
      const tuck = rhythm.tuck(kind, s);
      lift += tuck * (kind === 'front' ? 0.2 : 0.3);
      pitch -= tuck * 0.7;
      way += tuck * (kind === 'front' ? -0.28 : 0.4);
      reach = name === 'rightFront' ? rhythm.lunge(s) : 0;
    }
    foot.step = number;
    this.place(foot, { side, kind, way: way + hip + reach * 0.45, stands });
    foot.high = lift + reach * 0.5;
    foot.y += foot.high + rock;
    pitch += reach * 0.7;

    // The toes stay on the ground while the heel comes up, so the joint goes around them.
    const { ahead, down } = build.toe;
    const [c, n] = [Math.cos(Math.min(pitch, 0)), Math.sin(Math.min(pitch, 0))];
    const back = ahead - ahead * c - down * n;
    const up = down * c - ahead * n;
    const yaw = this.headingAt(foot.s - hip);
    this.aim(foot, back, up, yaw);
    setAngles(inWorld, 0, yaw - side * 0.05, 0, pitch);
    multiply(pose.joints, pose.ground * JOINT, inWorld, 0, -1);
    keep(footTurn, 0, 4);

    this.slideBlade(leg, kind, foot.s - hip - s);
    pose.solve(leg.bones[0]);
    leg.reach(target, footTurn, lead);
    foot.missed = leg.missed;
  }

  /** The place on the ground below a foot: beside its own way, and in a fast corner a little to the outside. */
  private place(foot: Foot, { side, kind, way, stands }: { side: number; kind: 'front' | 'hind'; way: number; stands: boolean }): void {
    const { build } = this;
    foot.s = way;
    foot.x = this.wayAt(way) + side * build.narrow[kind];
    if (build.skid > 0) {
      const hard = this.leanAt(way) / build.mostLean;
      const slip = build.skid * hard * Math.abs(hard) ** 3;
      // It comes down to the inside of where it ends: the way is the mean of both.
      const t = stands ? foot.through : 1 - (foot.through - 1);
      foot.x -= slip * (smooth(0, 1, t) - 0.5);
    }
    foot.y = this.land.height(foot.x, way);
  }

  /** target = the foot joint over the ground of the body, in its own directions. */
  private aim(foot: Foot, back: number, up: number, yaw: number): void {
    const { pose: { joints, ground } } = this;
    target[0] = foot.x + Math.cos(yaw) * back - this.x;
    target[1] = foot.y + up - this.y;
    target[2] = -(foot.s - this.s) - Math.sin(yaw) * back;
    turn(joints, ground * JOINT, target, 0, -1);
    keep(target, 0, 3);
  }

  /** The shoulder blade goes along with the leg, and comes up over it when it carries. */
  private slideBlade(leg: Leg, kind: 'front' | 'hind', ahead: number): void {
    const { blade } = this.build;
    const far = Math.tanh(ahead / 0.45);
    const share = kind === 'front' ? 1 : 0.25;
    this.pose.shift(leg.bones[0], far * blade.slide * share, (1 - far * far) * blade.rise * share, 0);
  }

  private bendNeck(lunge: number): void {
    const { pose, build, phase, spine: { neck, head, chest }, who, s, rhythm } = this;
    const from = chest * JOINT;
    const { solved } = pose;
    // The head stays level while the body rocks below it: the neck takes back what the chest does.
    const tilt = 2 * Math.atan2(solved[from + 2], solved[from + 3]);
    const nod = 0.05 * Math.cos((phase - 0.62) * TURN);
    const glance = who === 'gazelle' ? glanceAt(s) : 0;
    const turnTo = (this.headingAt(s + 2.6) - this.yaw) * 0.6;
    const upright = -tilt * 0.8 + build.neck.low - lunge * 0.22 + Math.min(rhythm.high(s), 0.4) * 0.3 + Math.abs(glance) * 0.28;
    const share = 1 / neck.length;
    for (let i = 0; i < neck.length; i++) {
      // A look back starts at the shoulders and ends at the head: each joint a little.
      pose.bend(neck[i], (turnTo * 0.6 - glance * 1.75) * share, (-this.lean * 0.45 + glance * 0.25) * share, (upright + nod) * share);
    }
    pose.bend(head, turnTo * 0.4 - glance * 0.75, -this.lean * 0.35, -tilt * 0.2 - build.neck.low + build.neck.head + lunge * 0.3 - nod * 1.4);
  }

  /** The tail follows late: each joint a little later than the one before it. It goes to the other side in a turn and holds the balance. */
  private bendTail(): void {
    const { pose, build: { tail: { lift, wave, curve }, flight }, phase, spine: { tail }, s } = this;
    for (let i = 0; i < tail.length; i++) {
      const late = phase - flight - i * 0.09;
      const swing = this.leanAt(s - 0.4 - i * 0.45);
      pose.bend(tail[i], swing * (i === 0 ? 0.55 : 0.28) + 0.05 * Math.sin(late * TURN + 1), 0, (i === 0 ? -lift : curve) + wave * (i === 0 ? 1 : 0.55) * Math.sin(late * TURN));
    }
  }
}
