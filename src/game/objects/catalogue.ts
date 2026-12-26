/** Every object of the world library that the game uses. The browser of the player builds each of them: see make-object.ts. */
type Settings = Record<string, number | string | boolean>;
/** Triangles, or triangles with other settings: the generator keeps a low limit only when the object itself has fewer branches or leaves. */
export type Level = number | { triangles: number; settings: Settings };

export interface ObjectOrder {
  /** Name in the game, and of its file. */
  id: string;
  object: string;
  preset: string;
  settings?: Settings;
  seed?: number;
  /** Triangles of each level of detail, the finest first. */
  levels: readonly Level[];
  /** Points for each metre of a surface, and the most along one side of a texture. The camera comes closer to an animal than to a tree. */
  density: number;
  resolution: 256 | 512 | 1024 | 2048;
  moves?: readonly string[];
}

/** The far crown: few boughs without side branches, and large leaves that cover the same area. */
const FAR_TREE = { triangles: 900, settings: { boughs: 7, forks: 1, leaf: 0.3 } } as const;
const TREE = { levels: [9000, 3200, FAR_TREE], density: 512, resolution: 1024 } as const;
const FERN = { levels: [2600, 1800, { triangles: 600, settings: { fronds: 7, pairs: 8, feathered: 0 } }], density: 1024, resolution: 512 } as const;
const REED = { levels: [5200, 1700, { triangles: 420, settings: { density: 0.3, leafWide: 2 } }], density: 1024, resolution: 512 } as const;
/** Most of all grass stands far away and is smaller than 40 points: for that the last form has only its mass. */
const PLANT = { levels: [2600, 900, 260, 84], density: 1024, resolution: 512 } as const;
const ROCK = { levels: [6000, 1500, 400], density: 512, resolution: 1024 } as const;
const DEBRIS = { levels: [5000, 1400, 350], density: 1024, resolution: 512 } as const;
const GROUND = { levels: [400], density: 512, resolution: 1024 } as const;
const HERD = { levels: [14000, 5000, 1600], density: 1024, resolution: 1024 } as const;
/** An elephant is five metres long, so it has fewer points for each metre. */
const GIANT = { levels: [18000, 6000, 2000], density: 512, resolution: 2048 } as const;
/** The pale dust of the plain lies on it. */
const HIDE = { skin: '#a1978a', dust: 0.7, dustColour: '#cdb999', mudColour: '#a08c72', folds: 0.5 } as const;
const SMALL = { levels: [9000, 3000, 1000], density: 2048, resolution: 512 } as const;
/** The lion jumps on it: as long as all four feet need, and flat on top. The same form in each world, so that the feet know it. */
const PERCH = { width: 4.7, height: 1.15, depth: 2.3, flatTop: 1, irregular: 0.35, taper: 0.12, undercut: 0.25, ledges: 2, rubble: 5, basin: 0 } as const;
const RED = { rock: 'red sandstone', moss: 0, crust: 0.1, damp: 0, stains: 0.6, fallen: 0, grass: 0, strong: 0.85, ground: 'clay', footGround: 'clay' } as const;

export const CATALOGUE = [
  { id: 'lion', object: 'lion', preset: 'lion', settings: { headTurn: 0, dust: 0.1, muscle: 1, bodyLength: 0.87, belly: 0.3, chest: 1.03, legLength: 1.15, maneFall: 0.2, neckRaise: 0.6, maneMany: 1.8, maneCheeks: 0.85, maneNeck: 1.15, maneBreast: 0.4, maneCrown: 1.05, shoulders: 0, elbows: 0, maneCurl: 0.7, maneWild: 0.16, maneDark: 0.72, maneFront: '#94703f', maneBack: '#3a2a20', mask: 1.2, pale: 0.45, saddle: 0.45, cloud: 0.25, coat: '#a5764a', light: '#cdab7c', dark: '#5f4a34', nose: '#7a4c44', eye: '#b5782a', eyeOpen: 1.1, eyeSize: 1.4, pupil: 0.86, earSize: 0.95, whiskers: 0.6, bellyMane: 0 }, levels: [130000], density: 4096, resolution: 2048, moves: ['Run', 'Bound', 'Trot'] },
  { id: 'lioness', object: 'lion', preset: 'lioness', settings: { headTurn: 0, dust: 0.1, muscle: 0.95, bodyLength: 0.88, belly: 0.25, chest: 1, legLength: 1.15, neckRaise: 0.6, mask: 1.1, pale: 0.45, saddle: 0.4, cloud: 0.25, coat: '#ad865f', light: '#cdab7c', dark: '#6b553d', nose: '#7a4c44', eye: '#b5782a', eyeOpen: 1.1, eyeSize: 1.4, pupil: 0.86, earSize: 0.95, whiskers: 0.6 }, levels: [60000], density: 2048, resolution: 2048, moves: ['Run', 'Bound', 'Trot'] },
  { id: 'cub', object: 'lion', preset: 'cub', settings: { headTurn: 0, dust: 0.05, legLength: 1, spots: 0.7, coat: '#b48d64', light: '#d8b98c', dark: '#73593f', eye: '#8d7a4a', whiskers: 0.5 }, levels: [24000], density: 2048, resolution: 1024, moves: ['Run'] },
  { id: 'gazelle', object: 'deer', preset: 'hind', settings: { height: 0.92, bodyLength: 0.94, chest: 0.85, belly: 0, muscle: 0.8, neckLength: 1.1, neckThickness: 0.68, headSize: 0.98, headTurn: 0, earLength: 0.2, antlerSize: 0.42, tines: 1, antlerSpread: 0.45, antlerCurve: 0.55, antlerThickness: 0.9, legLength: 1.2, legThickness: 0.85, tailLength: 0.16, coat: '#b98a57', neck: '#b58d60', pale: '#efe3cd', antler: '#4a3f36', hoof: '#221c18', backLine: 0.35, rump: 1 }, levels: [36000], density: 2048, resolution: 1024, moves: ['Leap', 'Trot', 'Graze', 'Look around'] },

  { id: 'forest-oak', object: 'any-tree', preset: 'oak', settings: { height: 21, width: 0.72, clear: 0.42, girth: 0.05, crook: 0.6, bark: '#6e5238' }, seed: 3, ...TREE },
  { id: 'forest-tall', object: 'any-tree', preset: 'birch', settings: { height: 24, clear: 0.5, width: 0.42, girth: 0.03, bark: '#7a6046', foliage: '#5f7d36' }, seed: 5, ...TREE },
  { id: 'forest-young', object: 'any-tree', preset: 'oak', settings: { height: 8, width: 0.8, clear: 0.22, girth: 0.025, crook: 0.5, bark: '#735a40', foliage: '#6b8a3c' }, seed: 9, ...TREE },
  { id: 'fern', object: 'fern', preset: 'lady', ...FERN },
  { id: 'bracken', object: 'fern', preset: 'bracken', ...FERN },
  { id: 'forest-bush', object: 'any-bush', preset: 'wild', levels: [5000, 1600, 420], density: 1024, resolution: 512 },
  { id: 'forest-grass', object: 'grass-clump', preset: 'shortMeadow', settings: { height: 0.34 }, ...PLANT, levels: [1500, { triangles: 520, settings: { tillers: 60, width: 0.0052, heads: 4 } }, { triangles: 190, settings: { tillers: 40, width: 0.007, heads: 0 } }] },
  { id: 'forest-cover', object: 'any-bush', preset: 'groundCover', levels: [4200, 1500, 420], density: 1024, resolution: 512 },
  // Only what lies on this ground is drawn: its fallen leaves and twigs.
  { id: 'litter', object: 'ground', preset: 'forestFloor', settings: { width: 2.4, depth: 2.4, relief: 0, level: 1, leaves: 1, twigs: 1, stones: 0.4, plants: 0 }, levels: [7000, 2200], density: 512, resolution: 512 },
  { id: 'fallen-branch', object: 'forest-debris', preset: 'mossy old branch', ...DEBRIS },
  { id: 'brushwood', object: 'forest-debris', preset: 'brushwood heap', ...DEBRIS },
  { id: 'leaf-drift', object: 'forest-debris', preset: 'leaf drift', ...DEBRIS },
  { id: 'moss-log', object: 'fallen-log', preset: 'mossyRotten', settings: { length: 5.6, width: 0.62, branches: 5, branchLength: 0.35 }, ...ROCK },
  { id: 'moss-rock', object: 'boulder', preset: 'rounded', settings: { moss: 0.65 }, ...ROCK },
  { id: 'stump', object: 'tree-stump', preset: 'largeOldRoots', ...ROCK },

  { id: 'acacia', object: 'any-tree', preset: 'acacia', settings: { foliage: '#7c7a35' }, seed: 2, ...TREE },
  { id: 'gold-grass', object: 'grass-clump', preset: 'dry', settings: { height: 0.95, heads: 26, head: 'panicle', headHeight: 1.45, tillers: 90, leaf: '#b3924c', straw: '#cfae6c' }, ...PLANT },
  { id: 'field-rock', object: 'boulder', preset: 'slab', settings: { rock: 'sandstone', moss: 0, lichen: 0.4 }, ...ROCK },

  { id: 'perch-moss', object: 'boulder', preset: 'slab', settings: { ...PERCH, moss: 0.5, lichen: 0.5 }, ...ROCK, levels: [9000, 2200, 500] },
  { id: 'perch-gold', object: 'boulder', preset: 'slab', settings: { ...PERCH, rock: 'sandstone', moss: 0, lichen: 0.45 }, ...ROCK, levels: [9000, 2200, 500] },
  { id: 'perch-red', object: 'boulder', preset: 'slab', settings: { ...PERCH, rock: 'sandstone', stone: '#b5633f', layerColor: '#8f4a30', layers: 0.7, moss: 0, lichen: 0.05, damp: 0 }, ...ROCK, levels: [9000, 2200, 500] },
  { id: 'red-wall', object: 'cliff', preset: 'sandstone wall', settings: { ...RED, length: 18, height: 14, depth: 6, leftHeight: 14, rightHeight: 14, gullies: 3, ledges: 3, uneven: 0.7 }, levels: [14000, 4000, 1200], density: 256, resolution: 1024 },
  { id: 'red-wall-wild', object: 'cliff', preset: 'gorge wall', settings: { ...RED, piece: 'stands alone', length: 18, height: 14, depth: 6, leftHeight: 14, rightHeight: 14, gullies: 5, ledges: 2, uneven: 1, undercut: 0.3 }, seed: 7, levels: [14000, 4000, 1200], density: 256, resolution: 1024 },
  { id: 'red-stack', object: 'cliff', preset: 'rock stack', settings: { ...RED, height: 12 }, levels: [9000, 3000, 900], density: 256, resolution: 1024 },
  { id: 'red-bridge', object: 'cliff', preset: 'natural bridge', settings: { ...RED, piece: 'stands alone', length: 24, height: 14, leftHeight: 14, rightHeight: 14, opening: 'arch', openingWidth: 9, openingHeight: 9 }, levels: [16000, 5000], density: 256, resolution: 1024 },
  { id: 'moss-wall', object: 'cliff', preset: 'granite face', settings: { length: 13, height: 13.6, depth: 6, leftHeight: 13, rightHeight: 13, gullies: 3, ledges: 4, ledgeDepth: 1.1, uneven: 0.9, moss: 0.6, damp: 0.6, stains: 0.8, fallen: 0, grass: 0, tint: '#8d8f86' }, seed: 4, levels: [14000, 4000, 1200], density: 256, resolution: 1024 },
  { id: 'gold-wall', object: 'cliff', preset: 'sandstone wall', settings: { length: 16, height: 13.6, depth: 6, leftHeight: 13.6, rightHeight: 13.6, gullies: 4, ledges: 3, uneven: 0.9, moss: 0, crust: 0.2, damp: 0, stains: 0.7, strong: 0.85, fallen: 0, grass: 0, tint: '#e2b98a' }, seed: 3, levels: [14000, 4000, 1200], density: 256, resolution: 1024 },
  { id: 'river-stone', object: 'river-stones', preset: 'single', settings: { largest: 0.62, wet: 0.5, algae: 0.25 }, levels: [900, 260, 80], density: 512, resolution: 512 },
  { id: 'red-river-stone', object: 'river-stones', preset: 'single', settings: { largest: 0.62, wet: 0.4, stone: '#94694f', mixed: 0.25, veins: 0.2 }, seed: 2, levels: [900, 260, 80], density: 512, resolution: 512 },
  { id: 'river-bank', object: 'river-stones', preset: 'bank', settings: { largest: 0.3, wet: 0.35, algae: 0.15 }, levels: [5000, 1400, 420], density: 512, resolution: 512 },
  { id: 'red-rock', object: 'boulder', preset: 'sharp', settings: { rock: 'sandstone', stone: '#b5633f', layerColor: '#8f4a30', layers: 0.7, moss: 0, lichen: 0.05, damp: 0 }, ...ROCK },
  { id: 'scrub', object: 'any-bush', preset: 'winter', settings: { height: 0.7, width: 1.1, depth: 1.1, bark: '#8d7a62', cover: 0.12, foliage: '#8f8b56', leaf: 0.02 }, levels: [5000, 1600, 420], density: 1024, resolution: 512 },
  { id: 'dead-tree', object: 'any-tree', preset: 'dead', settings: { height: 6 }, ...TREE },

  { id: 'cattails', object: 'reeds', preset: 'cattails', ...REED },
  { id: 'reeds', object: 'reeds', preset: 'bed', settings: { age: 0.35 }, ...REED },
  { id: 'sedge', object: 'reeds', preset: 'sedge', levels: [2700, { triangles: 900, settings: { density: 0.4, leafWide: 1.8 } }, { triangles: 260, settings: { density: 0.12, leafWide: 2 } }], density: 1024, resolution: 512 },
  { id: 'mangrove', object: 'any-tree', preset: 'mangrove', settings: { height: 10, crook: 1, cover: 0.45, foliage: '#5c6b45', bark: '#5f584e' }, seed: 4, ...TREE },
  { id: 'swamp-willow', object: 'any-tree', preset: 'willow', settings: { height: 12, crook: 1, cover: 0.5, foliage: '#66754a', bark: '#575048' }, seed: 6, ...TREE },

  { id: 'ancient-oak', object: 'any-tree', preset: 'oak', settings: { height: 18, width: 1, clear: 0.3, girth: 0.1, flare: 1, crook: 1, bark: '#4d4a4a', foliage: '#3c5548' }, seed: 11, ...TREE },
  { id: 'glow-blue', object: 'mushroom', preset: 'blue fantasy', settings: { group: 9, spread: 0.7 }, levels: [5000, 1400], density: 2048, resolution: 512 },
  { id: 'glow-amber', object: 'mushroom', preset: 'slim group', settings: { height: 0.24, group: 12, spread: 0.6, skin: '#e09a3c', edge: '#ffd58a', gill: '#ffdf9e', stem: '#e8c892' }, levels: [5000, 1400, 350], density: 2048, resolution: 512 },
  { id: 'glow-bell', object: 'any-plant', preset: 'tulip', settings: { height: 0.6, stems: 5, bloom: 5, bell: 1, nod: 0.9, petals: 6, flowerSize: 0.16, flower: '#58c8d8', middle: '#bff4ff', foliage: '#2f5a50' }, ...PLANT },

  // The herds and birds that live beside the way, see src/game/life.
  { id: 'stag', object: 'deer', preset: 'redStag', settings: { headTurn: 0 }, ...HERD, moves: ['Walk', 'Trot', 'Leap', 'Graze', 'Look around'] },
  { id: 'hind', object: 'deer', preset: 'hind', settings: { headTurn: 0 }, ...HERD, moves: ['Walk', 'Trot', 'Leap', 'Graze', 'Look around'] },
  { id: 'fawn', object: 'deer', preset: 'fawn', settings: { headTurn: 0 }, ...HERD, moves: ['Walk', 'Trot', 'Leap', 'Graze', 'Look around'] },
  { id: 'fallow', object: 'deer', preset: 'fallowBuck', settings: { headTurn: 0 }, ...HERD, moves: ['Walk', 'Trot', 'Leap', 'Graze', 'Look around'] },
  { id: 'hare', object: 'rabbit', preset: 'hare', settings: { headTurn: 0 }, ...SMALL, moves: ['Hop', 'Run', 'Alert', 'Graze'] },
  { id: 'fox', object: 'fox', preset: 'redFox', settings: { headTurn: 0 }, ...SMALL, moves: ['Walk', 'Run', 'Look around'] },
  { id: 'crow', object: 'crow', preset: 'carrion', ...SMALL, moves: ['Idle', 'Walk', 'Peck', 'Fly'] },
  { id: 'zebra', object: 'zebra', preset: 'plains', settings: { headTurn: 0 }, ...HERD, moves: ['Walk', 'Trot', 'Gallop', 'Graze', 'Look around'] },
  { id: 'zebra-foal', object: 'zebra', preset: 'foal', settings: { headTurn: 0 }, ...HERD, moves: ['Walk', 'Trot', 'Gallop', 'Graze', 'Look around'] },
  { id: 'elephant', object: 'elephant', preset: 'africanCow', settings: { headTurn: 0, ...HIDE }, ...GIANT, moves: ['Walk', 'Drink', 'Raise trunk'] },
  { id: 'elephant-bull', object: 'elephant', preset: 'africanBull', settings: { headTurn: 0, ...HIDE }, ...GIANT, moves: ['Walk', 'Drink', 'Raise trunk'] },
  { id: 'elephant-calf', object: 'elephant', preset: 'calf', settings: { headTurn: 0, height: 1.5, ...HIDE }, ...GIANT, levels: [9000, 3500, 1200], moves: ['Walk', 'Drink', 'Raise trunk'] },
  { id: 'eagle', object: 'eagle', preset: 'golden', ...SMALL, moves: ['Soar', 'Flap'] },
  { id: 'duck', object: 'duck', preset: 'swimming', ...SMALL },
  { id: 'egret', object: 'heron', preset: 'whiteEgret', ...SMALL, moves: ['Idle', 'Look around', 'Strike', 'Fly'] },
  { id: 'heron', object: 'heron', preset: 'greyHeron', ...SMALL, moves: ['Idle', 'Look around', 'Strike', 'Fly'] },
  { id: 'frog', object: 'frog', preset: 'bullfrog', settings: { length: 0.2 }, ...SMALL, moves: ['Idle', 'Hop'] },

  // Only their two pictures are used, as the materials of the land.
  { id: 'land-forest', object: 'ground', preset: 'forestFloor', ...GROUND },
  { id: 'land-moss', object: 'ground', preset: 'forestFloor', settings: { kind: 'moss', leaves: 0, twigs: 0 }, ...GROUND },
  { id: 'land-dry', object: 'ground', preset: 'meadow', settings: { kind: 'dry grass', plants: 0 }, ...GROUND },
  { id: 'land-earth', object: 'ground', preset: 'earthTile', settings: { plants: 0, stones: 0 }, ...GROUND },
  { id: 'land-clay', object: 'ground', preset: 'crackedEarth', settings: { kind: 'clay' }, ...GROUND },
  { id: 'land-needles', object: 'ground', preset: 'forestFloor', settings: { kind: 'needles', leaves: 0, twigs: 0 }, ...GROUND },
  { id: 'land-gravel', object: 'ground', preset: 'gravel', settings: { outline: 'tile', plants: 0, stones: 0 }, ...GROUND },
  { id: 'land-mud', object: 'ground', preset: 'mudPuddles', settings: { kind: 'mud', water: 0, hollows: 0 }, ...GROUND },
] as const satisfies readonly ObjectOrder[];

export type ObjectId = (typeof CATALOGUE)[number]['id'];
