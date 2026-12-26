/** Scales of cones and cups, the smooth skin of nuts and fungi, and moss. */
import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

const none = () => {};

/** Woody scales: short fibres, resin spots and fine warts. */
const conePixel = drawing(({ x, y, base: [r, g, b] }) => {
  const wide = noise.fbm(x, y, { across: 9, up: 9, octaves: 4 });
  const fibre = noise.fbm(x, y, { across: 70, up: 22, octaves: 3 });
  const wart = noise.cells(x, y, 64, 64).edge;
  const fine = noise.fbm(x.plus(9), y, { across: 140, up: 120, octaves: 2 });
  const light = wide.times(0.13).plus(1).plus(fibre.times(0.08)).plus(wart.minus(0.3).times(0.08)).plus(fine.times(0.03));
  return [r.times(light), g.times(light).times(num(1).minus(wide.times(0.02))), b.times(light).times(num(1).minus(wide.times(0.05))), fibre.times(0.2).plus(0.55).plus(wart.minus(0.3).times(0.18)).plus(wide.times(0.08)).plus(fine.times(0.05))];
});
/** With `isLoose` a light mesh keeps fewer and larger scales and twigs, as it does with leaves, and a cone stays a cone. */
export const coneTexture = (size: number, isLoose: boolean): TextureSpec => ({ ...(isLoose && { strands: "leaves" }), metres: 0.07 * size, reliefDepth: 0.0009 * size, pixel: conePixel, draw: none, relief: none, tuning: { wear: 0.4 } });

/** The shell of a nut: thin stripes from the foot to the tip, and a soft bloom. */
const nutPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const wide = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const stripe = noise.fbm(x, y, { across: 46, up: 4, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 120, up: 60, octaves: 2 });
  const light = wide.times(0.09).plus(1).plus(stripe.times(0.1)).plus(fine.times(0.02));
  return [r.times(light), g.times(light).times(stripe.times(0.02).plus(1)), b.times(light), stripe.times(0.12).plus(0.55).plus(wide.times(0.08)).plus(fine.times(0.05))];
});
export const nutTexture = (size: number): TextureSpec => ({ metres: 0.06 * size, reliefDepth: 0.0003 * size, calm: 0.4, pixel: nutPixel, draw: none, relief: none, tuning: { wear: 0.25 } });

/** Moss from above: thousands of small shoots that stand close, light at their tips, older and browner in the hollows. */
const mossPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const wide = noise.fbm(x, y, { across: 5, up: 5, octaves: 4 });
  const tuft = noise.fbm(x.plus(60), y.plus(20), { across: 16, up: 16, octaves: 3 });
  const [dx, dy] = [noise.fbm(x, y, { across: 58, up: 58, octaves: 1 }).times(9), noise.fbm(x.plus(300), y, { across: 58, up: 58, octaves: 1 }).times(9)];
  const frond = noise.ridged(x.plus(dx), y.plus(dy), { across: 66, up: 66, octaves: 2 });
  const leaf = noise.ridged(x.plus(dy), y.minus(dx), { across: 118, up: 118, octaves: 2 });
  const fine = noise.fbm(x, y, { across: 190, up: 190, octaves: 1 });
  const high = frond.times(0.45).plus(leaf.times(0.4)).plus(tuft.times(0.32));
  const light = high.times(0.62).plus(0.68).plus(wide.times(0.08)).plus(fine.times(0.05));
  const old = tuft.times(-1).max(0).times(0.3);
  return [r.times(light).times(old.times(0.5).plus(1)), g.times(light).times(num(1).minus(old.times(0.1))), b.times(light).times(num(1).minus(old.times(0.2))), high.times(0.56).plus(0.24).plus(fine.times(0.05))];
});
export const mossTexture = (size: number): TextureSpec => ({ metres: 0.13 * size, reliefDepth: 0.0052 * size, pixel: mossPixel, draw: none, relief: none, tuning: { wear: 0.2 } });
