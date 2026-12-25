/** The coat of a rabbit: short dense hair, each one with a pale ring under a darker tip. */
import { type BandLook, bandedHair } from "../../../kit/animal.ts";
import type { Pixel } from "../../../kit/draw.ts";

const RABBIT: BandLook = { layers: [[190, 17], [236, 21], [284, 26]], kinds: [0.07, 0.95], bands: 0.5, flecks: 0.2, patches: 0.05, grey: 0 };

export const rabbitPixel: Pixel = (x, y, noise, base) => bandedHair(x, y, noise, base, RABBIT);
