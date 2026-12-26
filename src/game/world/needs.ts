import type { ObjectId } from '../objects/catalogue.ts';
import { COVER } from '../chase/story.ts';
import { HERD_AT_START } from '../life/herds.ts';
import { BANDS, SKY, SPECIES } from '../life/kinds.ts';
import { PLANS } from '../life/stampede.ts';
import { GROUND_KINDS } from '../land/ground-pictures.ts';
import { obstacleIn } from './obstacles.ts';
import { perchIn } from './perches.ts';
import { PLANTINGS } from './planting.ts';
import { ROUND, WORLDS, type WorldName } from './worlds.ts';

/** The rock of a world that is not planted. */
const ROCK: Partial<Record<WorldName, readonly ObjectId[]>> = { forest: ['moss-wall'], grassland: ['gold-wall'], canyon: ['red-wall', 'red-wall-wild', 'red-bridge'] };

/** Everything that stands or lives in a world, and must be there before the chase comes to it. */
export function needsOf(world: WorldName): ObjectId[] {
  const number = WORLDS.indexOf(world);
  const bands = [...BANDS[world], ...(SKY[world] ? [SKY[world]] : []), ...PLANS.filter((plan) => plan.world === world)];
  return [...new Set<ObjectId>([
    ...(world === 'forest' ? COVER.map(({ id }) => id as ObjectId) : []), obstacleIn(number), perchIn(number), ...ROCK[world] ?? [],
    ...PLANTINGS.filter((order) => order.world === world).map(({ id }) => id), ...bands.flatMap(({ who }) => who.map(([id]) => id)),
  ])];
}

/** Animals that live beside the way. */
const LIVES: ReadonlySet<ObjectId> = new Set(SPECIES.map(({ id }) => id));
/** What the chase cannot begin without: its runners, the herd of the entrance, and the first world. The other animals beside the way come later. What stands first becomes sharp first. */
export const FIRST_OBJECTS: readonly ObjectId[] = [...new Set<ObjectId>(['lion', 'gazelle', ...HERD_AT_START, 'lioness', 'cub', ...GROUND_KINDS, ...needsOf(ROUND[0]).filter((id) => !LIVES.has(id))])];
/** Those that are seen from near at the start, the ground, which is drawn into its pictures only once, and the plants whose change from small to sharp pictures can be seen (scratch/sharpen.mjs). */
export const FIRST_SHARP: ReadonlySet<ObjectId> = new Set<ObjectId>(['lion', 'gazelle', ...GROUND_KINDS, 'forest-grass', 'fern', 'bracken']);
