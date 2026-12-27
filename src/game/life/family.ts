import { SPEED } from '../chase/story.ts';
import { lakesNear } from '../world/forms.ts';
import { heightAt, waterAt, wayX } from '../world/land.ts';
import { smooth } from '../world/noise.ts';
import { remembered, sharesAt } from '../world/worlds.ts';
import { type Block, type Member, type Moves, type State } from './herds.ts';
import { SPECIES, type Species, type SpeciesId } from './kinds.ts';

/**
 * The elephants of the lake. A bull stands with its feet in the water and drinks, and lifts its trunk when the chase comes by. A calf runs ahead to the
 * water, and its mother follows. They are the calm in the middle of all the hurry: nothing makes them run.
 */
interface Place { id: SpeciesId; /** From the place of the bull: metres of the way, and metres from the water towards the way. */ after: number; dry: number; own: number; /** Where it walks to, in the same metres. */ goal?: { after: number; dry: number } }
const FAMILY: readonly Place[] = [
  { id: 'elephant-bull', after: 0, dry: -0.6, own: 0.31 },
  { id: 'elephant', after: -2.5, dry: 7.5, own: 0.12, goal: { after: -5, dry: 1.5 } },
  { id: 'elephant-calf', after: -6, dry: 2.4, own: 0.67, goal: { after: -7.2, dry: -0.6 } },
];
/** The kinds of the family: the plain must have them. */
export const ELEPHANTS: readonly SpeciesId[] = FAMILY.map(({ id }) => id);
/** Metres of the way around the middle of the lake in which the bull finds his place, the last one first: there one sees him longest, over the water. */
const BAY = { from: 18, to: 62 } as const;
/** Metres to the side at which the edge of the water may be. Nearer than this the lions and the herds run, and farther away the family is only small. */
const SHORE = { from: 14, best: 22, to: 30 } as const;
/** The bull lifts his trunk when the chase is so many metres before him. */
const GREETS = 88;
/** Radians that the drinking bull turns his head towards us. */
const TURNS = 0.3;
/** The feet of a walker are at its place when the chase is so many metres before it. */
const MEETS = 34;
/** Metres that a walker goes at most before and after that. */
const GOES = { before: 45, after: 7 } as const;
/** Seconds in which a move goes over into another one. */
const EASES = 1.1;

/** Metres to the side at which the water of a lake begins, or null where its edge lies elsewhere. */
function shoreAt(s: number, side: number): number | null {
  const isWet = (d: number) => waterAt(wayX(s) + d * side, s) > heightAt(wayX(s) + d * side, s);
  if (isWet(SHORE.from)) return null;
  for (let d: number = SHORE.from; d < SHORE.to; d += 0.25) if (isWet(d)) return d;
  return null;
}

/** Where the bull drinks: metres of the way, and the edge of the water beside it. */
function bayOf(lake: { s: number; side: number }): { s: number; shore: number } | null {
  for (const most of [SHORE.best, SHORE.to]) for (let after: number = BAY.to; after >= BAY.from; after -= 2) {
    const shore = shoreAt(lake.s + after, lake.side);
    if (shore !== null && shore <= most) return { s: lake.s + after, shore };
  }
  return null;
}

/** The place of the family at each lake, or null where it has none: the sound asks for it in every picture. */
const found = remembered<Home | null>();
export interface Home { s: number; shore: number; side: number }
/** The places of the families at the lakes around `near`. */
export function* homesNear(near: number): Generator<Home> {
  for (const { s, side } of lakesNear(near)) {
    let home = found.get(s);
    if (home === undefined) {
      const bay = sharesAt(s)[1] < 0.7 ? null : bayOf({ s, side });
      home = bay && { ...bay, side };
      found.set(s, home);
    }
    if (home) yield home;
  }
}

/** The family of the piece of land that begins at `from` and is `long` metres long. It stays together, also over the end of a piece. */
export function familyIn(from: number, long: number, blocks: readonly Block[]): Member[] {
  for (const home of homesNear(from)) {
    if (home.s >= from && home.s < from + long) return FAMILY.map((place) => stand(place, home, blocks)).filter((one) => one !== null);
  }
  return [];
}

function stand(place: Place, bay: Home, blocks: readonly Block[]): Member | null {
  const { side } = bay;
  const species = SPECIES.findIndex(({ id }) => id === place.id);
  const kind: Species = SPECIES[species];
  const [s, d] = [bay.s + place.after, bay.shore - place.dry];
  const x = wayX(s) + side * d;
  const { goal } = place;
  const drinks = side > 0 ? -TURNS : Math.PI + TURNS;
  const facing = goal ? Math.atan2(goal.after - place.after, wayX(bay.s + goal.after) + side * (bay.shore - goal.dry) - x) : drinks;
  if (blocks.some((block) => Math.hypot(block.x - x, block.s - s) < block.reach + kind.body)) return null;
  return {
    species, kind, on: 'ground', x, s, y: heightAt(x, s), size: 1, own: place.own, facing, flight: facing, far: 0, calm: goal ? 'Walk' : 'Drink', fleesAt: Infinity, looks: 0,
    stays: { greets: goal ? Infinity : (bay.s - GREETS) / SPEED, meets: (s - MEETS) / SPEED },
  };
}

/** What an animal does that never flees. */
export function stay({ x, s, facing, size, own, calm, kind, stays }: Member, moves: Moves, seconds: number, out: State): void {
  const { greets, meets } = stays!;
  const move = moves[calm];
  const alert = moves[kind.alert];
  const since = seconds - greets;
  out.angle = facing;
  out.before = calm;
  out.now = kind.alert;
  // The greeting is one whole move, from its first picture to its last one.
  out.nowTurns = Math.min(Math.max(since / alert.seconds, 0), 0.999);
  out.weight = smooth(0, EASES, since) * smooth(alert.seconds, alert.seconds - EASES, since);
  out.beforeTurns = own + seconds / move.seconds;
  out.x = x;
  out.s = s;
  out.isAtHome = calm !== kind.walk;
  if (out.isAtHome) return;
  const way = Math.min(Math.max(move.speed * size * (seconds - meets), -GOES.before), GOES.after);
  out.x += Math.cos(facing) * way;
  out.s += Math.sin(facing) * way;
  out.beforeTurns = own + way / (move.speed * move.seconds * size);
}
