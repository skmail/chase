import { SPEED } from '../chase/story.ts';
import { heightAt, wayX } from '../world/land.ts';
import { hash, smooth } from '../world/noise.ts';
import { plainPlace, realPlace, remembered, sharesAt, WORLD_LENGTH, WORLDS, type WorldName } from '../world/worlds.ts';
import type { Member, Moves, State } from './herds.ts';
import { SPECIES, type SpeciesId } from './kinds.ts';

/** A few birds that come from behind and close over the head of the watcher. They dive into the picture, go low beside the runners, and then climb away. */
export interface Flyby { cell: number; id: SpeciesId; birds: number; /** The second of the chase at which the first bird is over the camera. */ meets: number; side: number }

/** Birds that are used to open land. Under the crowns of a wood nobody flies like this. */
const WHO: Partial<Record<WorldName, SpeciesId>> = { grassland: 'crow', canyon: 'crow', marsh: 'duck' };
/** Metres of the way around the meeting that must lie in one world. */
const OPEN = 70;
/** Metres that the camera is behind the chase, mostly. */
const CAMERA = 9;
/** They fly so many metres in a second faster than the chase, and faster still when they are past it. */
const FASTER = { by: 5.4, grows: 0.2 } as const;
/** A loose wedge: metres between two birds along the way, to the side and in height. */
const INNER = 0.42;
const WEDGE = { along: 1.9, beside: 1.5, high: 0.3 } as const;
/** Metres over the ground at the meeting. The camera looks down, so only a bird below it is seen: they dive to `low`, so many metres beside the way, in these seconds after the meeting. */
const HIGH = 6.2;
const DIVES = { low: 1.9, beside: 4.3, from: -0.4, to: 2 } as const;
/** How far they rise and turn aside at the end. */
const LEAVES = { up: 17, aside: 15, from: 5, to: 19 } as const;
/** Metres over the ground that a bird needs at least. */
const FREE = 1;
/** They belong to the land so many metres after the meeting: then they live from far behind the camera until they are gone in the haze. */
const HOME = 100;

const probe = { x: 0, y: 0, s: 0 };
/** No hill stands in its line, from far behind until it is gone. */
function isFree(flyby: Flyby): boolean {
  for (let since = -5; since < 20; since += 1.1) for (const bird of [flyby.birds - 2, flyby.birds - 1]) {
    flyAt(flyby, bird, flyby.meets + since, probe);
    if (probe.y - heightAt(probe.x, probe.s) < FREE) return false;
  }
  return true;
}

const found = remembered<Flyby | null>();
/** One flock in each open world, so that it stays a surprise. Places in the world where they can meet the chase, as parts of it. */
const PLACES = [0.45, 0.6, 0.3, 0.72, 0.2] as const;
export function flybyOf(cell: number): Flyby | null {
  const known = found.get(cell);
  if (known !== undefined) return known;
  const flyby = cell > 0 ? findIn(cell) : null;
  found.set(cell, flyby);
  return flyby;
}

function findIn(cell: number): Flyby | null {
  const birds = 5 + Math.floor(hash(cell, 3, 151) * 4);
  const wish = hash(cell, 4, 151) < 0.5 ? -1 : 1;
  const worldAt = (s: number) => sharesAt(s).findIndex((share) => share > 0.97);
  for (const place of PLACES) {
    const s = realPlace((cell + place + 0.08 * hash(cell, 1, 151)) * WORLD_LENGTH);
    const world = worldAt(s);
    const id = WHO[WORLDS[world]];
    if (!id || worldAt(s - OPEN) !== world || worldAt(s + OPEN) !== world) continue;
    for (const side of [wish, -wish]) {
      const flyby = { cell, id, birds, meets: (s + CAMERA) / SPEED, side };
      if (isFree(flyby)) return flyby;
    }
  }
  return null;
}

/** The flybys whose meeting is less than `far` metres from a place of the way. */
export function* flybysNear(s: number, far: number): Generator<Flyby> {
  for (let cell = Math.floor(plainPlace(s - far) / WORLD_LENGTH); cell <= plainPlace(s + far) / WORLD_LENGTH; cell++) {
    const flyby = flybyOf(cell);
    if (flyby) yield flyby;
  }
}

/** The ground as a bird feels it: no stone and no bank moves its line. */
function calmGround(s: number): number {
  let sum = 0;
  for (let k = -3; k <= 3; k++) sum += heightAt(wayX(s + k * 7), s + k * 7);
  return sum / 7;
}

/** Where a bird of a flyby is at a second of the chase. */
export function flyAt({ cell, meets, side }: Flyby, bird: number, seconds: number, out: { x: number; y: number; s: number }): void {
  const row = Math.ceil(bird / 2);
  // The side of the wedge that is nearer to the runners is narrow, so no bird crosses their way.
  const wing = side * (bird % 2 ? 1 : -INNER);
  const own = hash(bird, cell, 157) * 6.3;
  const since = seconds - meets - (row * WEDGE.along + 0.4 * Math.sin(seconds * 0.7 + own)) / (SPEED + FASTER.by);
  const dives = smooth(DIVES.from, DIVES.to, since);
  const leaves = smooth(LEAVES.from, LEAVES.to, since);
  out.s = meets * SPEED - CAMERA + (SPEED + FASTER.by) * since + (FASTER.grows * Math.max(since, 0) ** 2);
  out.x = wayX(out.s) + side * (LEAVES.aside * leaves + DIVES.beside * dives) + wing * row * WEDGE.beside + 0.35 * Math.sin(seconds * 0.9 + own * 2);
  out.y = calmGround(out.s) + HIGH + (DIVES.low - HIGH) * dives + LEAVES.up * leaves + row * WEDGE.high + 0.22 * Math.sin(seconds * 1.3 + own);
}

/** The birds whose land lies between `from` and `from + long`. */
export function flybyIn(from: number, long: number): Member[] {
  const members: Member[] = [];
  for (const flyby of flybysNear(from - HOME, long * 2)) {
    const s = flyby.meets * SPEED + HOME;
    if (s < from || s >= from + long) continue;
    const species = SPECIES.findIndex(({ id }) => id === flyby.id);
    const kind = SPECIES[species];
    for (let bird = 0; bird < flyby.birds; bird++) members.push({
      species, kind, on: 'air', x: wayX(s), s, y: 0, size: 1.2 + 0.2 * hash(bird, flyby.cell, 163), own: hash(bird, flyby.cell, 167), facing: 0, flight: 0, far: 0, calm: kind.flee, fleesAt: flyby.meets, looks: 0, passes: { flyby, bird },
    });
  }
  return members;
}

const [here, soon] = [{ x: 0, y: 0, s: 0 }, { x: 0, y: 0, s: 0 }];
/** What a bird of a flyby does: it beats its wings, looks where it flies and leans into its turn. */
export function pass({ kind, own, passes }: Member, moves: Moves, seconds: number, out: State): void {
  const { flyby, bird } = passes!;
  flyAt(flyby, bird, seconds, here);
  flyAt(flyby, bird, seconds + 0.25, soon);
  const [ax, as, up] = [soon.x - here.x, soon.s - here.s, soon.y - here.y];
  out.x = here.x;
  out.s = here.s;
  out.up = here.y;
  out.angle = Math.atan2(as, ax);
  out.pitch = Math.atan2(up, Math.hypot(ax, as));
  out.roll = 0.12 * Math.sin(seconds * 0.9 + own * 12);
  out.isAtHome = false;
  out.now = out.before = kind.flee;
  out.nowTurns = out.beforeTurns = own + (seconds * (1 + 0.08 * own)) / moves[kind.flee].seconds * (kind.stride ? 2.4 : 1);
  out.weight = 1;
}
