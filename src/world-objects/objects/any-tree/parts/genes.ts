/** Everything that makes one species differ from another. All numbers are continuous, so any two species can be mixed. */
export interface Genes {
  /** Metres. */
  height: number;
  /** Crown width as a part of the height. */
  width: number;
  /** Part of the height without branches. */
  clear: number;
  /** Where the crown is widest: 0 at its foot, 1 at its top. */
  peak: number;
  /** Top of the crown: 0 a point, 0.5 round, 1 a flat table. */
  flat: number;
  /** Trunk radius at the ground as a part of the height. */
  girth: number;
  /** Swollen trunk. */
  bottle: number;
  flare: number;
  /** Arching roots that carry the trunk. */
  stilts: number;
  stems: number;
  lean: number;
  /** Bends of trunk and branches. */
  crook: number;
  /** 1 one trunk up to the top, 0 the trunk divides where the crown starts. */
  leader: number;
  boughs: number;
  /** 1 branches in tiers, 0 a spiral. */
  whorl: number;
  /** Degrees between the trunk and a branch where it starts. */
  angle: number;
  /** Turn of a branch along its way: -1 hangs down, 1 climbs. */
  curve: number;
  /** Side branches on each branch. */
  forks: number;
  /** 1 side branches lie in flat layers, 0 all around. */
  layers: number;
  /** The last twigs hang like curtains. */
  weep: number;
  /** 1 a branch is one large feathered leaf. */
  frond: number;
  /** Leaf length in metres, and its width as a part of the length. */
  leaf: number;
  leafWidth: number;
  cover: number;
  /** Part of the foliage that is flowers. */
  bloom: number;
  /** Radius of a free room inside the crown, for a tree house: limbs grow around it, and its +z side stays open. 0 is no room. */
  room: number;
  /** Metres: floor and top of the room, and its middle next to the foot of the tree. */
  roomFrom: number;
  roomTo: number;
  roomX: number;
  roomZ: number;
  /** Death, each from 0 to 1. The trunk is broken off, with long or short splinters. */
  snap: number;
  splinters: number;
  /** Rot opened the trunk. */
  hollow: number;
  /** Bark that is gone. */
  bared: number;
  burnt: number;
  /** 0 stands, 0.3 leans on nothing, 1 lies on the ground. */
  fallen: number;
  /** Roots that no soil covers. */
  rootsOut: number;
}
export interface Looks {
  bark: string;
  foliage: string;
  flower: string;
}
export type Species = Genes & Looks;

const BROADLEAF: Species = {
  height: 12, width: 0.85, clear: 0.24, peak: 0.4, flat: 0.55, girth: 0.024, bottle: 0, flare: 0.5, stilts: 0, stems: 1, lean: 0, crook: 0.4,
  leader: 0.45, boughs: 13, whorl: 0, angle: 55, curve: 0.25, forks: 7, layers: 0.2, weep: 0, frond: 0, leaf: 0.12, leafWidth: 0.6, cover: 0.8, bloom: 0,
  room: 0, roomFrom: 2.4, roomTo: 5, roomX: 0, roomZ: 0,
  snap: 0, splinters: 0.5, hollow: 0, bared: 0, burnt: 0, fallen: 0, rootsOut: 0,
  bark: "#7d7165", foliage: "#5d7a34", flower: "#f0b9c8",
};
const CONIFER: Partial<Species> = {
  leader: 1, whorl: 0.8, boughs: 60, clear: 0.08, peak: 0.02, flat: 0, crook: 0.08, layers: 0.9, forks: 9, angle: 85, leaf: 0.09, leafWidth: 0.05, foliage: "#456238", cover: 1,
};

export const SPECIES = {
  oak: { ...BROADLEAF, height: 11, width: 1.3, clear: 0.2, girth: 0.05, flare: 0.8, crook: 0.85, leader: 0.12, boughs: 14, angle: 78, curve: 0.3, forks: 7, bark: "#7f7466" },
  roomForAHouse: { ...BROADLEAF, height: 10.5, width: 1, clear: 0.17, girth: 0.05, flare: 0.8, crook: 0.6, leader: 0.4, boughs: 14, angle: 80, curve: 0.3, room: 2.4, bark: "#7f7466" },
  spruce: { ...BROADLEAF, ...CONIFER, height: 20, width: 0.38, curve: 0.15, girth: 0.016, angle: 98, bark: "#7b6355" },
  scotsPine: { ...BROADLEAF, ...CONIFER, height: 17, width: 0.5, clear: 0.55, peak: 0.35, flat: 0.6, boughs: 24, whorl: 0.4, crook: 0.5, angle: 72, curve: 0.3, layers: 0.6, leaf: 0.13, bark: "#a9714d", foliage: "#5a7a4a" },
  birch: { ...BROADLEAF, height: 15, width: 0.42, clear: 0.22, girth: 0.011, leader: 0.95, boughs: 24, angle: 38, curve: -0.25, weep: 0.45, crook: 0.3, forks: 8, leaf: 0.07, bark: "#d9d5cb", foliage: "#86a043" },
  willow: { ...BROADLEAF, height: 11, width: 1.15, clear: 0.2, girth: 0.036, leader: 0.15, boughs: 12, angle: 55, curve: -0.1, weep: 1, forks: 10, leaf: 0.13, leafWidth: 0.14, bark: "#6f6455", foliage: "#93a94d" },
  cypress: { ...BROADLEAF, ...CONIFER, height: 16, width: 0.15, clear: 0.04, peak: 0.3, flat: 0.2, whorl: 0, angle: 25, curve: 0.7, layers: 0, boughs: 70, forks: 6, leaf: 0.07, leafWidth: 0.12, bark: "#7a6a5c", foliage: "#3b5a34" },
  acacia: { ...BROADLEAF, height: 8, width: 1.7, clear: 0.5, peak: 0.75, flat: 1, girth: 0.026, leader: 0, boughs: 8, angle: 58, curve: -0.3, layers: 1, forks: 11, leaf: 0.06, leafWidth: 0.35, bark: "#6b5a48", foliage: "#6f8a3b" },
  cherry: { ...BROADLEAF, height: 6.5, width: 1.25, clear: 0.24, girth: 0.03, leader: 0.05, boughs: 13, angle: 66, curve: 0, crook: 0.55, forks: 7, leaf: 0.09, bloom: 0.92, bark: "#5e4a42", foliage: "#7f9a4e", flower: "#f4bfd0" },
  baobab: { ...BROADLEAF, height: 14, width: 0.85, clear: 0.62, peak: 0.6, flat: 0.8, girth: 0.12, bottle: 0.5, flare: 0.3, leader: 0, boughs: 9, angle: 70, curve: 0.4, crook: 0.9, forks: 6, cover: 0.35, leaf: 0.13, bark: "#a3907e", foliage: "#6f8a43" },
  coconutPalm: { ...BROADLEAF, height: 13, width: 0.6, clear: 0.95, peak: 0.6, flat: 0.5, girth: 0.013, flare: 0.7, lean: 0.35, crook: 0.15, leader: 1, boughs: 26, angle: 72, curve: -0.75, forks: 0, frond: 1, leaf: 0.75, leafWidth: 0.07, cover: 1, bark: "#a89c8c", foliage: "#66853a" },
  bamboo: { ...BROADLEAF, height: 9, width: 0.55, clear: 0.3, peak: 0.55, flat: 0.4, girth: 0.0045, flare: 0, stems: 16, leader: 1, crook: 0.12, boughs: 13, angle: 48, curve: -0.2, forks: 4, leaf: 0.2, leafWidth: 0.13, bark: "#8fa04c", foliage: "#7fa03e" },
  mangrove: { ...BROADLEAF, height: 7, width: 1.05, clear: 0.42, girth: 0.022, flare: 0, stilts: 1, leader: 0.2, boughs: 13, crook: 0.7, angle: 66, forks: 7, leaf: 0.11, leafWidth: 0.45, bark: "#77675a", foliage: "#4d7038" },
  bonsai: { ...BROADLEAF, height: 0.55, width: 1.3, clear: 0.3, peak: 0.25, flat: 0.6, girth: 0.07, flare: 1, lean: 0.45, crook: 1, leader: 0.75, boughs: 7, angle: 85, curve: 0.05, layers: 1, forks: 9, leaf: 0.018, leafWidth: 0.25, bark: "#74604e", foliage: "#4a6b36" },
  dead: { ...BROADLEAF, height: 9, width: 0.8, clear: 0.28, girth: 0.035, crook: 1, leader: 0.35, boughs: 9, angle: 60, forks: 4, cover: 0, bark: "#9a9186" },
  snapped: { ...BROADLEAF, height: 9, width: 0.7, clear: 0.2, girth: 0.045, crook: 0.7, leader: 0.7, boughs: 8, angle: 65, forks: 3, cover: 0, bark: "#8c8072", snap: 0.62, splinters: 0.7, bared: 0.35 },
  hollowOak: { ...BROADLEAF, height: 8, width: 0.95, clear: 0.34, girth: 0.075, flare: 0.8, crook: 1, leader: 0.3, boughs: 7, angle: 66, forks: 4, cover: 0, bark: "#857a6c", hollow: 0.85, snap: 0.12, splinters: 0.3, bared: 0.22 },
  uprooted: { ...BROADLEAF, height: 11, width: 0.55, clear: 0.42, girth: 0.032, crook: 0.6, leader: 0.7, boughs: 12, angle: 48, forks: 4, cover: 0, bark: "#7f7467", fallen: 1, rootsOut: 0.8, bared: 0.15 },
  burnt: { ...BROADLEAF, height: 10, width: 0.45, clear: 0.3, girth: 0.03, crook: 0.5, leader: 0.95, boughs: 16, angle: 72, forks: 3, cover: 0, bark: "#6e6459", burnt: 0.9, snap: 0.15, splinters: 0.25 },
  leaningSnag: { ...BROADLEAF, height: 9, width: 0.6, clear: 0.35, girth: 0.034, crook: 0.9, leader: 0.6, boughs: 8, angle: 58, forks: 3, cover: 0, bark: "#948a7d", fallen: 0.28, rootsOut: 0.55, bared: 0.6, snap: 0.2 },
  driftwood: { ...BROADLEAF, height: 5, width: 0.7, clear: 0.3, girth: 0.05, crook: 1, leader: 0.4, boughs: 6, angle: 62, forks: 3, cover: 0, bark: "#a39a8c", bared: 1, fallen: 0.94, rootsOut: 1, snap: 0.34, splinters: 0.15 },
} satisfies Record<string, Species>;
