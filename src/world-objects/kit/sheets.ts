/**
 * A texture for a card that somebody else has, such as the one of a game: the drawing as a shader with its numbers, and the strokes as clear sheets that
 * only lie over it. The rest of the work is in webgpu/paint/. A worker cannot reach the card of the page, so this is all that it can do.
 */
import { drawWear, FINISHES } from "./finishes.ts";
import { hash } from "./rng.ts";
import { isDrawing } from "./drawing.ts";
import { numbersOf } from "./drawing/card.ts";
import { drawTiled, type Heights, keepsGrain, layOver, type Look, type Maps, newCanvas, rgbOf, type TextureSpec } from "./texture.ts";

export interface Sheets {
  /** Two drawings with the same mark have the same shader. */
  mark: string;
  code: string;
  numbers: Float32Array<ArrayBuffer>;
  seed: number;
  size: number;
  /** The strokes on a clear ground, four bytes for each point. As a picture each strip on its way to the card would take all of it along. */
  strokes: Uint8ClampedArray<ArrayBuffer>;
  /** Two numbers of 16 bits for each point: the height, and how much of it covers what is under it. */
  relief: Uint32Array<ArrayBuffer>;
  softens: boolean;
  /** How dark the gaps are, how far their shadows go, and how steep the relief is, see `Heights`. */
  gaps: number;
  reach: number;
  steep: Heights["steep"];
  /** A message to it brings the same texture from the processor. */
  plain: MessagePort;
}

const same = (value: number | undefined) => value === undefined || value === 1;
/** The rare ways to change a whole picture stay on the processor. */
export function canStay({ pixel, strands, even, off, calm = 0, tuning = {} }: TextureSpec, look: Look): boolean {
  const { material, marks, carving, contrast, light, depth, detail, wear = 1 } = tuning;
  const isPlain = [material, marks, carving, contrast, light, depth, detail].every(same) && !even && !off?.length && (calm === 0 || wear >= 0.6);
  return isDrawing(pixel) && !strands && isPlain && look.own === 1 && !look.hand && look.relief > 0;
}

/** Notes when a stroke wants to know what is under it, because a clear sheet cannot say it. */
function watched(ctx: OffscreenCanvasRenderingContext2D): () => boolean {
  let isClean = true;
  Object.defineProperty(ctx, "globalCompositeOperation", { get: () => "source-over", set: (way: string) => { isClean &&= way === "source-over"; } });
  return () => isClean;
}

function reliefOf(size: number, draw: (ctx: OffscreenCanvasRenderingContext2D) => void): Uint32Array<ArrayBuffer> {
  // The types do not know these settings yet, see `drawHeights` in texture.ts.
  const fine = { willReadFrequently: true, colorType: "float16" } as CanvasRenderingContext2DSettings;
  const ctx = new OffscreenCanvas(size, size).getContext("2d", fine)!;
  draw(ctx);
  const { data } = ctx.getImageData(0, 0, size, size, { pixelFormat: "rgba-float16" } as ImageDataSettings);
  const by = 65535 / (data instanceof Uint8ClampedArray ? 255 : 1);
  const out = new Uint32Array(size * size);
  for (let i = 0; i < out.length; i++) {
    const cover = data[i * 4 + 3]!;
    if (cover > 0) out[i] = ((Math.min(cover * by, 65535) + 0.5) << 16) | (Math.min(Math.max(data[i * 4]! * by, 0), 65535) + 0.5);
  }
  return out;
}

/** Null when a stroke needs what is under it. The colour is one empty point, because the card makes it. */
export function sheetsOf(name: string, base: string, spec: TextureSpec, look: Look & { wear: number }, size: number): Omit<Maps<ImageBitmap>, "sheets"> & { sheets: Omit<Sheets, "plain"> } | null {
  const { pixel, vars = {}, tuning = {}, metres, reliefDepth } = spec;
  if (!isDrawing(pixel)) return null;
  const { finish = 1, wear = 1, gaps = 1, reach = 1, relief = 1 } = tuning;
  const { recipe } = pixel;
  const [seed, finishing, known] = [hash(name), FINISHES[look.finish], look.share ? vars : {}];
  const over = newCanvas(size);
  const isClean = watched(over);
  drawTiled(over, spec.draw, seed, vars);
  layOver(over, finish, (ctx) => drawTiled(ctx, finishing.draw, seed + 1, known));
  layOver(over, wear, (ctx) => drawTiled(ctx, drawWear(look.wear), seed + 1, {}));
  if (!isClean()) return null;
  const drawn = reliefOf(size, (ctx) => {
    drawTiled(ctx, spec.relief, seed, vars);
    layOver(ctx, finish, (one) => drawTiled(one, finishing.relief, seed + 1, known));
  });
  const steep = (reliefDepth * look.relief * relief * size) / (2 * metres);
  const sheets = { mark: recipe.mark, code: recipe.card, numbers: numbersOf({ recipe, base: rgbOf(base), vars }), seed, size, strokes: over.getImageData(0, 0, size, size).data, relief: drawn, softens: !keepsGrain(spec), gaps: look.relief * gaps, reach, steep };
  return { color: newCanvas(1).canvas.transferToImageBitmap(), normal: null, sheets };
}
