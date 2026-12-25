/** The short coat of a lion: close hairs of one tawny colour, with a few dark and pale ones between them. */
import { type BandLook, bandedHair } from "../../../kit/animal.ts";
import type { Pixel } from "../../../kit/draw.ts";

const LION: BandLook = { layers: [[150, 16], [200, 22], [240, 28]], kinds: [0.02, 0.96], bands: 0.24, flecks: 0.12, patches: 0.08, grey: 0.06 };

export const lionPixel: Pixel = (x, y, noise, base) => bandedHair(x, y, noise, base, LION);
