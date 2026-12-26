import { carAside } from '../chase/drive.ts';
import { SPEED } from '../chase/story.ts';
import { isInWall } from '../world/canyon.ts';
import { isFirm } from '../world/forms.ts';
import { heightAt, heightBeside, wayX } from '../world/land.ts';
import { Dice, smooth } from '../world/noise.ts';
import { plainPlace, realPlace, remembered, sharesAt, WORLD_LENGTH, WORLDS, type WorldName } from '../world/worlds.ts';
import type { Member } from './herds.ts';
import { SPECIES, type SpeciesId } from './kinds.ts';

/** A herd that breaks out along the way and runs beside the chase, which overtakes it slowly. */
export interface Stampede {
  number: number;
  world: WorldName;
  /** The last animal stands here, and the lane of the herd lies so many metres to the side of the way. */
  s: number;
  side: number;
}
interface Plan { world: WorldName; /** Metres in the world. */ from: number; to: number; who: readonly (readonly [SpeciesId, number])[] }

export const PLANS: readonly Plan[] = [
  { world: 'grassland', from: 10, to: 230, who: [['zebra', 13], ['zebra-foal', 3]] },
  { world: 'canyon', from: 5, to: 260, who: [['zebra', 8], ['zebra-foal', 2]] },
  { world: 'twilight', from: 50, to: 400, who: [['stag', 2], ['hind', 7], ['fallow', 3], ['fawn', 2]] },
];
/** The nearest and the farthest lane beside the way, and the metres of the way that the herd fills while it grazes. */
export const LANE = { near: 6.8, far: 10.6, long: 26 } as const;
/** Metres that they run, and the metres in which they come to rest at the end, far behind the chase. */
export const RUN = 138;
const REST = 35;
/** The free land ahead of the herd: they are out of the picture before its end. */
const FREE = 165;
const STEP = 10;
/** Metres of the chase before the herd at which it breaks out. */
const SHY = 24;
/** Metres in a second: a little slower than the chase. */
export const PACE = 10.7;
const APART = 2.4;
const LEVEL = 3.2;

function isFree(s: number, side: number): boolean {
  for (let ahead = 0; ahead <= FREE; ahead += STEP) for (const d of [LANE.near - 1, LANE.far + 1]) {
    if (!isFirm(s + ahead, d * side) || (sharesAt(s + ahead)[2] > 0.08 && isInWall(s + ahead, d * side))) return false;
    if (Math.abs(heightBeside(s + ahead, d * side) - heightBeside(s + ahead, 0)) > LEVEL) return false;
  }
  return true;
}

const found = remembered<Stampede | null>();
/** The stampede with a number, or null where the land has no free lane. */
export function stampedeOf(number: number): Stampede | null {
  const known = found.get(number);
  if (known !== undefined) return known;
  const { world, from, to } = PLANS[number % PLANS.length];
  const start = realPlace((Math.floor(number / PLANS.length) * WORLDS.length + WORLDS.indexOf(world)) * WORLD_LENGTH);
  let stampede: Stampede | null = null;
  for (let s = start + from; s + FREE <= start + to + LANE.long && !stampede; s += STEP) {
    // First the side that the camera sees better.
    const seen = carAside(s + 70) > 0 ? -1 : 1;
    const side = [seen, -seen].find((one) => isFree(s, one));
    if (side) stampede = { number, world, s, side };
  }
  found.set(number, stampede);
  return stampede;
}

/** All stampedes that touch a part of the way. */
export function* stampedesIn(from: number, to: number): Generator<Stampede> {
  const round = WORLD_LENGTH * WORLDS.length;
  const first = Math.max(Math.floor(plainPlace(from - FREE) / round), 0) * PLANS.length;
  for (let number = first; number < (Math.floor(plainPlace(to) / round) + 1) * PLANS.length; number++) {
    const one = stampedeOf(number);
    if (one && one.s < to && one.s + FREE > from) yield one;
  }
}

/** The second of the chase at which a herd breaks out. */
export const breaksOutAt = ({ s }: Stampede): number => (s - SHY) / SPEED;

function pathsOf(s: number, own: number): Float32Array {
  const paths = new Float32Array(RUN + 2);
  for (let way = 1, last = wayX(s) + weaveOf(0, own); way < paths.length; way++) {
    const x = wayX(s + way) + weaveOf(way, own);
    paths[way] = paths[way - 1] + Math.hypot(1, x - last);
    last = x;
  }
  return paths;
}

/** The animals of a stampede. They keep their places in the herd, so no two meet. */
export function runnersOf(stampede: Stampede): Member[] {
  const { number, s, side } = stampede;
  const dice = new Dice(number, 6421);
  const members: Member[] = [];
  for (const [id, count] of PLANS[number % PLANS.length].who) {
    const species = SPECIES.findIndex((one) => one.id === id);
    const kind = SPECIES[species];
    for (let i = 0, tries = 0; i < count && tries < 400; tries++) {
      const at = s + dice.between(0, LANE.long);
      const beside = dice.between(LANE.near, LANE.far) * side;
      if (members.some((one) => (one.s - at) ** 2 + ((one.lane!.d - beside) * 1.6) ** 2 < APART ** 2)) continue;
      const x = wayX(at) + beside;
      const own = dice.next();
      members.push({
        species, kind, on: 'ground', x, s: at, y: heightAt(x, at), size: dice.between(1, 1.12), facing: dice.between(-0.6, 3.7), flight: Math.PI / 2, far: RUN,
        // Fear goes through the herd from behind to the front.
        calm: 'Graze', fleesAt: breaksOutAt(stampede) + (at - s) / 32 + dice.between(0, 0.25), looks: dice.between(1, 1.8), own,
        lane: { d: beside, speed: PACE + dice.between(-0.15, 0.15), paths: pathsOf(at, own) },
      });
      i++;
    }
  }
  return members;
}

/** Metres that a runner of a herd has gone some seconds after it broke out. */
export function runAfter(since: number, speed: number): number {
  const GAINS = 0.7;
  const way = speed * (since - GAINS * (1 - Math.exp(-since / GAINS)));
  const last = RUN - REST;
  return way < last ? way : last + REST * Math.tanh((way - last) / REST);
}

const spot = { x: 0, s: 0 };
/** Where an animal of a stampede is. The answer is used again by the next call. */
export function laneAt({ s, own, lane, fleesAt }: Member, seconds: number): Readonly<typeof spot> {
  const way = seconds < fleesAt ? 0 : runAfter(seconds - fleesAt, lane!.speed);
  spot.s = s + way;
  spot.x = wayX(spot.s) + lane!.d + weaveOf(way, own);
  return spot;
}

/** Metres between two clouds of dust that one animal leaves. */
const PUFFS = 3.4;
/** The dust behind a herd: gives the place, the seconds since the hooves were there, and a number for each cloud. */
export function dustOf({ s, own, lane, fleesAt }: Member, seconds: number, longest: number, seen: (place: { x: number; s: number; age: number; number: number }) => void): void {
  if (!lane || seconds < fleesAt) return;
  const way = runAfter(seconds - fleesAt, lane.speed);
  // At the end it only trots, and raises no dust.
  if (way > RUN - 4) return;
  for (let step = Math.floor(way / PUFFS); step >= 0; step--) {
    const age = (way - step * PUFFS) / lane.speed;
    if (age > longest) return;
    const at = s + step * PUFFS;
    cloud.x = wayX(at) + lane.d + weaveOf(step * PUFFS, own);
    cloud.s = at;
    cloud.age = age;
    cloud.number = step * 7 + Math.floor(own * 400);
    seen(cloud);
  }
}
const cloud = { x: 0, s: 0, age: 0, number: 0 };

/** A herd is no row of toys: each one weaves a little in its lane. */
export const weaveOf = (way: number, own: number): number => 0.45 * Math.sin(way / 11 + own * 40) * smooth(0, 25, way);
