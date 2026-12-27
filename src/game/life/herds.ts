import { POUNCE } from '../chase/entrance-times.ts';
import { TWIG } from '../chase/heart.ts';
import { SPEED } from '../chase/story.ts';
import { isInWall } from '../world/canyon.ts';
import { isFirm } from '../world/forms.ts';
import { heightAt, waterAt, wayX } from '../world/land.ts';
import { clamp, Dice, mix, smooth } from '../world/noise.ts';
import { sharesAt, WORLDS, type WorldName } from '../world/worlds.ts';
import { stay } from './family.ts';
import { pass, type Flyby } from './flyby.ts';
import { RUN as RAN, runAfter, stampedesIn, weaveOf } from './stampede.ts';
import { BANDS, SKY, SPECIES, type Band, type Species, type SpeciesId } from './kinds.ts';

/** Metres of the way for each place of a group on the ground, and in the air. */
export const GROUP_STEP = 32;
export const SKY_STEP = 70;

/** A group beside the way: a pure function of its number, without the single animals. */
export interface Group {
  cell: number;
  band: Band;
  world: WorldName;
  /** Its middle: metres of the way, and to the side of it. */
  s: number;
  d: number;
  /** Where the chase is on its way when the first heads come up, and when the group runs or flies up. */
  alertS: number;
  fleeS: number;
}

/** Seconds from the first head that comes up to the first animal that runs. */
const ALERT = 1.7;

function groupFrom(cell: number, step: number, bandsOf: (world: WorldName) => readonly Band[]): Group | null {
  const dice = new Dice(cell, 6007 + step);
  const s = (cell + dice.between(0.3, 0.7)) * step;
  const shares = sharesAt(s);
  const most = Math.max(...shares);
  // In the change of two worlds the animals of neither one are at home.
  if (most < 0.7) return null;
  const world = WORLDS[shares.indexOf(most)];
  let luck = dice.next();
  const band = bandsOf(world).find(({ chance }) => (luck -= chance) < 0);
  if (!band) return null;
  const d = dice.between(...band.beside) * (dice.next() < 0.5 ? -1 : 1);
  const fleeS = s - band.shy;
  return { cell, band, world, s, d, fleeS, alertS: fleeS - ALERT * SPEED };
}
/** The herd of the entrance stands on both sides of the way, and it runs when the lion breaks out. No other group is near. */
const ENTRANCE = { from: 0, to: 130, s: 85.5, flees: 3.2 } as const;
const AT_START: readonly Group[] = ([[-1, 4.4], [-2, -4.6]] as const).map(([cell, d], k) => ({
  cell, world: 'forest', s: ENTRANCE.s + k * 3, d, fleeS: ENTRANCE.flees * SPEED, alertS: (ENTRANCE.flees - ALERT) * SPEED,
  band: { ...BANDS.forest[0], beside: [4, 5], who: k === 0 ? [['stag', 1, 1], ['hind', 4, 4], ['fawn', 2, 2]] : [['fallow', 3, 3], ['hind', 3, 3], ['fawn', 1, 1]] },
}));

/** The kinds that the lion sneaks up on, and the crows before them: without them there is no entrance. */
export const HERD_AT_START: readonly SpeciesId[] = [...new Set<SpeciesId>([...AT_START.flatMap(({ band }) => band.who.map(([id]) => id)), 'crow'])];

/** Crows that peck in the grass between the lion and the herd. It leaps into the middle of them, and they burst up on all sides, also past the camera. One leaves when the twig breaks. */
const FLOCK = { birds: 38, from: 74.6, long: 11, wide: 7, lane: 1, own: 7177 } as const;
export function flockAtStart(chunk: number, long: number): Member[] {
  const species = SPECIES.findIndex(({ id }) => id === 'crow');
  const kind: Species = SPECIES[species];
  const dice = new Dice(FLOCK.own, 6311);
  const birds: Member[] = [];
  for (let i = 0; i < FLOCK.birds; i++) {
    const side = i % 2 ? 1 : -1;
    const s = FLOCK.from + dice.next() * FLOCK.long;
    const d = side * (FLOCK.lane + dice.next() ** 1.4 * FLOCK.wide);
    const [x, own] = [wayX(s) + d, dice.next()];
    // Every third one comes towards us, low over the grass.
    const flight = (i % 3 === 0 ? -1 : 1) * dice.between(0.5, 1.25);
    const isScout = i === 4;
    const fleesAt = isScout ? TWIG + 0.2 : POUNCE + 0.02 + (s - FLOCK.from) * 0.05 + dice.next() * 0.5;
    if (Math.floor(s / long) === chunk) birds.push({ species, kind, on: 'ground', x, s, y: heightAt(x, s), size: dice.between(1.1, 1.35), own, facing: dice.next() * 6.28, flight: side > 0 ? flight : Math.PI - flight, far: 60, calm: kind.calm[i % 3], fleesAt, looks: isScout ? 0.3 : dice.between(0.05, 0.4) });
  }
  return birds;
}

export function groupOf(cell: number): Group | null {
  const group = groupFrom(cell, GROUP_STEP, (world) => BANDS[world]);
  if (!group || (group.s > ENTRANCE.from && group.s < ENTRANCE.to)) return null;
  for (const { s, side } of stampedesIn(group.s, group.s)) if (side * group.d > 0 && group.s < s + RAN) return null;
  return group;
}
export const groupsAtStart = (chunk: number, long: number): readonly Group[] => AT_START.filter(({ s }) => Math.floor(s / long) === chunk);
export const skyGroupOf = (cell: number): Group | null => groupFrom(cell, SKY_STEP, (world) => (SKY[world] ? [SKY[world]] : []));

/** One animal of a group. `x` and `s` are where it stands when it begins to flee. */
export interface Member {
  species: number;
  kind: Species;
  on: Band['on'];
  x: number;
  s: number;
  y: number;
  size: number;
  /** Where it looks while it is calm, and where it flees: 0 is to the right of the way, a quarter turn is along the way. */
  facing: number;
  flight: number;
  /** Metres after which its flight ends: so far its way is free. */
  far: number;
  calm: string;
  /** Seconds of the chase at which it flees, and before that the seconds in which it looks up. */
  fleesAt: number;
  looks: number;
  /** A number of its own, so that no two move in step. */
  own: number;
  /** Only for a bird that flies over the watcher: its flock, and its number there. */
  passes?: { flyby: Flyby; bird: number };
  /** Only for one that never flees: the seconds at which it greets the chase, and at which a walker is at its place. */
  stays?: { greets: number; meets: number };
  /** Only in a stampede: metres to the side of the way that it follows, and metres in a second. */
  lane?: { d: number; speed: number; /** The true length of its path at each metre of the way, with all curves. */ paths: Float32Array };
}

/** A tree or a rock: nothing stands in it or runs through it. */
export interface Block { x: number; s: number; reach: number }

/** Metres that a flight must be free, and its nearest distance to the way. */
const RUN = 42;
const WAY = 5;
const TRIES = 40;

export function isClear({ x, s }: { x: number; s: number }, angle: number, { long, body, blocks }: { long: number; body: number; blocks: readonly Block[] }): boolean {
  const [ax, as] = [Math.cos(angle), Math.sin(angle)];
  // Who stands nearer to the way runs along it at first, and then away from it.
  const close = Math.abs(x - wayX(s));
  for (const block of blocks) {
    const [bx, bs] = [block.x - x, block.s - s];
    const along = clamp(bx * ax + bs * as, 0, long);
    if ((bx - ax * along) ** 2 + (bs - as * along) ** 2 < (block.reach + body) ** 2) return false;
  }
  for (let m = 0; m <= long; m += 1.5) {
    const at = s + as * m;
    const d = x + ax * m - wayX(at);
    if (Math.abs(d) < Math.min(WAY, Math.max(close - 1.2, 2.8) + Math.max(m - 26, 0) * 0.4)) return false;
    if (sharesAt(at)[2] > 0.08 && isInWall(at, d)) return false;
  }
  return true;
}

/** The free way that is nearest to the wish: first a long one, and in a narrow place a shorter one. */
function flightFrom(place: { x: number; s: number }, wish: number, body: number, blocks: readonly Block[]): { flight: number; far: number } | null {
  for (const long of [RUN, RUN * 0.6]) for (let k = 0; k < 25; k++) {
    const angle = wish + Math.ceil(k / 2) * (k % 2 ? 0.1 : -0.1);
    if (isClear(place, angle, { long, body, blocks })) return { flight: angle, far: long };
  }
  return null;
}

/** All animals of a group. An animal that finds no free place stays away. */
export function membersOf(group: Group, blocks: readonly Block[]): Member[] {
  const { band, cell } = group;
  const dice = new Dice(cell, band.on === 'air' ? 6211 : 6101);
  const side = Math.sign(group.d);
  // On with the chase and away from the way: the camera comes nearer slowly and sees them run for some seconds.
  const ahead = cell < 0 ? dice.between(1.38, 1.5) : dice.between(1.1, 1.3);
  const wish = side > 0 ? ahead : Math.PI - ahead;
  const members: Member[] = [];
  for (const [id, least, most] of band.who) {
    const species = SPECIES.findIndex((one) => one.id === id);
    const kind: Species = SPECIES[species];
    const count = Math.round(dice.between(least, most));
    for (let i = 0; i < count; i++) {
      const found = placeIn(group, { kind, dice, wish, blocks, members });
      if (!found) continue;
      const own = dice.next();
      const size = dice.between(...band.size);
      const calm = kind.calm[Math.floor(dice.next() * kind.calm.length)];
      const facing = found.flight + dice.between(-1.5, 1.5);
      const height = heightAt(found.x, found.s);
      const y = band.on === 'water' ? waterAt(found.x, found.s) : band.on === 'air' ? height + band.high! + i * 4 : height;
      const canWalk = calm !== kind.walk || isClear(found, facing + Math.PI, { long: 9, body: kind.body, blocks });
      members.push({ ...found, species, kind, on: band.on, y, size, facing, calm: canWalk ? calm : kind.calm[0], own, fleesAt: group.fleeS / SPEED + dice.between(0, 0.65), looks: dice.between(0.9, ALERT) });
    }
  }
  return members;
}

/** Metres of water in which a heron stands: its legs come out, and its feet are wet or near the edge. */
const isShallow = (deep: number): boolean => deep > -0.12 && deep < 0.34;

function placeIn({ band, s, d }: Group, given: { kind: Species; dice: Dice; wish: number; blocks: readonly Block[]; members: readonly Member[] }): { x: number; s: number; flight: number; far: number } | null {
  const { kind, dice, wish, blocks, members } = given;
  if (band.on === 'air') return { x: wayX(s) + d, s: s + members.length * 7, flight: wish, far: RUN };
  for (let round = 0; round < TRIES; round++) {
    const wide = 2.5 + round * 0.16;
    const at = s + dice.between(-wide, wide) * 2;
    const beside = d + dice.between(-wide * 0.4, wide) * Math.sign(d);
    if (Math.abs(beside) < band.beside[0] - 1.5 || beside * d < 0) continue;
    const place = { x: wayX(at) + beside, s: at };
    if (members.some((one) => (one.x - place.x) ** 2 + (one.s - at) ** 2 < Math.max(one.kind.apart, kind.apart) ** 2)) continue;
    if (band.on === 'water' && heightAt(place.x, at) > waterAt(place.x, at) - 0.05) continue;
    if (band.on === 'shallows' && !isShallow(waterAt(place.x, at) - heightAt(place.x, at))) continue;
    if (band.on === 'ground' && !isFirm(at, beside)) continue;
    const flight = flightFrom(place, wish + dice.between(-0.12, 0.12), kind.body, blocks);
    if (flight) return { ...place, ...flight };
  }
  return null;
}

/** Seconds, metres and turns of a move of an object. */
export interface Move { seconds: number; speed: number; frames: number; first: number }
export type Moves = Readonly<Record<string, Move>>;

/** Where an animal is and what it does at one moment. Turns are counted in rounds of a move. */
export class State {
  x = 0;
  s = 0;
  /** Metres over its ground, or over the water. */
  up = 0;
  angle = 0;
  pitch = 0;
  roll = 0;
  /** It stands where it stood in the plan, so its height is known. */
  isAtHome = true;
  now = '';
  nowTurns = 0;
  before = '';
  beforeTurns = 0;
  /** The share of `now`. */
  weight = 1;
}

/** Seconds in which a flight comes to its speed. */
const START = 0.3;
/** Metres of a circle in the air. */
const CIRCLE = 15;
/** Metres that a walk goes before the animal looks up. */
const STROLL = 8;

export const fleeSpeedOf = ({ kind, size }: Member, moves: Moves): number => {
  const move = moves[kind.flee];
  return (kind.stride ? kind.stride / move.seconds * 2.4 : move.speed) * size * kind.pace;
};

function soar(member: Member, move: Move, seconds: number, out: State): void {
  const round = (move.speed * seconds) / CIRCLE / member.size + member.own * Math.PI * 2;
  const angle = round - Math.floor(round / (Math.PI * 2)) * Math.PI * 2;
  out.x = member.x + Math.cos(angle) * CIRCLE;
  out.s = member.s + Math.sin(angle) * CIRCLE;
  out.up = Math.sin(seconds * 0.4 + member.own * 9) * 1.2;
  out.angle = angle + Math.PI / 2;
  out.pitch = 0;
  out.roll = 0.42;
  out.isAtHome = false;
  out.now = out.before = 'Soar';
  out.nowTurns = out.beforeTurns = seconds / move.seconds + member.own;
  out.weight = 1;
}

/** It follows the way in its own lane, and its feet go with the ground. */
function stampede({ s, facing, size, own, kind, lane }: Member, moves: Moves, since: number, out: State): void {
  const { d, speed, paths } = lane!;
  const way = runAfter(since, speed);
  const xAt = (far: number): number => wayX(s + far) + d + weaveOf(far, own);
  out.s = s + way;
  out.x = xAt(way);
  const flight = Math.atan2(1, xAt(way + 0.5) - xAt(way - 0.5));
  out.angle = facing + (flight - facing) * smooth(0, 0.6, since);
  out.isAtHome = false;
  out.before = kind.alert;
  out.beforeTurns = own + since / moves[kind.alert].seconds;
  const flee = moves[kind.flee];
  out.now = kind.flee;
  out.nowTurns = own + mix(paths[Math.floor(way)], paths[Math.floor(way) + 1], way % 1) / (flee.speed * flee.seconds * size);
  out.weight = smooth(0, 0.3, since);
}

/** Puts an animal where it is at a moment of the chase. A pure function: each moment can be shown again. */
export function stateOf(member: Member, moves: Moves, seconds: number, out: State): void {
  const { kind, own, size, on } = member;
  if (member.passes) { pass(member, moves, seconds, out); return; }
  if (on === 'air') { soar(member, moves.Soar, seconds, out); return; }
  if (member.stays) { out.up = out.pitch = out.roll = 0; stay(member, moves, seconds, out); return; }
  const since = seconds - member.fleesAt;
  const own1 = seconds + own * 60;
  out.x = member.x;
  out.s = member.s;
  out.up = 0;
  out.pitch = out.roll = 0;
  out.angle = member.facing;
  out.isAtHome = true;
  if (since < 0) {
    const looking = since + member.looks;
    const calm = moves[member.calm];
    out.before = member.calm;
    out.beforeTurns = own1 / calm.seconds;
    // Long before it looks up it still grazes, and does not wait in the middle of a step.
    if (member.calm === kind.walk && -looking * calm.speed * size > STROLL) {
      out.before = kind.calm[0];
      out.beforeTurns = own1 / moves[kind.calm[0]].seconds;
    } else if (member.calm === kind.walk) {
      const left = Math.min(Math.max(-looking, 0) * calm.speed * size, STROLL);
      out.x -= Math.cos(member.facing) * left;
      out.s -= Math.sin(member.facing) * left;
      out.beforeTurns = own - left / (calm.speed * calm.seconds * size) + 20;
      out.isAtHome = left === 0;
    }
    out.now = kind.alert;
    out.nowTurns = own1 / moves[kind.alert].seconds;
    out.weight = smooth(0, 0.45, looking);
    return;
  }
  if (member.lane) { stampede(member, moves, since, out); return; }
  const speed = fleeSpeedOf(member, moves);
  const flee = moves[kind.flee];
  // It ends softly, far away, and the feet go with the ground until then.
  const way = member.far * Math.tanh((speed * (since - START * (1 - Math.exp(-since / START)))) / member.far);
  out.x += Math.cos(member.flight) * way;
  out.s += Math.sin(member.flight) * way;
  const turn = member.flight - member.facing;
  out.angle = member.facing + turn * smooth(0, 0.55, since);
  out.up = kind.climb * (way * way) / (way + 2.5);
  out.pitch = kind.climb * 0.7 * smooth(0, 0.5, since);
  out.isAtHome = false;
  out.before = kind.alert;
  out.beforeTurns = own1 / moves[kind.alert].seconds;
  out.now = kind.flee;
  // Wings beat with the time, feet go with the ground.
  out.nowTurns = own + (kind.climb > 0 ? (since * 1.0) / flee.seconds * (kind.stride ? 2.4 : 1) : way / (flee.speed * flee.seconds * size));
  out.weight = smooth(0, 0.28, since);
}
