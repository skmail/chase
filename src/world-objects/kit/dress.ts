/** What a thing is made of in a style such as clay or felt: one material for everything, in the colours of the style, and drawn as large as the object asks. */
import type { SurfaceSpec } from "./describe.ts";
import type { Draw } from "./draw.ts";
import { apart, recolorOf } from "./palette.ts";
import type { Style } from "./styles.ts";
import { paintRows, textureKey } from "./texture.ts";
import { drawing, num, type Num } from "./drawing.ts";

const LINED = /wood|timber|plank|oak|board|bark|thatch|straw|shaft|log|stave|pole|beam|fur|hair|coat|feather/i;
const linear = (hex: string) => [1, 3, 5].map((at) => { const x = parseInt(hex.slice(at, at + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
const toHex = (color: readonly number[]) => `#${color.map((x) => Math.round(255 * Math.min(Math.max(x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055, 0), 1)).toString(16).padStart(2, "0")).join("")}`;

const plain = drawing(({ base }) => ([...base, num(0.5)] as [Num, Num, Num, Num]));
const nothing: Draw = () => {};
/** The drawings of a surface that a style covers completely. */
export const PLAIN = { pixel: plain, draw: nothing, relief: nothing };
/** An eye keeps its own drawing and colours in every style with paints, or it would be a marble. */
export const isEye = ({ name }: Pick<SurfaceSpec, "name">): boolean => /^(eye|eyes|eyeball|iris)$/i.test(name);

/** Glass, water and flames are what they are. */
export const isDressed = ({ burns, flows, clear }: SurfaceSpec): boolean => !burns && !flows && !clear;

const grounds = new Map<string, string>();
const SAMPLE = 32;
const OTHER = 0.2;
/** The colour that one sees: a red apple is a yellow one with a red drawing. For styles that show little or nothing of the drawing. */
export function groundOf({ name, color, texture }: SurfaceSpec): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const key = textureKey(name, color, texture);
  let ground = grounds.get(key);
  if (!ground) {
    const { colors } = paintRows(name, color, texture, SAMPLE, 0, SAMPLE);
    const step = colors.length / SAMPLE ** 2;
    // The one in the middle, so that dark joints and a few spots do not count.
    const middle = [0, 1, 2].map((k) => Array.from({ length: SAMPLE ** 2 }, (_, i) => colors[i * step + k]!).toSorted((x, y) => x - y)[SAMPLE ** 2 / 2]!);
    ground = `#${middle.map((x) => Math.round(Math.min(Math.max(x, 0), 255)).toString(16).padStart(2, "0")).join("")}`;
    // Shade and dirt are no other colour.
    if (apart(linear(ground), linear(color)) < OTHER) ground = color;
    if (grounds.size > 2000) grounds.clear();
    grounds.set(key, ground);
  }
  return ground;
}
/** Does this style cover the drawing of the generator, all of it or a part? */
export const hidesDrawing = (spec: SurfaceSpec, { texture, palette }: Style): boolean => isDressed(spec) && !(isEye(spec) && palette === undefined) && ((texture !== null && texture.own < 1) || palette !== undefined);

const dressed = new Map<string, SurfaceSpec>();
/** `size` is the longest side of the object. */
export function dress(spec: SurfaceSpec, style: Style, size: number): SurfaceSpec {
  if (!hidesDrawing(spec, style)) return spec;
  if (isEye(spec)) return { ...spec, texture: { ...spec.texture, shown: true } };
  const { palette, texture } = style;
  const painted = (hex: string): string => {
    if (!palette || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const out = [0, 0, 0];
    recolorOf(palette)(linear(hex), out);
    return toHex(out);
  };
  const ground = painted(groundOf(spec));
  if (!texture?.share) return { ...spec, color: texture?.own === 0 ? ground : painted(spec.color), texture: { ...spec.texture, ground } };
  // Steps of two, so that objects of about one size share their pictures.
  const metres = 2 ** Math.round(Math.log2(size * texture.share));
  const lines = LINED.test(spec.name) ? 1 : 0;
  const key = `${lines} ${ground} ${metres} ${spec.doubleSided} ${spec.name}`;
  const known = dressed.get(key);
  if (known) return known;
  const made: SurfaceSpec = { ...spec, laid: undefined, color: ground, texture: { metres, reliefDepth: metres * 0.035, ...PLAIN, vars: { lines }, tuning: { gaps: 0.25 } } };
  dressed.set(key, made);
  return made;
}

/** Stitches and glue tabs. The finish of the style draws them like everything else. */
export const trimOf = (color: string): SurfaceSpec => ({ name: "trim", color, doubleSided: true, texture: { metres: 1, reliefDepth: 0, ...PLAIN } });
