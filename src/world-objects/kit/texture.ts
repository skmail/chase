import * as MATHS from "../maths/index.ts";
import { HANDS, type Over } from "./brushwork.ts";
import { drawWear, FINISHES, type Finish } from "./finishes.ts";
import type { Sharpness } from "./contract.ts";
import type { Style } from "./styles.ts";
import { createRng, hash } from "./rng.ts";
import { createNoise } from "./noise.ts";
import { adjustMaps, calm, evenOut } from "./adjust.ts";
import { softenGrain } from "./grain.ts";
import type { MapName, Tuning } from "./layers.ts";
import { isDrawing } from "./drawing.ts";
import { hasCard, paintOnCard } from "./drawing/card.ts";
import type { Sheets } from "./sheets.ts";
import { UNITS, type Draw, type Pixel, type TextureVars } from "./draw.ts";

export const RESOLUTIONS = [512, 1024, 2048, 4096];

export interface TextureSpec {
  /** Side of one tile in metres. Mesh UVs are in metres too, so every object has the same scale. */
  metres: number;
  /** The material itself, point by point: grain, furrows, pores, stains. */
  pixel: Pixel;
  /** Single features drawn over it: knots, scratches, moss, bolts, lettering. */
  draw: Draw;
  /** Height drawing in greys on mid grey: white is high, black is low. It becomes the normal map. */
  relief: Draw;
  /** Height from black to white, in metres. */
  reliefDepth: number;
  vars?: TextureVars;
  /** The colour under a drawing that a style hides, when it is not the colour of the surface. See dress.ts. */
  ground?: string;
  /** The drawing stays in every style: without its pupil an eye is a marble. */
  shown?: true;
  /**
   * 0 to 1, for a surface that is much larger than one tile, such as a wall or a roof: takes away tones that are wider than
   * a brick, because the eye sees them repeat. Bricks, joints, grain and streaks stay. Not for stripes and other wide patterns.
   */
  even?: number;
  /**
   * For hair, fur and other thin things on flat cards: where the height is 0 there is a hole. The card shows only the hairs, and
   * both of its sides take the light of the normals that the generator gives it. Only with `style.strands`.
   * Fur gets thicker with distance, so it stays closed. `"leaves"`, also for needles and grass, cover the same area at each distance.
   */
  strands?: boolean | "leaves";
  /**
   * 0 to 1, usually 0.7, for enamel, glaze, new paint and clean metal, together with little wear: makes faint clouds weaker, which
   * look like cloth or paper from close by. Clear marks stay. Not for wood, stone, cloth, skin and plants.
   */
  calm?: number;
  /**
   * The picture is one piece of a larger one, so its neighbour must have the same colours at the edge that they share. The kit then does not make
   * strong grain softer, because it compares each point with the mean of the whole picture. The drawing itself must be calm.
   */
  asDrawn?: true;
  /** Maps that are left out, see `Tuning`. */
  off?: readonly MapName[];
  /** Another drawing of the same kind, see `Tuning`. */
  variation?: number;
  /** How strong each layer is, 1 without it. Clean things take less wear: `{ wear: 0.15 }`. A person can tune it further. */
  tuning?: Tuning;
}

export interface Painted {
  color: OffscreenCanvas;
  /** From 0 to 255 with fractions. In whole steps, a large texture would show them as small stairs. */
  heights: Float32Array;
}

/** The same drawing repeated around the tile: strokes that leave one side enter at the other. */
export function drawTiled(ctx: OffscreenCanvasRenderingContext2D, draw: Draw, seed: number, vars: TextureVars): void {
  const size = ctx.canvas.width;
  const scale = size / UNITS;
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, x * size, y * size);
      draw(ctx, createRng(seed), vars);
      ctx.restore();
    }
  }
}

function fade(ctx: OffscreenCanvasRenderingContext2D, color: string, amount: number): void {
  ctx.save();
  ctx.globalAlpha = amount;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

/** Puts a layer on the picture, weaker or stronger than it was made. */
export function layOver(ctx: OffscreenCanvasRenderingContext2D, amount: number, draw: (ctx: OffscreenCanvasRenderingContext2D) => void): void {
  if (amount === 1) return draw(ctx);
  const sheet = newCanvas(ctx.canvas.width);
  draw(sheet);
  ctx.save();
  for (let left = amount; left > 0; left--) {
    ctx.globalAlpha = Math.min(left, 1);
    ctx.drawImage(sheet.canvas, 0, 0);
  }
  ctx.restore();
}

/** Moves colour and height away from their middle, or nearer to it. */
function strengthen(ctx: OffscreenCanvasRenderingContext2D, heights: Float32Array, base: string, amount: number): void {
  const { width } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, width);
  const middle = rgbOf(base);
  for (let i = 0; i < image.data.length; i++) if (i % 4 < 3) image.data[i] = middle[i % 4]! + (image.data[i]! - middle[i % 4]!) * amount;
  ctx.putImageData(image, 0, 0);
  const level = heights.reduce((sum, height) => sum + height, 0) / heights.length;
  for (let i = 0; i < heights.length; i++) heights[i] = Math.min(Math.max(level + (heights[i]! - level) * amount, 0), 255);
}

export function rgbOf(color: string): [number, number, number] {
  const rgb = parseInt(new MATHS.Color(color).getHexString(), 16);
  return [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
}

/** Work that can stop between two steps, so a newer request does not wait for an old one. */
export type Steps<T> = Generator<undefined, T>;
export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
const ROWS_PER_STEP = 16;

export function newCanvas(size: number): OffscreenCanvasRenderingContext2D {
  return new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true })!;
}

/** A strip of the generator's own picture, before anything is drawn over it. */
export interface Rows {
  colors: Uint8ClampedArray<ArrayBuffer>;
  heights: Float32Array<ArrayBuffer>;
}

/** The grids of the noise are worth keeping between two strips of the same picture. */
let noiseOf = { key: "", noise: createNoise(0) };

/** A drawing reads only its arguments, so its source says which one it is. */
export const drawingKey = ({ pixel }: Pick<TextureSpec, "pixel">) => `${hash(String(pixel))}`;

/** The same for all three drawings of a texture. */
export const allKey = ({ pixel, draw, relief }: Pick<TextureSpec, "pixel" | "draw" | "relief">) => `${hash(String(pixel))} ${hash(String(draw))} ${hash(String(relief))}`;

export function paintRows(name: string, base: string, { pixel, vars = {} }: Pick<TextureSpec, "pixel" | "vars">, size: number, from: number, to: number): Rows {
  const key = `${name} ${size}`;
  if (noiseOf.key !== key) noiseOf = { key, noise: createNoise(hash(name), size) };
  const { noise } = noiseOf;
  const parts = rgbOf(base);
  const colors = new Uint8ClampedArray(size * (to - from) * 4);
  const heights = new Float32Array(size * (to - from));
  if (isDrawing(pixel)) {
    for (let y = from; y < to; y++) pixel.row({ from: (0.5 / size) * UNITS, step: UNITS / size, count: size, y: ((y + 0.5) / size) * UNITS, colors, heights, start: (y - from) * size }, noise, parts, vars);
    for (let i = 0; i < heights.length; i++) heights[i] = Math.min(Math.max(heights[i]!, 0), 1) * 255;
    return { colors, heights };
  }
  // One row at a time, because the engine makes a function fast that it calls often, and not one long loop.
  const paintRow = (y: number, start: number) => {
    for (let x = 0, i = start; x < size; x++, i++) {
      const point = pixel(((x + 0.5) / size) * UNITS, y, noise, parts, vars);
      colors[i * 4] = point[0];
      colors[i * 4 + 1] = point[1];
      colors[i * 4 + 2] = point[2];
      colors[i * 4 + 3] = 255;
      heights[i] = Math.min(Math.max(point[3], 0), 1) * 255;
    }
  };
  for (let y = from; y < to; y++) paintRow(((y + 0.5) / size) * UNITS, (y - from) * size);
  return { colors, heights };
}

/** True when the drawing can go to the graphics card, and there is one. */
export const isForCard = async ({ pixel }: Pick<TextureSpec, "pixel">): Promise<boolean> => isDrawing(pixel) && (await hasCard());
/** The same on the graphics card, when the drawing can go there and there is one. It gives the processor time for other work. */
export async function paintRowsFast(name: string, base: string, spec: Pick<TextureSpec, "pixel" | "vars">, size: number, from: number, to: number): Promise<Rows> {
  const { pixel, vars = {} } = spec;
  const done = isDrawing(pixel) ? await paintOnCard({ recipe: pixel.recipe, seed: hash(name), base: rgbOf(base), vars, size, from, to }) : null;
  return done ?? paintRows(name, base, spec, size, from, to);
}

export const keepsGrain = ({ strands, asDrawn }: TextureSpec): boolean => asDrawn === true || strands === "leaves";
/** Joins the strips, from the first row to the last. `asDrawn` leaves the grain as strong as the generator drew it: soft leaves would fill their holes. */
export function joinRows(size: number, strips: readonly Rows[], asDrawn = false): Painted {
  const ctx = newCanvas(size);
  const heights = new Float32Array(size * size);
  let row = 0;
  for (const strip of strips) {
    const image = new ImageData(strip.colors, size);
    ctx.putImageData(image, 0, row);
    heights.set(strip.heights, row * size);
    row += image.height;
  }
  if (!asDrawn) softenGrain(ctx, heights);
  return { color: ctx.canvas, heights };
}

/** The bare materials of earlier pictures. Another style or another strength with the same material starts from here. */
const KEPT_PIXELS = 24 << 20;
const kept = new Map<string, Painted>();

const bareKey = (name: string, base: string, { pixel, vars }: TextureSpec, size: number) => `${size} ${JSON.stringify([name, base, vars, String(pixel)])}`;
export const hasBare = (name: string, base: string, spec: TextureSpec, size: number) => kept.has(bareKey(name, base, spec, size));

/** Also takes a material that others painted. */
export function keepBare(name: string, base: string, spec: TextureSpec, size: number, bare: Painted): void {
  const key = bareKey(name, base, spec, size);
  kept.delete(key);
  kept.set(key, bare);
  let pixels = 0;
  for (const [old, { color }] of [...kept].toReversed()) {
    pixels += color.width ** 2;
    if (pixels > KEPT_PIXELS && old !== key) kept.delete(old);
  }
}

/** A material as plain numbers, to send it to another worker. */
export const rowsOf = ({ color, heights }: Painted): Rows => ({ colors: color.getContext("2d")!.getImageData(0, 0, color.width, color.width).data, heights: heights as Float32Array<ArrayBuffer> });
export const bareOf = (name: string, base: string, spec: TextureSpec, size: number): Rows => rowsOf(kept.get(bareKey(name, base, spec, size))!);
/** Finishes a material that came from another worker. It is not kept here, because each helper would keep many. */
export function* finishBare<T>({ name, base, spec, size }: { name: string; base: string; spec: TextureSpec; size: number }, bare: Rows | null, steps: Steps<T>): Steps<T> {
  if (!bare) return yield* steps;
  const key = bareKey(name, base, spec, size);
  kept.set(key, joinRows(size, [bare], true));
  try {
    return yield* steps;
  } finally {
    kept.delete(key);
  }
}

/** The material alone, before anything is drawn on it. Do not draw on this one, it is kept. */
export function* paintBare(name: string, base: string, spec: TextureSpec, size: number): Steps<Painted> {
  let bare = kept.get(bareKey(name, base, spec, size));
  if (!bare) {
    const strips: Rows[] = [];
    for (let from = 0; from < size; from += ROWS_PER_STEP) {
      yield;
      strips.push(paintRows(name, base, spec, size, from, Math.min(from + ROWS_PER_STEP, size)));
    }
    bare = joinRows(size, strips, keepsGrain(spec));
  }
  keepBare(name, base, spec, size, bare);
  return bare;
}

/** Everything the generator describes, before the style adds its finish. */
export function* paintOwn(name: string, base: string, spec: TextureSpec, size: number): Steps<Painted> {
  const bare = yield* paintBare(name, base, spec, size);
  const { material = 1, marks = 1, carving = 1 } = spec.tuning ?? {};
  const ctx = newCanvas(size);
  ctx.drawImage(bare.color, 0, 0);
  const heights = bare.heights.slice();
  if (material !== 1) strengthen(ctx, heights, base, material);
  const [seed, vars] = [hash(name), spec.vars ?? {}];
  layOver(ctx, marks, (over) => drawTiled(over, spec.draw, seed, vars));
  drawHeights(heights, size, (over) => drawTiled(over, spec.relief, seed, vars), carving);
  return { color: ctx.canvas, heights };
}

/** Everything that decides what the generator paints. A drawing reads only its arguments, so its source is enough. */
export function textureKey(name: string, base: string, { draw, relief, pixel, ...rest }: TextureSpec): string {
  return JSON.stringify([name, base, rest, String(draw), String(relief), String(pixel)]);
}

/** Lays a drawing in greys over the heights, `amount` times as strong. The heights keep their fractions, because only the drawing is a canvas. */
function drawHeights(heights: Float32Array, size: number, draw: (ctx: OffscreenCanvasRenderingContext2D) => void, amount = 1): void {
  // Soft drawings need more than 256 steps too. TypeScript does not know these two settings yet, and a browser without them ignores them.
  const fine = { willReadFrequently: true, colorType: "float16" } as CanvasRenderingContext2DSettings;
  const ctx = new OffscreenCanvas(size, size).getContext("2d", fine)!;
  draw(ctx);
  const { data } = ctx.getImageData(0, 0, size, size, { pixelFormat: "rgba-float16" } as ImageDataSettings);
  const most = data instanceof Uint8ClampedArray ? 255 : 1;
  for (let i = 0; i < heights.length; i++) {
    const cover = Math.min((data[i * 4 + 3]! / most) * amount, 1);
    if (cover > 0) heights[i] = heights[i]! * (1 - cover) + (data[i * 4]! / most) * 255 * cover;
  }
}

/** `reach` is how far a shadow goes. Light does not reach into gaps, and dirt collects there. This is most of what makes a surface look real. */
export function darkenGaps(color: Uint8ClampedArray, heights: Float32Array, size: number, strength: number, reach = 1): void {
  const around = [5, 18].flatMap((units) => {
    const r = Math.max(1, Math.round(((units * reach) / UNITS) * size));
    const d = Math.max(1, Math.round(r * 0.7));
    return [[r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]] as [number, number][];
  });
  // The tile repeats, so a column or row outside it is one inside it.
  const wrap = (value: number) => ((value % size) + size) % size;
  const depths = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    depths.fill(0);
    const here = y * size;
    // One neighbour for a whole row at a time, which is much faster than all neighbours for each point.
    for (let k = 0; k < around.length; k++) {
      const [dx, dy] = around[k]!;
      const row = wrap(y + dy) * size;
      // Up to the edge of the tile the column is `x + first`, and after it the row starts again.
      const first = wrap(dx);
      for (let x = 0, at = row + first; x < size - first; x++, at++) depths[x]! += Math.max(heights[at]! - heights[here + x]!, 0);
      for (let x = size - first, at = row; x < size; x++, at++) depths[x]! += Math.max(heights[at]! - heights[here + x]!, 0);
    }
    for (let x = 0, i = here * 4; x < size; x++, i += 4) {
      const depth = depths[x]!;
      if (depth === 0) continue;
      const light = 1 - Math.min((depth / 16 / 255) * 3 * strength, 0.75);
      color[i]! *= light;
      color[i + 1]! *= light;
      color[i + 2]! *= light;
    }
  }
}

export function normalsFromHeights(heights: Float32Array, size: number, depth: number, metres: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(size * size * 4);
  // Slope in metres per metre, so the relief looks the same at every resolution.
  const slope = depth / 255 / ((2 * metres) / size);
  for (let y = 0, i = 0; y < size; y++) {
    const row = y * size;
    const [above, below] = [((y + size - 1) % size) * size, ((y + 1) % size) * size];
    for (let x = 0; x < size; x++, i += 4) {
      const nx = (heights[row + (x === 0 ? size - 1 : x - 1)]! - heights[row + (x === size - 1 ? 0 : x + 1)]!) * slope;
      const ny = (heights[below + x]! - heights[above + x]!) * slope;
      const length = Math.sqrt(nx * nx + ny * ny + 1);
      out[i] = (nx / length) * 127.5 + 127.5;
      out[i + 1] = (ny / length) * 127.5 + 127.5;
      out[i + 2] = (1 / length) * 127.5 + 127.5;
      out[i + 3] = 255;
    }
  }
  return out;
}

/** The finished pictures of a surface. */
export interface Maps<Picture = OffscreenCanvas> {
  color: Picture;
  normal: Picture | null;
  /** In the place of `normal`, when somebody asks for it. */
  heights?: Heights;
  /** When the card of a game paints it: then `color` is empty. */
  sheets?: Sheets;
}
/** The relief as one number for each point, which is half of a normal map. A shader finds the slope in it. */
export interface Heights {
  /** From the top row to the bottom row. */
  values: Uint8Array<ArrayBuffer>;
  /** The slope between two neighbours, when one is 0 and the other is 255. */
  steep: number;
}
export type Look = NonNullable<Style["texture"]>;

/** A smaller texture has no room for its own small copies. */
const LEAST_SIZE = 64;
/** The edge of a hair is finer than any colour on it. */
const HAIR_DENSITY = 2;

/** The points along one side of the texture of a surface. */
export function mapsSize(look: Look, { resolution, density }: Sharpness, { metres, strands }: Pick<TextureSpec, "metres" | "strands">): number {
  const most = Math.min(resolution, look.maxResolution);
  if (density === undefined) return most;
  const wanted = metres * density * (strands ? HAIR_DENSITY : 1);
  return Math.min(Math.max(2 ** Math.ceil(Math.log2(wanted)), LEAST_SIZE), most);
}

/**
 * The alpha of a hole. It is not 0, because a canvas forgets the colour of clear pixels, and that colour comes back at the edges and
 * in the small copies of the picture.
 */
export const HOLE = 0.2;
/** From this alpha on there is hair, see `strandCover` in surface.ts and the raw WebGPU shader. */
export const CUT = 0.6;
/** The height, of 255, from which on a hair covers the hole completely. */
export const HAIR = 60;

function cutHoles(ctx: OffscreenCanvasRenderingContext2D, bare: Float32Array): void {
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.width);
  for (let i = 0; i < bare.length; i++) image.data[i * 4 + 3] = 255 * (HOLE + (1 - HOLE) * Math.min(bare[i]! / HAIR, 1));
  ctx.putImageData(image, 0, 0);
}
/** Enamel, glaze, clean metal and new paint say so with little wear. */
export const isClean = (spec: TextureSpec): boolean => (spec.tuning?.wear ?? 1) <= CLEAN;
const CLEAN = 0.3;

function lookFor({ shown }: TextureSpec, { hand, ...look }: Look): Look {
  return shown ? { ...look, own: 1, finish: "flat" } : { ...look, ...(hand && { hand }) };
}
/** What the finish knows about the thing under it, see dress.ts. */
const varsOf = ({ share }: Look, { vars = {} }: TextureSpec): TextureVars => (share ? vars : {});

/** All that is painted, before light and shadow. */
export function* paintUnlit(name: string, base: string, spec: TextureSpec, wear: number, wanted: Look, size: number): Steps<{ color: OffscreenCanvasRenderingContext2D; heights: Float32Array }> {
  const look = lookFor(spec, wanted);
  // A look that shows nothing of the generator's own drawing covers it completely, so it is not painted.
  const painted = look.own > 0 ? yield* paintOwn(name, base, spec, size) : { color: newCanvas(size).canvas, heights: new Float32Array(size * size) };
  const color = painted.color.getContext("2d")!;
  const { finish: finished = 1, wear: worn = 1 } = spec.tuning ?? {};
  fade(color, spec.ground ?? base, 1 - look.own);
  const vars = varsOf(look, spec);
  const finishing: Finish = FINISHES[look.finish];
  yield;
  if (look.hand) (HANDS[look.hand] as Over)(color, painted.heights, createRng(hash(name)));
  layOver(color, finished, (over) => drawTiled(over, finishing.draw, hash(name) + 1, vars));
  yield;
  layOver(color, worn, (over) => drawTiled(over, drawWear(wear), hash(name) + 1, {}));
  if (look.relief > 0) {
    yield;
    drawHeights(painted.heights, size, (ctx) => {
      fade(ctx, "#808080", 1 - look.own);
      layOver(ctx, finished, (over) => drawTiled(over, finishing.relief, hash(name) + 1, vars));
    });
  }
  if (spec.even) evenOut(color, spec.even);
  // The older a surface gets, the more of its uneven tone comes back.
  const calming = (spec.calm ?? 0) * Math.min(Math.max((0.6 - (spec.tuning?.wear ?? 1)) / 0.3, 0), 1);
  if (look.own > 0 && calming > 0) calm(color, calming);
  adjustMaps(color, painted.heights, spec.tuning ?? {});
  return { color, heights: painted.heights };
}

/** The finished colour, and the heights that its relief comes from. `depth` is how high they are in metres, 0 without a relief. */
function* paintLit(name: string, base: string, spec: TextureSpec, wear: number, look: Look, size: number): Steps<{ color: OffscreenCanvasRenderingContext2D; heights: Float32Array; depth: number }> {
  const { color, heights } = yield* paintUnlit(name, base, spec, wear, look, size);
  const isOff = (map: MapName) => spec.off?.includes(map) ?? false;
  if (isOff("colour")) fade(color, base, 1);
  // From the drawing itself, because finish and wear fill the holes. It is ready, so this costs nothing.
  const holes = spec.strands ? (yield* paintBare(name, base, spec, size)).heights : null;
  const { gaps = 1, relief = 1, reach = 1 } = spec.tuning ?? {};
  if (look.relief > 0) {
    yield;
    const image = color.getImageData(0, 0, size, size);
    if (!isOff("shadow") && !isOff("height")) darkenGaps(image.data, heights, size, look.relief * gaps, reach);
    color.putImageData(image, 0, 0);
  }
  if (holes) cutHoles(color, holes);
  yield;
  return { color, heights, depth: isOff("normal") || isOff("height") ? 0 : spec.reliefDepth * look.relief * relief };
}

export function* paintMaps(name: string, base: string, spec: TextureSpec, wear: number, look: Look, size: number): Steps<Maps> {
  const { color, heights, depth } = yield* paintLit(name, base, spec, wear, look, size);
  if (look.relief === 0) return { color: color.canvas, normal: null };
  const normals = normalsFromHeights(heights, size, depth, spec.metres);
  const normalCtx = newCanvas(size);
  normalCtx.putImageData(new ImageData(normals, size, size), 0, 0);
  return { color: color.canvas, normal: normalCtx.canvas };
}

/** The same with heights in the place of normals. */
export function* paintHeights(name: string, base: string, spec: TextureSpec, wear: number, look: Look, size: number): Steps<Maps> {
  const { color, heights, depth } = yield* paintLit(name, base, spec, wear, look, size);
  return { color: color.canvas, normal: null, heights: { values: Uint8Array.from(heights, Math.round), steep: (depth * size) / (2 * spec.metres) } };
}
