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
  /** Stays low where the animals run, so that they are seen. */
  trodden?: boolean;
  /** Metres that its crown reaches to the side at the height of the camera: it stays so far from the lane of the car. */
  crown?: number;
  /** Only between these heights, for what stands at the edge of water. In the marsh the water is at -0.07. */
  heights?: readonly [number, number];
}

export const PLANTINGS: readonly Planting[] = [
  { id: 'forest-oak', world: 'forest', step: 9.5, chance: 0.6, from: 12.5, to: 95, size: [0.85, 1.25], groups: 0.1, sink: 0.15, shade: 1.5 },
  { id: 'forest-tall', world: 'forest', step: 7.5, chance: 0.5, from: 9.5, to: 110, size: [0.8, 1.2], groups: 0.2, sink: 0.12, shade: 1 },
  { id: 'forest-young', world: 'forest', step: 9, chance: 0.4, from: 6.5, to: 60, size: [0.6, 1.2], groups: 0.4, sink: 0.05, shade: 0.7, crown: 3.6 },
  { id: 'fern', world: 'forest', step: 1.5, chance: 0.55, from: 1.1, to: 30, size: [0.7, 1.35], groups: 0.75, shade: 0.5 },
  { id: 'bracken', world: 'forest', step: 3, chance: 0.35, from: 4.5, to: 40, size: [0.7, 1.1], groups: 0.7, shade: 0.7 },
  { id: 'forest-bush', world: 'forest', step: 5.5, chance: 0.35, from: 5.5, to: 50, size: [0.6, 1.1], groups: 0.4, shade: 0.9, crown: 1.4 },
  { id: 'forest-grass', world: 'forest', step: 0.36, chance: 0.58, from: 0, to: 22, size: [0.32, 1.05], groups: 0.75, shade: 0.16 },
  { id: 'forest-cover', world: 'forest', step: 2.6, chance: 0.4, from: 3.4, to: 34, size: [0.6, 1.1], groups: 0.8, sink: 0.03, lies: true, shade: 0.7 },
  { id: 'litter', world: 'forest', step: 1.7, chance: 0.8, from: 0, to: 24, size: [0.8, 1.15], groups: 0.25, sink: 0.012, lies: true, shade: 0 },
  { id: 'moss-rock', world: 'forest', step: 11, chance: 0.4, from: 4.2, to: 60, size: [0.3, 1], groups: 0.3, sink: 0.12, lies: true, shade: 1.4, crown: 1.6 },
  { id: 'moss-log', world: 'forest', step: 24, chance: 0.5, from: 7, to: 50, size: [0.8, 1.2], groups: 0, sink: 0.05, lies: true, shade: 1.6 },
  { id: 'fallen-branch', world: 'forest', step: 5.2, chance: 0.5, from: 2.2, to: 40, size: [1.4, 2.8], groups: 0.3, sink: 0.015, lies: true, shade: 0.4 },
  { id: 'brushwood', world: 'forest', step: 12.5, chance: 0.45, from: 5, to: 40, size: [1.8, 3], groups: 0.2, sink: 0.02, lies: true, shade: 0.9 },
  { id: 'leaf-drift', world: 'forest', step: 3.1, chance: 0.6, from: 0.8, to: 30, size: [0.9, 1.6], groups: 0.7, sink: 0.01, lies: true, shade: 0.2 },
  { id: 'stump', world: 'forest', step: 23, chance: 0.4, from: 5, to: 40, size: [0.6, 0.95], groups: 0, sink: 0.03, lies: true, shade: 1.5 },
  { id: 'river-stone', world: 'forest', step: 1.5, chance: 0.62, from: 2.7, to: 40, size: [0.6, 1.5], groups: 0.45, sink: 0.02, lies: true, shade: 0.5, heights: [-0.5, 0.35] },
  { id: 'river-bank', world: 'forest', step: 2.6, chance: 0.6, from: 3, to: 34, size: [0.6, 1.1], groups: 0.3, sink: 0.03, lies: true, shade: 0.7, heights: [-0.3, 0.45] },
  { id: 'sedge', world: 'forest', step: 1.5, chance: 0.45, from: 3.5, to: 30, size: [0.6, 1.1], groups: 0.8, shade: 0.4, heights: [0, 0.6] },

  { id: 'gold-grass', world: 'grassland', step: 0.74, chance: 0.86, from: 0, to: 42, size: [0.8, 1.3], groups: 0.3, shade: 0.55, trodden: true },
  { id: 'gold-grass', world: 'grassland', step: 3.1, chance: 0.8, from: 40, to: 170, size: [1.2, 2.3], groups: 0.45, shade: 0 },
  { id: 'scrub', world: 'grassland', step: 8, chance: 0.4, from: 9, to: 190, size: [0.9, 2.2], groups: 0.75, shade: 0.8 },
  { id: 'acacia', world: 'grassland', step: 34, chance: 0.5, from: 16, to: 230, size: [0.8, 1.3], groups: 0.2, sink: 0.1, shade: 2, crown: 3 },
  { id: 'field-rock', world: 'grassland', step: 19, chance: 0.45, from: 5.5, to: 150, size: [0.4, 1.7], groups: 0.3, sink: 0.1, lies: true, shade: 1.6, crown: 1.6 },
  { id: 'reeds', world: 'grassland', step: 2.2, chance: 0.5, from: 4.5, to: 60, size: [0.55, 0.95], groups: 0.9, shade: 0.9, heights: [-0.6, 0.1], crown: 1.6 },
  { id: 'cattails', world: 'grassland', step: 2.7, chance: 0.35, from: 4.5, to: 60, size: [0.55, 0.9], groups: 0.9, shade: 0.8, heights: [-0.5, 0.1], crown: 1.6 },
  { id: 'sedge', world: 'grassland', step: 1.3, chance: 0.6, from: 4, to: 40, size: [0.6, 1.2], groups: 0.7, shade: 0.4, heights: [-0.2, 0.45] },

  { id: 'red-stack', world: 'canyon', step: 38, chance: 0.6, from: 9, to: 13.5, size: [0.6, 1.25], groups: 0, sink: 0.5, shade: 2.2 },
  { id: 'red-rock', world: 'canyon', step: 5.5, chance: 0.5, from: 4, to: 52, size: [0.16, 0.8], groups: 0.4, sink: 0.08, lies: true, shade: 1.1, crown: 1.6 },
  { id: 'scrub', world: 'canyon', step: 3, chance: 0.45, from: 1.2, to: 52, size: [0.6, 1.4], groups: 0.4, shade: 0.5, trodden: true },
  { id: 'dead-tree', world: 'canyon', step: 37, chance: 0.45, from: 7, to: 13, size: [0.6, 1], groups: 0, sink: 0.08, shade: 0.8, crown: 3 },
  { id: 'red-river-stone', world: 'canyon', step: 1.5, chance: 0.62, from: 2.7, to: 40, size: [0.6, 1.5], groups: 0.45, sink: 0.02, lies: true, shade: 0.5, heights: [-0.5, 0.35] },
  { id: 'sedge', world: 'canyon', step: 1.4, chance: 0.5, from: 3.2, to: 16, size: [0.6, 1.1], groups: 0.8, shade: 0.4, heights: [0, 0.5] },

  { id: 'reeds', world: 'marsh', step: 2.4, chance: 0.6, from: 2, to: 60, size: [0.7, 1.1], groups: 0.8, shade: 0.9, trodden: true, heights: [-0.42, 0.2], crown: 1.6 },
  { id: 'cattails', world: 'marsh', step: 3.1, chance: 0.5, from: 3.4, to: 60, size: [0.7, 1.05], groups: 0.8, shade: 0.8, trodden: true, heights: [-0.42, 0.15], crown: 1.6 },
  { id: 'sedge', world: 'marsh', step: 1.3, chance: 0.55, from: 0.3, to: 36, size: [0.6, 1.2], groups: 0.6, shade: 0.4, heights: [-0.12, 0.6] },
  { id: 'mangrove', world: 'marsh', step: 19, chance: 0.6, from: 8, to: 120, size: [0.7, 1.15], groups: 0.3, sink: 0.2, shade: 2, crown: 5 },
  { id: 'swamp-willow', world: 'marsh', step: 25, chance: 0.5, from: 10, to: 140, size: [0.8, 1.2], groups: 0.3, sink: 0.2, shade: 1.6, crown: 8 },
  { id: 'dead-tree', world: 'marsh', step: 27, chance: 0.4, from: 7, to: 80, size: [0.8, 1.4], groups: 0.2, sink: 0.2, shade: 0.8, crown: 3 },

  { id: 'ancient-oak', world: 'twilight', step: 12.5, chance: 0.6, from: 9.5, to: 95, size: [0.75, 1.2], groups: 0.1, sink: 0.2, shade: 2.6, crown: 3 },
  { id: 'forest-tall', world: 'twilight', step: 10.5, chance: 0.4, from: 10, to: 110, size: [0.8, 1.15], groups: 0.2, sink: 0.12, shade: 1 },
  { id: 'fern', world: 'twilight', step: 1.6, chance: 0.5, from: 1.2, to: 26, size: [0.7, 1.4], groups: 0.75, shade: 0.5 },
  { id: 'fallen-branch', world: 'twilight', step: 5.6, chance: 0.5, from: 2.2, to: 40, size: [1.4, 2.8], groups: 0.3, sink: 0.015, lies: true, shade: 0.4 },
  { id: 'glow-blue', world: 'twilight', step: 1.9, chance: 0.5, from: 1.5, to: 34, size: [0.7, 1.9], groups: 0.75, sink: 0.01, shade: 0.35 },
  { id: 'glow-amber', world: 'twilight', step: 2.3, chance: 0.45, from: 1.5, to: 30, size: [0.8, 2], groups: 0.75, sink: 0.01, shade: 0.3 },
  { id: 'glow-bell', world: 'twilight', step: 1.8, chance: 0.45, from: 1.4, to: 28, size: [0.7, 1.4], groups: 0.7, shade: 0.25 },
  { id: 'moss-rock', world: 'twilight', step: 12, chance: 0.4, from: 4.4, to: 50, size: [0.3, 1], groups: 0.3, sink: 0.12, lies: true, shade: 1.4, crown: 1.6 },
  { id: 'moss-log', world: 'twilight', step: 26, chance: 0.5, from: 7, to: 45, size: [0.8, 1.2], groups: 0, sink: 0.05, lies: true, shade: 1.6 },
  { id: 'reeds', world: 'twilight', step: 2.2, chance: 0.75, from: 4.5, to: 60, size: [0.55, 0.95], groups: 0.9, shade: 0.9, heights: [-0.6, 0.1], crown: 1.6 },
  { id: 'cattails', world: 'twilight', step: 2.7, chance: 0.6, from: 4.5, to: 60, size: [0.55, 0.9], groups: 0.9, shade: 0.8, heights: [-0.5, 0.1], crown: 1.6 },
  { id: 'sedge', world: 'twilight', step: 1.3, chance: 0.6, from: 4, to: 40, size: [0.6, 1.2], groups: 0.7, shade: 0.4, heights: [-0.2, 0.45] },
  // They crowd at the water, which mirrors their light.
  { id: 'glow-blue', world: 'twilight', step: 1.2, chance: 0.8, from: 5, to: 64, size: [0.9, 2.2], groups: 0.5, sink: 0.01, shade: 0.35, heights: [0.02, 0.4] },
  { id: 'glow-amber', world: 'twilight', step: 1.9, chance: 0.6, from: 5, to: 64, size: [1, 2.2], groups: 0.7, sink: 0.01, shade: 0.3, heights: [0.02, 0.5] },
];
