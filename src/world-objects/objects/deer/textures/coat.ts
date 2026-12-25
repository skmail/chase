/** The coat of a deer: short dense hair, each one grey at its root, with a pale ring under a dark tip. From far away that mixes to grey brown. */
import { type BandLook, bandedHair } from "../../../kit/animal.ts";
import type { Pixel } from "../../../kit/draw.ts";

const DEER: BandLook = { layers: [[230, 24], [282, 29], [334, 35]], kinds: [0.16, 0.86], bands: 0.78, flecks: 0.3, patches: 0.1, grey: 0.16 };

export const deerPixel: Pixel = (x, y, noise, base) => bandedHair(x, y, noise, base, DEER);
