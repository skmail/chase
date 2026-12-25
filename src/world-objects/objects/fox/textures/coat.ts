/** The coat of a fox: fine hairs that lie close, with a pale ring and hardly any flecks. */
import { type BandLook, bandedHair } from "../../../kit/animal.ts";
import type { Pixel } from "../../../kit/draw.ts";

const FOX: BandLook = { layers: [[130, 12], [180, 16], [235, 22]], kinds: [0.05, 0.9], bands: 0.32, flecks: 0.13, patches: 0.06, grey: 0.2 };

export const foxPixel: Pixel = (x, y, noise, base) => bandedHair(x, y, noise, base, FOX);
