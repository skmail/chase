/**
 * Materials that show how they grew or how they were made, for every object: rings and knots, crystals on zinc, sand of a mould, boards on
 * concrete, plates of leather, threads. Each one has its real size, whatever the tile is.
 */
import type { Pixel, TextureVars } from "./draw.ts";
import type { TextureSpec } from "./texture.ts";

export { castConcrete, fineMould, leather, mouldedPlastic, wovenCloth } from "./material/made.ts";
export { brushedMetal, castIron, groundSteel, hammeredSteel, paintedMetal, zincMetal } from "./material/metal.ts";
export { sawnWood } from "./material/wood.ts";

const nothing = () => undefined;
/** The whole `texture` of a surface: `madeOf(zincMetal, 0.5, 0.001, { rust: 0.2 })`. `metres` is one tile, `depth` the height from its lowest to its highest place. */
export function madeOf(pixel: Pixel, metres: number, depth: number, vars: TextureVars = {}): TextureSpec {
  return { metres, pixel, draw: nothing, relief: nothing, reliefDepth: depth, vars: { ...vars, metres } };
}
