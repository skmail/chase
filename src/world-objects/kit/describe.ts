/** What a surface is, in plain data. The worker needs no materials, so nothing here draws. */
import type { Sharpness } from "./contract.ts";
import type { Flow } from "./flow.ts";
import type { Laid } from "./laid/spec.ts";
import { showsLaid, showsStrands, type Style } from "./styles.ts";
import { mapsSize, textureKey, type TextureSpec } from "./texture.ts";

export interface SurfaceSpec {
  name: string;
  color: string;
  /** Every surface has one. Styles without textures show the plain colour. */
  texture: TextureSpec;
  /** For sheets with no thickness, such as leaves. */
  doubleSided?: boolean;
  /** Skin under fur. The shadow of the hairs right over it does not fall on it, or it would show as dark spots between them. */
  furred?: boolean;
  /** Many pieces of one colour that lie over each other and touch, like feathers. */
  layered?: boolean;
  /** Lies a millimetre over or under another surface, like the light on a lampshade. Made simpler, one would come through the other, so it stays as it is built. */
  exact?: boolean;
  /** Paint, letters or a sticker on another surface. The kit holds it half a millimetre further off, or the two would flicker from a few metres. */
  print?: boolean;
  /** For glass: how much you see through it from straight ahead, 0 to 1. Where the drawing is lighter than `color` there is dust, and you see less. */
  clear?: number;
  /**
   * For flames: they shine by themselves, and are clear at their edges and where the tint has little green, so make the tips red.
   * Styles without soft light show them solid. `"evenly"` is for glass and paper with a lamp inside, which shine to their edges.
   */
  burns?: boolean | "evenly";
  /** Water, see `Flow`. It is `clear` too, so everything draws it after the solid things. */
  flows?: Flow;
  /** Walls and roofs of laid pieces, which never repeat, see `laidSurface` in laid.ts. Styles with a finish of their own paint `texture`. */
  laid?: Laid;
}

/** What a material needs to know about a surface. It has no functions, so it can go from one thread to another. */
export interface SurfaceInfo {
  name: string;
  color: string;
  doubleSided: boolean;
  print: boolean;
  clear: number;
  burns: boolean | "evenly";
  /** `leaves` keep the area that they cover at each distance, fur grows thicker. */
  strands: boolean | "leaves";
  furred: boolean;
  metres: number;
  /** The size, a space, and a number for everything else that decides the pictures. A theme only tints, so it is not in it. null: no texture. */
  mapsKey: string | null;
  flows: Flow | null;
  /** Laid on the graphics card instead of painted. */
  laid: Laid | null;
  /** The same drawing in the same style, with any settings. Such a picture stands in until the right one is painted. */
  kind: string;
  /** The picture with the pattern of its mesh, see `wearPatches`. */
  patches?: string;
  /** The side of one square of colour in metres, for styles with `pixels`. */
  pixel?: number;
}

/** A short name for a long text. 64 bits, so two texts never meet. */
function digest(text: string): string {
  let [a, b] = [2166136261, 0x9e3779b9];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 16777619);
    b = Math.imul(b ^ code, 0x5bd1e995) ^ (b >>> 15);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

export function describeSurface(spec: SurfaceSpec, style: Style, sharpness: Sharpness): SurfaceInfo {
  const { name, color, texture, doubleSided = false, clear = 0, burns = false, furred = false } = spec;
  const look = JSON.stringify([style.wear, style.texture]);
  const isLaid = spec.laid !== undefined && showsLaid(style);
  const mapsKey = !isLaid && style.texture && `${mapsSize(style.texture, sharpness, texture)} ${digest(textureKey(name, color, texture) + look)}`;
  const kind = digest([name, texture.pixel, texture.draw, texture.relief, look].join(" "));
  return { name, color, doubleSided, print: Boolean(spec.print), clear, flows: spec.flows ?? null, burns: style.light === "smooth" && burns, strands: showsStrands(style) && (texture.strands ?? false), furred: furred && showsStrands(style), metres: texture.metres, mapsKey: mapsKey || null, laid: isLaid ? spec.laid! : null, kind };
}
