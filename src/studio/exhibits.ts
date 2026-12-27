import { CATALOGUE, type ObjectId, type ObjectOrder } from '../game/objects/catalogue.ts';
import { NAMES } from '../game/objects/names.ts';
import { needsOf } from '../game/world/needs.ts';
import { ROUND, ROUND_LENGTH, WORLD_LENGTH, type WorldName } from '../game/world/worlds.ts';

export const GROUPS = ['Animals', 'Trees', 'Plants', 'Wood and leaves', 'Stones and cliffs', 'Lights of the night'] as const;
type Group = (typeof GROUPS)[number];

const GROUP_OF: Record<(typeof CATALOGUE)[number]['object'], Group> = {
  lion: 'Animals', deer: 'Animals', rabbit: 'Animals', fox: 'Animals', crow: 'Animals', zebra: 'Animals', elephant: 'Animals', eagle: 'Animals', duck: 'Animals', heron: 'Animals', frog: 'Animals',
  'any-tree': 'Trees', fern: 'Plants', 'any-bush': 'Plants', 'grass-clump': 'Plants', reeds: 'Plants',
  ground: 'Wood and leaves', 'forest-debris': 'Wood and leaves', 'fallen-log': 'Wood and leaves', 'tree-stump': 'Wood and leaves',
  boulder: 'Stones and cliffs', cliff: 'Stones and cliffs', 'river-stones': 'Stones and cliffs', mushroom: 'Lights of the night', 'any-plant': 'Lights of the night',
};
/** The runners go through all worlds. Here they stand in the light of the evening. */
const HOME: Partial<Record<ObjectId, WorldName>> = { lion: 'grassland', lioness: 'grassland', cub: 'grassland', gazelle: 'grassland' };

/** One object of the studio. `s`: its place on the way, in the middle of its own world. No two share a round, so nobody has a neighbour. */
export interface Exhibit { id: ObjectId; name: string; group: Group; order: ObjectOrder; world: WorldName; s: number }

function gather(): Exhibit[] {
  const taken = new Map<WorldName, number>();
  // The kinds of ground are only pictures of the land, and one stands on them all the time.
  return CATALOGUE.filter(({ id }) => !id.startsWith('land-')).map((order: ObjectOrder) => {
    const id = order.id as ObjectId;
    const world = HOME[id] ?? ROUND.find((one) => needsOf(one).includes(id)) ?? 'forest';
    const round = taken.get(world) ?? 0;
    taken.set(world, round + 1);
    const name = NAMES[id].replace(/^(The|Her|A) /, '');
    return { id, order, world, name: name[0].toUpperCase() + name.slice(1), group: GROUP_OF[order.object as keyof typeof GROUP_OF], s: round * ROUND_LENGTH + (ROUND.indexOf(world) + 0.5) * WORLD_LENGTH };
  });
}
export const EXHIBITS: readonly Exhibit[] = gather();
