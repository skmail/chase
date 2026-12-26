/** Short dense hair where every hair has bands: dark at its root, a pale ring, and a darker tip. From far away they mix to one living colour. */
import { chance } from "../known.ts";
import { type Drawing, drawing, noise, num, type Num, table, topmost, when } from "../drawing.ts";

const UNITS = 1024;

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

/** The hair of this look, see drawing.ts. */
export const bandedHair = ({ layers, kinds, bands, flecks, patches, grey: least }: BandLook): Drawing => drawing(({ x, y, base: [r, g, b] }) => {
  const most = Math.max(...layers.map(([across]) => across));
  const long = Math.max(...layers.map(([, along]) => along));
  const sizes = table(layers.length, 1, 2, (layer) => [...layers[layer]!]);
  const shifts = table(most, layers.length, 1, (column, layer) => [chance(column, layer, 1) * layers[layer]![1]]);
  const ids = table(most * long, layers.length, 1, (at, layer) => [chance(at % most, Math.floor(at / most), layer + 5)]);
  const lie = noise.fbm(x, y, { across: 5, up: 4, octaves: 2 }).times(34).plus(noise.fbm(x, y, { across: 16, up: 10, octaves: 2 }).times(11));
  const { high, own, way } = topmost(layers.length, { own: 0.5, way: 0.5 }, (layer) => {
    const [across, along] = [sizes(layer, 0, 0), sizes(layer, 0, 1)];
    const gx = x.plus(lie.times(layer.times(0.25).plus(0.8))).over(UNITS).times(across);
    const column = gx.floor().wrap(across);
    const gy = y.over(-UNITS).times(along).plus(shifts(column, layer));
    const id = ids(gy.floor().wrap(along).times(most).plus(column), layer);
    const t = gy.fract();
    const side = gx.fract().minus(0.5).plus(id.minus(0.5).times(0.3).times(t)).over(num(1).minus(t.pow(2.2).times(0.9)).times(0.5));
    return { high: num(1).minus(side.times(side)).max(0).sqrt().times(t.times(0.5).plus(0.32).plus(id.times(0.18))), own: { own: id, way: t } };
  });
  // Some hairs are nearly black and some nearly white. The others have a ring.
  const kind = own.times(7.31).fract();
  const ring = way.soft(0.35, 0.6).times(num(1).minus(way.soft(0.72, 0.92)));
  const hair = when(kind.below(kinds[0]), -0.3, when(kind.above(kinds[1]), 0.34, ring.times(0.3).minus(0.1).minus(way.soft(0.8, 1).times(0.2))));
  // Tufts lie together, so the mix shows as flecks and soft waves.
  const fleck = noise.fbm(x.plus(lie), y, { across: 46, up: 13, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 7, up: 5, octaves: 3 });
  const light = hair.times(bands).plus(0.98).plus(fleck.times(flecks)).plus(patch.times(patches));
  const grey = least > 0 ? hair.times(0.5).plus(least).plus(patch.times(0.5)).clamp(0, 0.6) : 0;
  const mean = r.plus(g).plus(b).over(3);
  const of = (value: Num, cool: number) => value.mix(mean.times(cool), grey).times(light);
  return [of(r, 1.05), of(g, 1), of(b, 0.96), high.times(0.66).plus(0.14).plus(fleck.times(0.14))];
});
