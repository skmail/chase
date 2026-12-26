import type { ObjectId } from '../objects/catalogue.ts';
import { COVER } from '../chase/story.ts';
import { ELEPHANTS } from '../life/family.ts';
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
    ...PLANTINGS.filter((order) => order.world === world).map(({ id }) => id), ...bands.flatMap(({ who }) => who.map(([id]) => id)), ...(world === 'grassland' ? ELEPHANTS : []),
  ])];
}

/** Animals that live beside the way. */
const LIVES: ReadonlySet<ObjectId> = new Set(SPECIES.map(({ id }) => id));
/** The film begins when the pictures of these are sharp: what is near the camera then, and the ground of the wood. Until then one sees the overture. */
export const FILM_NEEDS: readonly ObjectId[] = ['lion', 'gazelle', 'land-forest', 'land-moss', 'land-earth', 'land-needles', 'land-gravel', 'forest-grass', 'fern', 'bracken'];
/** What one sees in the overture. The screen opens when these have their shapes. */
export const GLADE_OBJECTS: readonly ObjectId[] = [...new Set<ObjectId>([...FILM_NEEDS, ...HERD_AT_START, 'forest-oak', 'forest-tall', 'forest-young', 'forest-bush', 'forest-cover', 'litter'])];
/** What the chase cannot begin without: its runners, the herd of the entrance, and the first world. The other animals beside the way come later. What is not in the glade comes in the dark before the film. */
export const FIRST_OBJECTS: readonly ObjectId[] = [...new Set<ObjectId>([...GLADE_OBJECTS, 'lioness', 'cub', ...needsOf(ROUND[0]).filter((id) => !LIVES.has(id)), ...GROUND_KINDS])];
