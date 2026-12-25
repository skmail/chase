/**
 * A texture is painted in layers, one over the other. A person can make each one stronger or weaker, or take it away,
 * and look at each one alone.
 */
import { FINISHES, drawWear } from "./finishes.ts";
import type { TextureVars } from "./draw.ts";
import { setVars, type Knobs } from "./knobs.ts";
import { hash } from "./rng.ts";
import type { SurfaceSpec } from "./describe.ts";
import { darkenGaps, drawTiled, finish, newCanvas, normalsFromHeights, paintBare, paintUnlit, type Look } from "./texture.ts";

/** From the first to the last that is painted. */
export const LAYERS = {
  material: "Material",
  marks: "Marks",
  carving: "Carving",
  finish: "Finish",
  wear: "Wear",
  gaps: "Shadows",
  relief: "Relief",
} as const;
export type LayerName = keyof typeof LAYERS;

/** The pictures that a material takes, and the heights from which two of them come. */
export const MAPS = { colour: "Colour", height: "Height", normal: "Normal", shadow: "Shadow" } as const;
export type MapName = keyof typeof MAPS;

/** What a person can set on each map. 1 is as it was painted. The height is first, because normal and shadow come from it. */
export const MAP_DIALS = {
  colour: { contrast: { label: "Contrast", min: 0, max: 2 }, light: { label: "Brightness", min: 0.4, max: 1.6 } },
  height: { depth: { label: "Depth", min: 0, max: 3 }, detail: { label: "Fine detail", min: 0, max: 3 } },
  normal: { relief: { label: "Normal strength", min: 0, max: 3 } },
  shadow: { gaps: { label: "Shadow strength", min: 0, max: 3 }, reach: { label: "Shadow width", min: 0.25, max: 3 } },
} as const satisfies Record<MapName, Record<string, { label: string; min: number; max: number }>>;
export type MapDial = "contrast" | "light" | "depth" | "detail" | "relief" | "gaps" | "reach";

export interface Tuning extends Partial<Record<LayerName | MapDial | "scale", number>> {
  /** Another colour of the material. */
  color?: string;
  /** Another drawing of the same kind: other stones, other grain. 1 is as it was made. */
  variation?: number;
  /** Values of the drawing itself, see `knobsOf`. */
  vars?: TextureVars;
  /** Maps that the material does without, to see what each one does. */
  off?: readonly MapName[];
}
/** By the name of the surface: `{ brick: { gaps: 0.5 } }`. What stands under `EVERY` is for all of them. */
export type Tunings = Record<string, Tuning>;
export const EVERY = "*";

export function tuningOf(tunings: Tunings, surface: string): Tuning | undefined {
  const [all, own] = [tunings[EVERY], tunings[surface]];
  if (!all) return own;
  const off = [...new Set([...(all.off ?? []), ...(own?.off ?? [])])];
  return { ...all, ...own, off };
}

export function tuned(spec: SurfaceSpec, tuning: Tuning | undefined): SurfaceSpec {
  if (!tuning) return spec;
  const { scale = 1, color = spec.color, variation = 1, vars = {}, off = [], ...strengths } = tuning;
  const { texture } = spec;
  // An object can have strengths of its own, and "1 is as it was made" means those.
  for (const [name, own] of Object.entries(texture.tuning ?? {}) as [LayerName | MapDial, number][]) strengths[name] = own * (strengths[name] ?? 1);
  // A larger pattern is deeper too, so its slopes stay the same.
  return { ...spec, color, texture: { ...texture, metres: texture.metres * scale, reliefDepth: texture.reliefDepth * scale, vars: setVars(spec, vars), tuning: strengths, ...(variation !== 1 && { variation }), ...(off.length > 0 && { off }) } };
}

/** The word that decides every random thing in a drawing. */
export const seedOf = ({ name, texture: { variation } }: SurfaceSpec) => (variation === undefined ? name : `${name} ${variation}`);

/** Everything there is to see and to set in one texture. */
export interface Inside {
  layers: LayerPicture[];
  maps: Record<MapName, ImageBitmap>;
  knobs: Knobs;
  /** The colour as the object made it. */
  color: string;
  /** Strengths that the object chose itself, where they are not 1. */
  own: Tuning;
}

export interface LayerPicture {
  name: LayerName | "result";
  picture: ImageBitmap;
}

const isEmpty = (ctx: OffscreenCanvasRenderingContext2D) => !ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data.some((value, i) => i % 4 === 3 && value > 0);

/** Light from the upper left on the relief, 1 on flat ground. */
function lightOn(normals: Uint8ClampedArray, i: number): number {
  const part = (k: number) => normals[i * 4 + k]! / 127.5 - 1;
  return Math.max(part(0) * -0.87 + part(1) * 0.87 + part(2), 0);
}

/** Each layer alone at its full strength, the finished texture in the light, and its maps. Layers that hold nothing are left out. */
export function paintLayers(surface: SurfaceSpec, wear: number, look: Look, size: number): Pick<Inside, "layers" | "maps"> {
  const { color: base, texture: spec } = surface;
  const name = seedOf(surface);
  const pictures: LayerPicture[] = [];
  const add = (layer: LayerPicture["name"], ctx: OffscreenCanvasRenderingContext2D) => {
    if (!isEmpty(ctx)) pictures.push({ name: layer, picture: ctx.canvas.transferToImageBitmap() });
  };
  const sheet = (draw: (ctx: OffscreenCanvasRenderingContext2D) => void) => {
    const ctx = newCanvas(size);
    draw(ctx);
    return ctx;
  };
  const [seed, vars] = [hash(name), spec.vars ?? {}];
  if (look.own > 0) {
    add("material", sheet((ctx) => ctx.drawImage(finish(paintBare(name, base, spec, size)).color, 0, 0)));
    add("marks", sheet((ctx) => drawTiled(ctx, spec.draw, seed, vars)));
    add("carving", sheet((ctx) => drawTiled(ctx, spec.relief, seed, vars)));
  }
  add("finish", sheet((ctx) => drawTiled(ctx, FINISHES[look.finish].draw, seed + 1, {})));
  add("wear", sheet((ctx) => drawTiled(ctx, drawWear(wear), seed + 1, {})));

  const { color, heights } = finish(paintUnlit(name, base, spec, wear, look, size));
  const [colors, shadows, light, high, slopes] = [color.getImageData(0, 0, size, size), ...Array.from({ length: 4 }, () => new ImageData(size, size))] as [ImageData, ImageData, ImageData, ImageData, ImageData];
  const { gaps = 1, relief = 1, reach = 1 } = spec.tuning ?? {};
  const white = new Uint8ClampedArray(size * size * 4).fill(255);
  darkenGaps(white, heights, size, look.relief, reach);
  const plain = new Uint8ClampedArray(size * size * 4).fill(255);
  darkenGaps(plain, heights, size, look.relief * gaps, reach);
  darkenGaps(colors.data, heights, size, look.relief * gaps, reach);
  slopes.data.set(normalsFromHeights(heights, size, spec.reliefDepth * look.relief * relief, spec.metres));
  const own = normalsFromHeights(heights, size, spec.reliefDepth * look.relief, spec.metres);
  for (let i = 0; i < size * size; i++) {
    shadows.data[i * 4 + 3] = 255 - white[i * 4]!;
    light.data.fill(lightOn(own, i) * 150, i * 4, i * 4 + 3);
    high.data.fill(heights[i]!, i * 4, i * 4 + 3);
    light.data[i * 4 + 3] = high.data[i * 4 + 3] = 255;
  }
  const put = (data: ImageData) => sheet((ctx) => ctx.putImageData(data, 0, 0));
  const maps = { colour: put(colors), height: put(high), normal: put(slopes), shadow: put(new ImageData(plain, size, size)) };
  const bitmaps = Object.fromEntries(Object.entries(maps).map(([key, ctx]) => [key, ctx.canvas.transferToImageBitmap()])) as Record<MapName, ImageBitmap>;
  if (look.relief > 0) {
    for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) colors.data[i * 4 + k]! *= lightOn(slopes.data, i);
    add("gaps", put(shadows));
    add("relief", put(light));
  }
  add("result", put(colors));
  return { layers: pictures, maps: bitmaps };
}
