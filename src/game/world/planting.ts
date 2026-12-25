import type { ObjectId } from '../objects/catalogue.ts';
import type { WorldName } from './worlds.ts';

/** How one kind of object stands in a world. */
export interface Planting {
  id: ObjectId;
  world: WorldName;
  /** Metres of the grid in which it may stand once, and the chance for each place. */
  step: number;
  chance: number;
  /** Nearest and farthest distance to the middle of the way. */
  from: number;
  to: number;
  size: readonly [number, number];
  /** Stands in groups: 0 is even, 1 only in groups. */
  groups: number;
  /** Metres under the ground. */
  sink?: number;
  /** Leans with the ground. */
  lies?: boolean;
  /** Metres of shade on the ground around it. */
  shade: number;
  /** Turns its face, which is +z, to the way: walls. */
  faces?: boolean;
  /** Only between these heights, for plants at the edge of water. */
  heights?: readonly [number, number];
}

export const PLANTINGS: readonly Planting[] = [
  { id: 'forest-oak', world: 'forest', step: 9.5, chance: 0.6, from: 12.5, to: 95, size: [0.85, 1.25], groups: 0.1, sink: 0.15, shade: 1.5 },
  { id: 'forest-tall', world: 'forest', step: 7.5, chance: 0.5, from: 9.5, to: 110, size: [0.8, 1.2], groups: 0.2, sink: 0.12, shade: 1 },
  { id: 'forest-young', world: 'forest', step: 9, chance: 0.4, from: 6.5, to: 60, size: [0.6, 1.2], groups: 0.4, sink: 0.05, shade: 0.7 },
  { id: 'fern', world: 'forest', step: 1.5, chance: 0.6, from: 2.6, to: 30, size: [0.7, 1.35], groups: 0.75, shade: 0.5 },
  { id: 'bracken', world: 'forest', step: 3, chance: 0.35, from: 4.5, to: 40, size: [0.7, 1.1], groups: 0.7, shade: 0.7 },
  { id: 'forest-bush', world: 'forest', step: 5.5, chance: 0.35, from: 5.5, to: 50, size: [0.6, 1.1], groups: 0.4, shade: 0.9 },
  { id: 'forest-grass', world: 'forest', step: 0.52, chance: 0.62, from: 1.5, to: 26, size: [0.55, 1.15], groups: 0.8, shade: 0.22 },
  { id: 'forest-cover', world: 'forest', step: 2.6, chance: 0.4, from: 3.4, to: 34, size: [0.6, 1.1], groups: 0.8, sink: 0.03, lies: true, shade: 0.7 },
  { id: 'litter', world: 'forest', step: 2.1, chance: 0.75, from: 0, to: 22, size: [0.8, 1.15], groups: 0.25, sink: 0.012, lies: true, shade: 0 },
  { id: 'moss-rock', world: 'forest', step: 11, chance: 0.4, from: 4.2, to: 60, size: [0.3, 1], groups: 0.3, sink: 0.12, lies: true, shade: 1.4 },
  { id: 'moss-log', world: 'forest', step: 24, chance: 0.5, from: 7, to: 50, size: [0.8, 1.2], groups: 0, sink: 0.05, lies: true, shade: 1.6 },
  { id: 'stump', world: 'forest', step: 23, chance: 0.4, from: 5, to: 40, size: [0.6, 0.95], groups: 0, sink: 0.03, lies: true, shade: 1.5 },

  { id: 'gold-grass', world: 'grassland', step: 1.35, chance: 0.72, from: 1.9, to: 44, size: [0.7, 1.15], groups: 0.5, shade: 0.55 },
  { id: 'acacia', world: 'grassland', step: 46, chance: 0.4, from: 16, to: 230, size: [0.8, 1.3], groups: 0.2, sink: 0.1, shade: 2 },
  { id: 'field-rock', world: 'grassland', step: 26, chance: 0.4, from: 5.5, to: 90, size: [0.4, 1.2], groups: 0.3, sink: 0.1, lies: true, shade: 1.6 },

  { id: 'red-wall', world: 'canyon', step: 13, chance: 1, from: 14, to: 22, size: [0.95, 1.5], groups: 0, sink: 0.8, faces: true, shade: 4 },
  { id: 'red-stack', world: 'canyon', step: 38, chance: 0.6, from: 9, to: 13.5, size: [0.6, 1.25], groups: 0, sink: 0.5, shade: 2.2 },
  { id: 'red-rock', world: 'canyon', step: 6.5, chance: 0.45, from: 4, to: 15, size: [0.16, 0.8], groups: 0.4, sink: 0.08, lies: true, shade: 1.1 },
  { id: 'scrub', world: 'canyon', step: 4, chance: 0.4, from: 3, to: 15, size: [0.6, 1.4], groups: 0.4, shade: 0.5 },
  { id: 'dead-tree', world: 'canyon', step: 37, chance: 0.45, from: 7, to: 13, size: [0.6, 1], groups: 0, sink: 0.08, shade: 0.8 },

  { id: 'reeds', world: 'marsh', step: 2.6, chance: 0.6, from: 3.6, to: 60, size: [0.7, 1.1], groups: 0.8, shade: 0.9, heights: [-0.42, 0.2] },
  { id: 'cattails', world: 'marsh', step: 3.1, chance: 0.5, from: 3.4, to: 60, size: [0.7, 1.05], groups: 0.8, shade: 0.8, heights: [-0.42, 0.15] },
  { id: 'sedge', world: 'marsh', step: 1.6, chance: 0.5, from: 1.9, to: 36, size: [0.6, 1.2], groups: 0.6, shade: 0.4, heights: [-0.12, 0.6] },
  { id: 'mangrove', world: 'marsh', step: 19, chance: 0.6, from: 8, to: 120, size: [0.7, 1.15], groups: 0.3, sink: 0.2, shade: 2 },
  { id: 'swamp-willow', world: 'marsh', step: 25, chance: 0.5, from: 10, to: 140, size: [0.8, 1.2], groups: 0.3, sink: 0.2, shade: 1.6 },
  { id: 'dead-tree', world: 'marsh', step: 27, chance: 0.4, from: 7, to: 80, size: [0.8, 1.4], groups: 0.2, sink: 0.2, shade: 0.8 },

  { id: 'ancient-oak', world: 'twilight', step: 12.5, chance: 0.6, from: 9.5, to: 95, size: [0.75, 1.2], groups: 0.1, sink: 0.2, shade: 2.6 },
  { id: 'forest-tall', world: 'twilight', step: 10.5, chance: 0.4, from: 10, to: 110, size: [0.8, 1.15], groups: 0.2, sink: 0.12, shade: 1 },
  { id: 'fern', world: 'twilight', step: 1.8, chance: 0.5, from: 2.8, to: 26, size: [0.7, 1.4], groups: 0.75, shade: 0.5 },
  { id: 'glow-blue', world: 'twilight', step: 2.7, chance: 0.42, from: 2.3, to: 34, size: [0.7, 1.9], groups: 0.75, sink: 0.01, shade: 0.35 },
  { id: 'glow-amber', world: 'twilight', step: 3.3, chance: 0.4, from: 2.2, to: 30, size: [0.8, 2], groups: 0.75, sink: 0.01, shade: 0.3 },
  { id: 'glow-bell', world: 'twilight', step: 2.4, chance: 0.4, from: 2.4, to: 28, size: [0.7, 1.4], groups: 0.7, shade: 0.25 },
  { id: 'moss-rock', world: 'twilight', step: 12, chance: 0.4, from: 4.4, to: 50, size: [0.3, 1], groups: 0.3, sink: 0.12, lies: true, shade: 1.4 },
  { id: 'moss-log', world: 'twilight', step: 26, chance: 0.5, from: 7, to: 45, size: [0.8, 1.2], groups: 0, sink: 0.05, lies: true, shade: 1.6 },
];
