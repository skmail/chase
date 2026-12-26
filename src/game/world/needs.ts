import type { ObjectId } from '../objects/catalogue.ts';
import { COVER } from '../chase/story.ts';
import { BANDS, SKY } from '../life/kinds.ts';
import { PLANS } from '../life/stampede.ts';
import { obstacleIn } from './obstacles.ts';
import { perchIn } from './perches.ts';
import { PLANTINGS } from './planting.ts';
import { WORLDS, type WorldName } from './worlds.ts';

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
