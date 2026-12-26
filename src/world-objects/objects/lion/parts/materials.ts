/** The surfaces of a lion. */
import type * as MATHS from "../../../maths/index.ts";
import { FUR_TILE, furPixel, leatherPixel, nothing } from "../../../kit/animal.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import { irisPixel, LIGHT, nosePixel } from "../../../kit/creature.ts";
import { lionPixel } from "../textures/coat.ts";

const LEATHER = "#7a5438";
/** Whether the theme puts things of leather on it. */
export const hasThings = ({ decay, machinery, ornament }: BuildContext["theme"]): boolean => decay + machinery + ornament > 0;

/** `metres` is the width of an eye, and `tile` the size of the drawing of the longest lock. */
export function materialsOf(surface: BuildContext["surface"], { eye, metres, tile, strands }: { eye: string; metres: number; tile: number; strands: boolean }) {
  const plain = { draw: nothing, relief: nothing };
  const smoothSkin = (name: string, reliefDepth: number) => surface({ name, color: LIGHT, texture: { pixel: nosePixel, metres: 0.05, reliefDepth, ...plain, tuning: { wear: 0 } } });
  return {
    coat: surface({ name: "coat", color: LIGHT, furred: true, texture: { pixel: lionPixel, metres: 0.3, reliefDepth: 0.0005, ...plain, tuning: { wear: 0.12, gaps: 0.18 } } }),
    hair: surface({ name: "fur", color: LIGHT, layered: true, texture: { pixel: furPixel, metres: FUR_TILE * tile, reliefDepth: 0.0004, ...(strands && { strands: true }), ...plain, tuning: { wear: 0.1, gaps: 0.2 } } }),
    eye: surface({ name: "eye", color: eye, texture: { pixel: irisPixel, metres, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
    whisker: surface({ name: "whiskers", color: LIGHT, layered: true, texture: { pixel: nosePixel, metres: 0.05, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
    mouth: smoothSkin("mouth", 0.0002),
    teeth: smoothSkin("teeth", 0.0001),
    leather: surface({ name: "leather", color: LEATHER, texture: { pixel: leatherPixel, metres: 0.3, reliefDepth: 0.0004, ...plain, tuning: { wear: 0.3 } } }),
  } satisfies Record<string, MATHS.Material>;
}
