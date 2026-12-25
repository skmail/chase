import type { Family } from "./areas.ts";
import type { HANDS } from "./brushwork.ts";
import type { FinishName } from "./finishes.ts";
import type { Brush } from "./paint.ts";
import type { Palette } from "./palette.ts";
import type { Sewing } from "./sewing.ts";

/** Light in steps, for the shader in tones.ts. It stands here because raw WebGPU reads this table and has no three.js. */
export interface Tones {
  /** The tint of the shadow and of the half tone. Light is white. */
  shadow: string;
  half: string;
  /** From how much light on there is a half tone, and full light. */
  from: [number, number];
  /** Strength of the light line on the side away from the light. */
  rim: number;
  /** Dots or lines in the dark, in this colour. */
  ink: "none" | "dots" | "hatch";
  inkColor: string;
}

/**
 * Every generator works in every style here. A generator reads the fields and never the name,
 * so a new style is one new entry in this table.
 */
export interface Style {
  /** Generators read these three. */
  /** Multiplier for segment counts and for how much small detail is built. 1 = full detail. */
  detail: number;
  /** 0 = real proportions, 1 = fat, short and oversized features. */
  exaggeration: number;
  /** 0 = factory new, 1 = broken and dirty. */
  wear: number;

  /** The kit applies everything below. */
  faceted: boolean;
  /** Allowed triangles for one object, as the generator builds it. */
  triangles: { min: number; max: number };
  shape: { width: number; height: number; wobble: number };
  /** How much of a cartoon the form is, from 0 to 1: thick, round, with a waist. See cartoon.ts. */
  form: number;
  /** How round the edges get at most, as a share of the object. 0.035 without it. */
  round?: number;
  /** Large above and small below, from 0 to 1, for things without bones. */
  head?: number;
  /** Nothing thin has less than this share of the object: a wire becomes a cord. */
  cord?: number;
  /** Rebuilds the object from cells: how many along its longest side. */
  cells: { count: number; studs: boolean } | null;
  /** Small details, by their length as a share of the object: shorter ones are left out, and the others grow so many times. */
  few?: { under: number; grow: number };
  /** The changes that a mark has for this kind of style, see areas.ts. */
  asks?: Family;
  /** Paints light and shadow of the form into the colours, see paint.ts. */
  brush?: Brush;
  /** The paints that this style has, see palette.ts. */
  palette?: Palette | undefined;
  /** Stitches along the seams, or the tabs of paper, see sewing.ts. */
  sewing?: Sewing;
  /** Light in clean steps, see tones.ts. Raw WebGPU does without. */
  tones?: Tones;
  /** One size of colour squares on the whole object: so many along its longest side. */
  pixels?: number;
  /** Corners jump to a coarse grid of the screen with so many lines. */
  shakes?: number;
  light: "smooth" | "steps" | "none";
  /** Outline thickness as a fraction of the object's size. */
  outline: number;
  /** Lines along the sharp edges. */
  creases: string | null;
  /** `plain` drops the tints of the corners, for paper of one colour. */
  color: { saturation: number; lightness: number; tint: string; tintAmount: number; plain?: true };
  texture: {
    finish: FinishName;
    /** How much of the generator's own drawing stays under the finish. */
    own: number;
    relief: number;
    maxResolution: number;
    crisp: boolean;
    /** What a hand does with the finished drawing, see brushwork.ts. */
    hand?: keyof typeof HANDS;
    /** One material for everything: a tile covers this share of the object, and nothing stays of the generator's own drawing. See dress.ts. */
    share?: number;
  } | null;
}

const REALISTIC: Style = {
  detail: 1,
  exaggeration: 0,
  wear: 0.35,
  faceted: false,
  triangles: { min: 500, max: 120_000 },
  shape: { width: 1, height: 1, wobble: 0 },
  form: 0,
  cells: null,
  light: "smooth",
  outline: 0,
  creases: null,
  color: { saturation: 1, lightness: 1, tint: "#ffffff", tintAmount: 0 },
  texture: { finish: "none", own: 1, relief: 1, maxResolution: 4096, crisp: false },
};

/** Soft light from above and calm colours, for everything that is not realistic. */
const SOFT: Brush = {
  top: [1.08, 1.05, 1], foot: [0.74, 0.74, 0.88], each: 0.4, edge: 0.16, hollow: 0.6, deep: [0.45, 0.38, 0.52],
  reach: 0.014, strokes: 0, stroke: 0.04, tones: 0.05, steps: 0,
};
/** Gouache on a game model: warm light above, cool shadow below, light edges, long strokes. */
const GOUACHE: Brush = {
  top: [1.42, 1.24, 0.98], foot: [0.4, 0.38, 0.62], each: 0.5, edge: 1, hollow: 1.1, deep: [0.2, 0.14, 0.3],
  reach: 0.017, strokes: 0.95, stroke: 0.036, tones: 0.2, steps: 0,
};

const STYLISED: Style = {
  ...REALISTIC,
  detail: 0.6,
  exaggeration: 0.5,
  wear: 0,
  triangles: { min: 200, max: 80_000 },
  asks: "cartoon",
  few: { under: 0.012, grow: 1.15 },
  brush: SOFT,
  color: { ...REALISTIC.color, saturation: 1.2, lightness: 1.05 },
  texture: { finish: "flat", own: 0.6, relief: 0.35, maxResolution: 2048, crisp: false, hand: "calm" },
};
/** For styles without a drawing. It is a picture all the same, so raw WebGPU can show them. */
const PLAIN = { finish: "flat", own: 0, relief: 0, maxResolution: 16, crisp: false } as const;

const LOWPOLY: Style = {
  ...REALISTIC,
  detail: 0.2,
  exaggeration: 0.25,
  wear: 0,
  faceted: true,
  triangles: { min: 80, max: 5_000 },
  asks: "lowpoly",
  few: { under: 0.05, grow: 1 },
  palette: { row: "drawn", keep: 0.85, soft: 0.16 },
  brush: { ...SOFT, each: 0.3, edge: 0, hollow: 0.35, tones: 0.06 },
  texture: PLAIN,
};
/** Three tones also on black iron. */
const LIFTED = { keep: 1, soft: 0.1, floor: 0.46 } as const;
const TOON: Tones = { shadow: "#97929f", half: "#d2ccd6", from: [0.5, 0.95], rim: 0, ink: "none", inkColor: "#241c38" };

export const STYLES = {
  realistic: REALISTIC,
  /** A film prop: old, with dirt in every hollow and rubbed edges. */
  photoreal: {
    ...REALISTIC,
    wear: 0.75,
    brush: { ...SOFT, top: [1, 1, 1], foot: [0.62, 0.56, 0.5], each: 0, edge: 0.3, hollow: 1, deep: [0.26, 0.21, 0.17], reach: 0.01, tones: 0.1 },
    texture: { ...REALISTIC.texture!, relief: 1.35 },
  },
  /** A hero game: real materials with calm, large forms and clear edges. */
  semiRealistic: {
    ...REALISTIC,
    wear: 0.05,
    brush: { ...SOFT, each: 0.2, edge: 0.32, hollow: 0.7 },
    color: { ...REALISTIC.color, saturation: 1.15, lightness: 1.05 },
    texture: { finish: "flat", own: 0.8, relief: 0.8, maxResolution: 2048, crisp: false, hand: "calm" },
  },
  /** A white model on the table of an architect: only form and shade. */
  architectural: {
    ...REALISTIC,
    wear: 0,
    brush: { ...SOFT, top: [1, 1, 1], foot: [0.93, 0.93, 0.95], each: 0, edge: 0, hollow: 0.7, deep: [0.52, 0.53, 0.58], tones: 0 },
    color: { saturation: 0, lightness: 1, tint: "#f1eee8", tintAmount: 0.93, plain: true },
    texture: { finish: "flat", own: 0.6, relief: 0.6, maxResolution: 1024, crisp: false, hand: "calm" },
  },

  /** Clean, friendly forms with large areas of colour. */
  stylised: STYLISED,
  /** The painted models of fantasy online games. */
  handPainted: {
    ...STYLISED,
    brush: GOUACHE,
    color: { ...STYLISED.color, saturation: 1.3 },
    texture: { finish: "flat", own: 0.5, relief: 0, maxResolution: 1024, crisp: false, hand: "gouache" },
  },
  /** An animated film for children: fat, round, bent, in two or three bright colours. */
  cartoon: {
    ...STYLISED,
    exaggeration: 0.9,
    form: 1,
    head: 0.3,
    cord: 0.03,
    few: { under: 0.03, grow: 1.7 },
    palette: { row: "drawn", keep: 0.7, soft: 0.1 },
    brush: { ...SOFT, top: [1.16, 1.1, 1], foot: [0.68, 0.62, 0.76], edge: 0.3, reach: 0.022, tones: 0.07 },
    color: { ...REALISTIC.color, saturation: 1.1 },
    texture: { ...STYLISED.texture!, own: 0.25, relief: 0.1, hand: "plain" },
  },
  chibi: {
    ...STYLISED,
    detail: 0.55,
    exaggeration: 1,
    form: 0.6,
    head: 1,
    round: 0.045,
    cord: 0.045,
    few: { under: 0.04, grow: 1.9 },
    shape: { width: 1.04, height: 1, wobble: 0 },
    palette: { row: "paper", keep: 0.6, soft: 0.1 },
    brush: { ...SOFT, top: [1.16, 1.08, 1.06], foot: [0.82, 0.74, 0.84], reach: 0.026, edge: 0.25 },
    color: { ...REALISTIC.color },
    texture: { ...STYLISED.texture!, own: 0.2, relief: 0, hand: "plain" },
  },
  /** Oil on canvas: every area is made of strokes that one can count. */
  painterly: {
    ...STYLISED,
    exaggeration: 0.2,
    brush: { ...GOUACHE, edge: 0.35, strokes: 1, stroke: 0.05, tones: 0.14 },
    texture: { finish: "flat", own: 0.85, relief: 0, maxResolution: 1024, crisp: false, hand: "oil" },
  },

  toon: { ...STYLISED, palette: { row: "drawn", keep: 0.75, soft: 0.13 }, light: "steps", tones: TOON, outline: 0.0045, few: { under: 0.02, grow: 1.4 }, texture: PLAIN },
  /** A film scene: pale light, violet shade, thin lines and a light rim. */
  anime: {
    ...STYLISED,
    exaggeration: 0.2,
    light: "steps",
    tones: { ...TOON, shadow: "#aba6bd", half: "#ffffff", from: [0.9, 0.92], rim: 0.35 },
    outline: 0.0016,
    brush: { ...SOFT, top: [1.2, 1.12, 1.06], foot: [0.8, 0.78, 0.94], each: 0.25, steps: 0 },
    palette: { row: "drawn", keep: 0.8, soft: 0.16, floor: 0.3 },
    color: { ...REALISTIC.color },
    texture: { finish: "flat", own: 0.35, relief: 0, maxResolution: 1024, crisp: false, hand: "plain" },
  },
  /** A printed page: thick black lines, full colours, and dots that grow into the shadow. */
  comic: {
    ...STYLISED, palette: { row: "drawn", keep: 0.8, soft: 0.13 }, light: "steps", tones: { ...TOON, shadow: "#aca6b6", half: "#ffffff", from: [0.45, 1.25], ink: "dots", inkColor: "#4a3f86" },
    outline: 0.0085, few: { under: 0.02, grow: 1.4 },
    color: { ...STYLISED.color, saturation: 1.25, lightness: 1.05 }, texture: PLAIN,
  },
  /** Pencil on paper: only lines, closer where it is darker. */
  sketch: {
    ...STYLISED,
    exaggeration: 0,
    light: "steps",
    tones: { shadow: "#dcd6cc", half: "#f2eee6", from: [0.45, 1.5], rim: 0, ink: "hatch", inkColor: "#2f2b2a" },
    outline: 0.002,
    creases: "#3a3533",
    color: { saturation: 0, lightness: 1, tint: "#f4f1ea", tintAmount: 1, plain: true },
    texture: PLAIN,
  },
  blueprint: {
    ...STYLISED,
    exaggeration: 0,
    light: "none",
    creases: "#dcebff",
    color: { saturation: 0, lightness: 1, tint: "#1d4e89", tintAmount: 1, plain: true },
    texture: PLAIN,
  },

  lowpoly: LOWPOLY,
  /** Sweets: every part has its own light colour. */
  pastel: {
    ...LOWPOLY,
    detail: 0.3,
    triangles: { min: 80, max: 12_000 },
    palette: { row: "pastel", keep: 0.3, soft: 0.09 },
    brush: { ...LOWPOLY.brush!, top: [1.02, 1.01, 1], foot: [0.9, 0.88, 0.98], deep: [0.74, 0.68, 0.84] },
    color: { ...REALISTIC.color },
  },
  /** Sunset over each part: from warm light to a cool deep tone, without any drawing. */
  gradientLowpoly: {
    ...LOWPOLY,
    brush: { ...SOFT, top: [1.35, 1.15, 0.9], foot: [0.5, 0.24, 0.62], each: 0.35, edge: 0, hollow: 0.3, tones: 0.04 },
    color: { ...REALISTIC.color, saturation: 1.15 },
  },
  voxel: {
    ...LOWPOLY, detail: 0.4, asks: "voxel", few: undefined, triangles: { min: 80, max: 40_000 }, cells: { count: 30, studs: false },
    brush: { ...SOFT, each: 0, edge: 0, hollow: 0.5, tones: 0 }, texture: { ...PLAIN, maxResolution: 64, crisp: false, hand: "voxel" },
  },
  toyBricks: {
    ...LOWPOLY,
    detail: 0.4,
    asks: "voxel",
    few: undefined,
    triangles: { min: 80, max: 40_000 },
    cells: { count: 20, studs: true },
    brush: { ...SOFT, each: 0, edge: 0, hollow: 0.35, tones: 0 },
    color: { ...REALISTIC.color, saturation: 1.3, lightness: 1.05 },
    texture: { ...PLAIN, maxResolution: 64, hand: "brick" },
  },
  /** Cut and folded card: flat printed faces, white cut edges, glued tabs. */
  papercraft: {
    ...LOWPOLY,
    asks: "lowpoly",
    palette: { row: "paper", keep: 0.3, soft: 0.05 },
    sewing: { kind: "tabs", color: "#f7f1e2" },
    brush: { ...SOFT, top: [1.03, 1.02, 1], foot: [0.9, 0.88, 0.92], each: 0.3, edge: 0, reach: 0.012, hollow: 0.6, tones: 0.09, steps: 0, fold: { color: "#fffdf6", width: 0.0042 } },
    color: { ...REALISTIC.color },
    texture: { finish: "paper", own: 0, relief: 0.2, maxResolution: 1024, crisp: false, share: 0.5 },
  },

  /** The first 3D console: few colours, hard pixels, corners that jump. */
  retro32: {
    ...LOWPOLY,
    faceted: false,
    exaggeration: 0,
    shakes: 200,
    palette: undefined,
    texture: { finish: "flat", own: 1, relief: 0, maxResolution: 64, crisp: true, hand: "few" },
  },
  /** The next one: small pictures that are blurred, and light in the corners. */
  retro64: {
    ...LOWPOLY,
    palette: undefined,
    faceted: false,
    brush: { ...SOFT, top: [1.35, 1.25, 1.1], foot: [0.45, 0.45, 0.75], each: 0.2, edge: 0, hollow: 0.4 },
    color: { ...REALISTIC.color, saturation: 1.35, lightness: 1.1 },
    texture: { finish: "flat", own: 0.9, relief: 0, maxResolution: 32, crisp: false },
  },
  /** Pixel art that became solid: one size of square over everything. */
  pixel3d: {
    ...LOWPOLY,
    detail: 0.3,
    faceted: false,
    triangles: { min: 80, max: 12_000 },
    light: "steps",
    tones: { ...TOON, shadow: "#98939f", half: "#cdc8d2" },
    palette: { ...LIFTED, floor: 0.38 },
    pixels: 40,
    color: { ...REALISTIC.color, saturation: 1.3, lightness: 1.15 },
    texture: { finish: "flat", own: 1, relief: 0, maxResolution: 256, crisp: false, hand: "few" },
  },

  /** A film that was made by hand: lumps of modelling clay with the prints of the thumbs. */
  clay: {
    ...STYLISED,
    asks: "toy",
    detail: 0.55,
    form: 0.5,
    round: 0.05,
    cord: 0.04,
    few: { under: 0.035, grow: 1.7 },
    shape: { width: 1.02, height: 0.98, wobble: 0.009 },
    palette: { row: "clay", keep: 0.25, soft: 0.05 },
    brush: { ...SOFT, top: [1.05, 1.03, 1], foot: [0.8, 0.76, 0.82], edge: 0.1, hollow: 0.95, deep: [0.42, 0.33, 0.42], reach: 0.02, tones: 0.07 },
    color: { ...REALISTIC.color },
    texture: { finish: "clay", own: 0, relief: 1, maxResolution: 1024, crisp: false, share: 0.55 },
  },
  /** Sewn from thick wool felt, with a thread that one sees. */
  felt: {
    ...STYLISED,
    asks: "toy",
    detail: 0.55,
    form: 0.4,
    round: 0.055,
    cord: 0.045,
    few: { under: 0.045, grow: 1.6 },
    shape: { width: 1.03, height: 1, wobble: 0.004 },
    palette: { row: "felt", keep: 0.25, soft: 0.05 },
    sewing: { kind: "stitches", color: "#f6ecd6" },
    brush: { ...SOFT, top: [1.05, 1.04, 1.02], foot: [0.8, 0.78, 0.85], edge: 0.4, reach: 0.022, hollow: 0.9, tones: 0.07 },
    color: { ...REALISTIC.color },
    texture: { finish: "wool", own: 0, relief: 0.8, maxResolution: 512, crisp: false, hand: "fibres", share: 0.35 },
  },
  /** A painted figure for the table: thin dark wash in the hollows, bright dry brush on the edges. */
  miniature: {
    ...STYLISED,
    exaggeration: 0.3,
    brush: { ...GOUACHE, top: [1.1, 1.08, 1.02], foot: [0.72, 0.7, 0.78], each: 0.2, edge: 1, hollow: 1.1, deep: [0.16, 0.12, 0.15], reach: 0.009, strokes: 0, tones: 0.05 },
    color: { ...STYLISED.color, saturation: 1.25, lightness: 1.1 },
    texture: { finish: "flat", own: 0.75, relief: 0.4, maxResolution: 1024, crisp: false, hand: "figure" },
  },
  /** Turned wood with even paint, rubbed off at the edges by small hands. */
  woodToy: {
    ...STYLISED,
    asks: "toy",
    detail: 0.55,
    exaggeration: 0.7,
    form: 0.3,
    round: 0.03,
    cord: 0.045,
    few: { under: 0.06, grow: 1.6 },
    palette: { row: "toy", keep: 0.12, soft: 0.03 },
    brush: { ...SOFT, top: [1.04, 1.03, 1], foot: [0.88, 0.86, 0.9], each: 0.2, edge: 0, hollow: 0.7, reach: 0.009, tones: 0.04, bare: { color: "#eccb98", amount: 0.1 }, ends: "#e8c48e" },
    color: { ...REALISTIC.color },
    texture: { finish: "wood", own: 0, relief: 0.3, maxResolution: 1024, crisp: false, share: 0.5 },
  },
} satisfies Record<string, Style>;

/** Styles with a finish of their own paint one plain picture on a laid wall. */
export const showsLaid = ({ texture }: Style): boolean => texture !== null && (texture.finish === "none" || texture.finish === "soft");
/** Hair and fur are cards with a cut-out drawing only where that drawing shows and light is soft. Other styles get solid locks. */
export const showsStrands = ({ light, texture, faceted }: Style): boolean => light === "smooth" && !faceted && texture !== null && texture.own > 0 && texture.maxResolution > 256;

export type StyleName = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as StyleName[];

/** A theme combines with any style. Generators read the amounts and add matching parts. */
export interface Theme {
  /** Pipes, vents, cables, panels. */
  machinery: number;
  /** Carving, trims, rivets, decoration. */
  ornament: number;
  /** Holes, missing parts, bends, overgrowth. */
  decay: number;
  /** The kit applies these two. */
  tint: string;
  tintAmount: number;
}

export const THEMES = {
  none: { machinery: 0, ornament: 0, decay: 0, tint: "#ffffff", tintAmount: 0 },
  scifi: { machinery: 0.7, ornament: 0.1, decay: 0, tint: "#c9d6e3", tintAmount: 0.35 },
  cyberpunk: { machinery: 1, ornament: 0.3, decay: 0.4, tint: "#5a3f86", tintAmount: 0.35 },
  steampunk: { machinery: 0.9, ornament: 0.9, decay: 0.2, tint: "#a86f3c", tintAmount: 0.35 },
  medieval: { machinery: 0, ornament: 0.7, decay: 0.2, tint: "#8d7a5c", tintAmount: 0.2 },
  postApocalyptic: { machinery: 0.4, ornament: 0, decay: 1, tint: "#8a6f52", tintAmount: 0.4 },
  horror: { machinery: 0, ornament: 0.2, decay: 0.8, tint: "#3f4a42", tintAmount: 0.45 },
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof THEMES;
export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];
