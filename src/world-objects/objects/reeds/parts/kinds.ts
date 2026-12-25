/** How each kind of plant is made. Lengths are parts of its height, so a tall one is not a stretched short one's picture. */
export interface Kind {
  /** Plants on a square metre at a density of 1. */
  dense: number;
  /** Radius of the stem at its foot, and what is left of it at the tip. */
  thick: number;
  taper: number;
  /** Sides of a stem that is triangular in nature, 0 for a round one. */
  edges: number;
  /** Places where a leaf sits on the stem. */
  nodes: number;
  /** Leaves on the stem, or from the ground when `basal`. */
  leaves: number;
  basal: boolean;
  leafLong: number;
  /** Width of a leaf as a part of its length. */
  leafWide: number;
  /** Angle between leaf and stem, in radians, and how much it falls over. */
  open: number;
  fall: number;
  head: "plume" | "cob" | "cluster" | "spikes" | "umbrella";
  headLong: number;
  /** Width of a head as a part of its length. */
  headWide: number;
  /** How far the stems lean out of the middle of the patch. */
  splay: number;
  /** Height of one plant for others of the same patch, at least. */
  low: number;
}

export const KINDS = {
  reed: { dense: 44, thick: 0.0021, taper: 0.4, edges: 0, nodes: 13, leaves: 10, basal: false, leafLong: 0.2, leafWide: 0.068, open: 0.5, fall: 1.35, head: "plume", headLong: 0.17, headWide: 0.4, splay: 0.05, low: 0.74 },
  cattail: { dense: 34, thick: 0.0028, taper: 0.62, edges: 0, nodes: 0, leaves: 7, basal: true, leafLong: 0.96, leafWide: 0.0115, open: 0.13, fall: 0.7, head: "cob", headLong: 0.1, headWide: 0.13, splay: 0.1, low: 0.8 },
  bulrush: { dense: 130, thick: 0.0036, taper: 0.3, edges: 0, nodes: 0, leaves: 0, basal: true, leafLong: 0.3, leafWide: 0.03, open: 0.2, fall: 0.5, head: "cluster", headLong: 0.07, headWide: 0.5, splay: 0.16, low: 0.62 },
  sedge: { dense: 420, thick: 0.0022, taper: 0.5, edges: 3, nodes: 0, leaves: 6, basal: true, leafLong: 1.2, leafWide: 0.0125, open: 0.2, fall: 1.7, head: "spikes", headLong: 0.17, headWide: 0.4, splay: 0.55, low: 0.7 },
  papyrus: { dense: 17, thick: 0.0052, taper: 0.5, edges: 3, nodes: 0, leaves: 3, basal: true, leafLong: 0.16, leafWide: 0.13, open: 0.12, fall: 0.35, head: "umbrella", headLong: 0.15, headWide: 0.55, splay: 0.2, low: 0.62 },
  giant: { dense: 15, thick: 0.0036, taper: 0.42, edges: 0, nodes: 17, leaves: 15, basal: false, leafLong: 0.155, leafWide: 0.1, open: 0.62, fall: 1.7, head: "plume", headLong: 0.17, headWide: 0.34, splay: 0.07, low: 0.68 },
} satisfies Record<string, Kind>;
export type KindName = keyof typeof KINDS;
export const KIND_NAMES = Object.keys(KINDS) as KindName[];

/** What all plants of one patch have in common. */
export interface Look {
  kind: KindName;
  /** Height of a whole plant in metres. */
  height: number;
  leafLong: number;
  leafWide: number;
  bend: number;
  age: number;
  /** -x and -z part of the wind, 0 to 1. */
  windX: number;
  windZ: number;
}
/** Side of the drawing on a stem, which has two nodes. */
export const stemMetres = ({ kind, height }: Look) => (KINDS[kind].nodes > 0 ? Math.min(Math.max(Math.round(((height * 2) / KINDS[kind].nodes) * 1000) / 1000, 0.04), 0.8) : 0.3);
export const leafLength = ({ kind, height, leafLong }: Look) => height * KINDS[kind].leafLong * leafLong;
export const leafWidth = (look: Look) => leafLength(look) * KINDS[look.kind].leafWide * (look.leafWide / Math.max(look.leafLong, 0.1));
