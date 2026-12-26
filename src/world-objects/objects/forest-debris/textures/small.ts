/** Scales of cones and cups, the smooth skin of nuts and fungi, and moss. */
import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const none = () => {};

/** Woody scales: short fibres, resin spots and fine warts. */
const conePixel: Pixel = (x, y, noise, [r, g, b]) => {
  const wide = noise.fbm(x, y, { across: 9, up: 9, octaves: 4 });
  const fibre = noise.fbm(x, y, { across: 70, up: 22, octaves: 3 });
  const wart = noise.cells(x, y, 64, 64).edge;
  const fine = noise.fbm(x + 9, y, { across: 140, up: 120, octaves: 2 });
  const light = 1 + wide * 0.13 + fibre * 0.08 + (wart - 0.3) * 0.08 + fine * 0.03;
  return [r * light, g * light * (1 - wide * 0.02), b * light * (1 - wide * 0.05), 0.55 + fibre * 0.2 + (wart - 0.3) * 0.18 + wide * 0.08 + fine * 0.05];
};
/** With `isLoose` a light mesh keeps fewer and larger scales and twigs, as it does with leaves, and a cone stays a cone. */
export const coneTexture = (size: number, isLoose: boolean): TextureSpec => ({ ...(isLoose && { strands: "leaves" }), metres: 0.07 * size, reliefDepth: 0.0009 * size, pixel: conePixel, draw: none, relief: none, tuning: { wear: 0.4 } });

/** The shell of a nut: thin stripes from the foot to the tip, and a soft bloom. */
const nutPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const wide = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const stripe = noise.fbm(x, y, { across: 46, up: 4, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 120, up: 60, octaves: 2 });
  const light = 1 + wide * 0.09 + stripe * 0.1 + fine * 0.02;
  return [r * light, g * light * (1 + stripe * 0.02), b * light, 0.55 + stripe * 0.12 + wide * 0.08 + fine * 0.05];
};
export const nutTexture = (size: number): TextureSpec => ({ metres: 0.06 * size, reliefDepth: 0.0003 * size, calm: 0.4, pixel: nutPixel, draw: none, relief: none, tuning: { wear: 0.25 } });

/** Moss from above: thousands of small shoots that stand close, light at their tips, older and browner in the hollows. */
const mossPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const wide = noise.fbm(x, y, { across: 5, up: 5, octaves: 4 });
  const tuft = noise.fbm(x + 60, y + 20, { across: 16, up: 16, octaves: 3 });
  const [dx, dy] = [noise.fbm(x, y, { across: 58, up: 58, octaves: 1 }) * 9, noise.fbm(x + 300, y, { across: 58, up: 58, octaves: 1 }) * 9];
  const frond = noise.ridged(x + dx, y + dy, { across: 66, up: 66, octaves: 2 });
  const leaf = noise.ridged(x + dy, y - dx, { across: 118, up: 118, octaves: 2 });
  const fine = noise.fbm(x, y, { across: 190, up: 190, octaves: 1 });
  const high = frond * 0.45 + leaf * 0.4 + tuft * 0.32;
  const light = 0.68 + high * 0.62 + wide * 0.08 + fine * 0.05;
  const old = Math.max(-tuft, 0) * 0.3;
  return [r * light * (1 + old * 0.5), g * light * (1 - old * 0.1), b * light * (1 - old * 0.2), 0.24 + high * 0.56 + fine * 0.05];
};
export const mossTexture = (size: number): TextureSpec => ({ metres: 0.13 * size, reliefDepth: 0.0052 * size, pixel: mossPixel, draw: none, relief: none, tuning: { wear: 0.2 } });
