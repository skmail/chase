/** Short dense hair where every hair has bands: dark at its root, a pale ring, and a darker tip. From far away they mix to one living colour. */
import { chance, Known } from "../known.ts";
import type { Noise } from "../noise.ts";

const UNITS = 1024;
const wrap = (value: number, period: number) => ((value % period) + period) % period;
const soft = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export interface BandLook {
  /** Hairs across and along the tile, one line for each layer. */
  layers: readonly (readonly [across: number, along: number])[];
  /** The part of hairs that are nearly black, and from where on they are nearly white. */
  kinds: readonly [dark: number, white: number];
  /** How much the bands, the flecks of tufts and the wide patches show in the light. */
  bands: number;
  flecks: number;
  patches: number;
  /** How far the colour goes to grey. */
  grey: number;
}

interface Hairs {
  across: number;
  along: number;
  shifts: Known;
  ids: Known;
}
/** The hairs of each look. There are as many looks as animals. */
const hairsOf = new Map<BandLook["layers"], Hairs[]>();
function hairs(layers: BandLook["layers"]): Hairs[] {
  let known = hairsOf.get(layers);
  if (!known) {
    known = layers.map(([across, along], layer) => ({
      across, along,
      shifts: new Known(across, 1, 1, (column) => [chance(column, layer, 1) * along]),
      ids: new Known(across, along, 1, (column, row) => [chance(column, row, layer + 5)]),
    }));
    hairsOf.set(layers, known);
  }
  return known;
}

export function bandedHair(x: number, y: number, noise: Noise, [r, g, b]: readonly [number, number, number], { layers, kinds, bands, flecks, patches, grey: least }: BandLook): [number, number, number, number] {
  const lie = noise.fbm(x, y, { across: 5, up: 4, octaves: 2 }) * 34 + noise.fbm(x, y, { across: 16, up: 10, octaves: 2 }) * 11;
  let [height, own, way] = [0, 0.5, 0.5];
  const all = hairs(layers);
  for (let layer = 0; layer < all.length; layer++) {
    const { across, along, shifts, ids } = all[layer]!;
    const gx = ((x + lie * (0.8 + layer * 0.25)) / UNITS) * across;
    const column = wrap(Math.floor(gx), across);
    const gy = (-y / UNITS) * along + shifts.values[shifts.at(column, 0)]!;
    const id = ids.values[ids.at(column, wrap(Math.floor(gy), along))]!;
    const t = gy - Math.floor(gy);
    const side = (gx - Math.floor(gx) - 0.5 + (id - 0.5) * 0.3 * t) / (0.5 * (1 - 0.9 * t ** 2.2));
    const here = Math.sqrt(Math.max(1 - side * side, 0)) * (0.32 + 0.5 * t + id * 0.18);
    if (here > height) [height, own, way] = [here, id, t];
  }
  // Some hairs are nearly black and some nearly white. The others have a ring.
  const kind = (own * 7.31) % 1;
  const ring = soft(0.35, 0.6, way) * (1 - soft(0.72, 0.92, way));
  const hair = kind < kinds[0] ? -0.3 : kind > kinds[1] ? 0.34 : -0.1 + ring * 0.3 - soft(0.8, 1, way) * 0.2;
  // Tufts lie together, so the mix shows as flecks and soft waves.
  const fleck = noise.fbm(x + lie, y, { across: 46, up: 13, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 7, up: 5, octaves: 3 });
  const light = 0.98 + hair * bands + fleck * flecks + patch * patches;
  const grey = least > 0 ? Math.min(Math.max(least + hair * 0.5 + patch * 0.5, 0), 0.6) : 0;
  const mean = (r + g + b) / 3;
  const of = (value: number, cool: number) => (value + (mean * cool - value) * grey) * light;
  return [of(r, 1.05), of(g, 1), of(b, 0.96), 0.14 + height * 0.66 + fleck * 0.14];
}
