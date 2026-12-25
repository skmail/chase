/**
 * A wall or a roof of laid pieces, told in numbers. The pieces lie by a rule that the graphics card calculates for each point, so a
 * wall never repeats, and each piece is a picture of a real body, so it stays sharp. Colours and numbers belong to one house, and all
 * houses share the pictures. Every number can move without a step.
 */

/** Pictures of bodies, see bodies.ts. */
export type PieceKind = "stone" | "block" | "brick" | "slate" | "tail" | "shingle" | "board" | "straw";
/** The grain of a material, see sheets.ts. */
export type Grain = "rock" | "clay" | "wood" | "plaster" | "straw";

export interface Laid {
  piece: PieceKind;
  grain: Grain;
  /** Height of a row in metres. On a roof, the part of a piece that is seen. */
  rise: number;
  /** Width of a piece in metres, on average. */
  wide: number;
  /** Width of the joints in metres. */
  joint: number;
  /** 0 is laid by machine, 1 by eye with what lay around. */
  irregular: number;
  /** 0 is one piece beside the other, 1 cuts most places into large and small pieces: rubble. */
  split: number;
  /** How far each row moves along, in pieces: 0 stands in columns, 0.5 is a running bond, 0.33 a slate roof with three ways. */
  offset: number;
  /** 1 lays a head beside each long brick, the Flemish bond (`offset` 0.75). */
  heads: number;
  /** 1 makes every second row of heads only, the English bond (`offset` 0.25). */
  alternate: number;
  /** Each row lies on the row below it: tiles, slates, shingles, thatch. */
  lapped: boolean;
  /** Rows stand upright: boards beside each other. */
  upright: boolean;
  /** How deep the relief is, 1 as the bodies are made. */
  relief: number;
  /** How much the tone differs from piece to piece, 0 to 1. */
  vary: number;
  /** Some pieces take another colour, and this many of them do, 0 to 1. */
  second: string;
  share: number;
  /** Colour of the joints, and of what lies under the pieces. */
  bed: string;
  /** Plaster over the pieces. `left` is how much is still there: 0 none, 1 all of it. */
  plaster: { color: string; left: number } | null;
  /** Colour of the pieces. `laidSurface` sets it, because the surface has the colour of the plaster where there is plaster. */
  main?: string;
  /** The mesh has the places on the building, see `placeWall`. Without them there is no weather and no fit at corners. */
  placed: boolean;
  weather: Weather;
  /** Another wall by the same rule. */
  seed: number;
}

/** What the years do, each from 0 to 1. It follows from the place on the building. */
export interface Weather {
  /** Water that rises from the ground. */
  damp: number;
  /** Green in the joints, at the foot and where water stays. */
  moss: number;
  /** Dark runs below sills and chimneys. */
  streaks: number;
  /** Pale where the sun and the rain reach: high up. */
  sun: number;
  /** Rubbed light at outer corners, dark dust in inner ones. */
  corners: number;
  /** Large soft tones. */
  clouds: number;
}

export const CALM_WEATHER: Weather = { damp: 0.5, moss: 0.25, streaks: 0.5, sun: 0.4, corners: 0.5, clouds: 0.5 };

const WALL: Laid = {
  piece: "stone", grain: "rock", rise: 0.17, wide: 0.42, joint: 0.004, irregular: 0.9, split: 0.6, offset: 0.5, heads: 0, alternate: 0,
  lapped: false, upright: false, relief: 0.8, vary: 0.5, second: "#8d8271", share: 0.3, bed: "#a39a88", plaster: null, placed: true,
  weather: CALM_WEATHER, seed: 1,
};
const ROOF: Laid = { ...WALL, piece: "slate", rise: 0.2, wide: 0.26, joint: 0.004, irregular: 0.35, split: 0, lapped: true, second: "#575a59", bed: "#3a3733", weather: { ...CALM_WEATHER, damp: 0 } };

/** Starting points. Any number between them is a wall or a roof too. */
export const LAID = {
  rubble: WALL,
  cutStone: { ...WALL, piece: "block", rise: 0.3, wide: 0.62, joint: 0.007, irregular: 0.3, split: 0, vary: 0.35, second: "#968a74", share: 0.2 },
  brick: { ...WALL, piece: "brick", grain: "clay", rise: 0.075, wide: 0.25, joint: 0.01, irregular: 0.06, split: 0, vary: 0.45, second: "#75493c", share: 0.25, bed: "#b3a894" },
  plaster: { ...WALL, plaster: { color: "#d8cbb2", left: 1 } },
  planks: { ...WALL, piece: "board", grain: "wood", rise: 0.17, wide: 2.9, joint: 0.002, irregular: 0.5, split: 0, offset: 0.37, vary: 0.5, second: "#83735e", share: 0.3, bed: "#4a3d30" },
  slates: ROOF,
  tiles: { ...ROOF, piece: "tail", grain: "clay", rise: 0.155, wide: 0.18, irregular: 0.2, second: "#7c4531", share: 0.25 },
  shingles: { ...ROOF, piece: "shingle", grain: "wood", rise: 0.17, wide: 0.13, irregular: 0.8, second: "#756a5c", share: 0.35 },
  thatch: { ...ROOF, piece: "straw", grain: "straw", rise: 0.36, wide: 0.62, joint: 0, irregular: 1, relief: 0.45, vary: 0.05, second: "#967f52", share: 0, bed: "#6d5b3a" },
} as const satisfies Record<string, Laid>;
