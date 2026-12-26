/** What animals are covered with: short hair, long hair, horn, eyes and the leather on them. All are drawings of the library, see drawing.ts. */
import type { Draw } from "../draw.ts";
import { drawing, noise, num, type Num, table, topmost, when } from "../drawing.ts";
import { chance } from "../known.ts";

const UNITS = 1024;
/** Tufts across and along the tile, one line for each layer. The layers lie over each other like the hair of a real coat. */
const TUFTS = [[190, 26], [236, 31], [290, 37]] as const;
const [MOST, LONG] = [290, 37];

/**
 * Short hair as bodies, not as lines: each tuft is round, comes out from under the one before it, and ends in a point that
 * stands off a little. The light does the rest. `own` is a number for the tuft that lies on top.
 */
function tuftAt(x: Num, y: Num, lie: Num): { high: Num; own: Num } {
  const sizes = table(TUFTS.length, 1, 2, (layer) => TUFTS[layer]!);
  const shifts = table(MOST, TUFTS.length, 1, (column, layer) => [chance(column, layer, 1) * TUFTS[layer]![1]]);
  const owns = table(MOST * LONG, TUFTS.length, 1, (at, layer) => [chance(at % MOST, Math.floor(at / MOST), layer + 5)]);
  return topmost(TUFTS.length, { own: 0.5 }, (layer) => {
    const [across, along] = [sizes(layer, 0, 0), sizes(layer, 0, 1)];
    const gx = x.plus(lie.times(layer.times(0.3).plus(0.75))).over(UNITS).times(across);
    const column = gx.floor().wrap(across);
    // The points lie towards the tail, and that is where a tile begins.
    const gy = y.over(-UNITS).times(along).plus(shifts(column, layer));
    const own = owns(gy.floor().wrap(along).times(MOST).plus(column), layer);
    const t = gy.fract();
    const side = gx.fract().minus(0.5).plus(own.minus(0.5).times(0.25).times(t)).over(num(1).minus(t.pow(2.5).times(0.85)).times(0.5));
    return { high: num(1).minus(side.times(side)).max(0).sqrt().times(t.times(0.55).plus(0.3).plus(own.times(0.15))), own: { own } };
  });
}

/** Short hair that lies along the body. Its form is in the height, its colour is nearly even, with dapples or spots when `mode` asks for them. */
export const coatPixel = drawing(({ x, y, base: [r, g, b], setting }) => {
  const [mode, amount] = [setting("mode"), setting("amount")];
  const lie = noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }).times(26);
  const tone = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const swirl = noise.fbm(x, y, { across: 14, up: 9, octaves: 2 });
  const { high, own } = tuftAt(x, y, lie.times(1.6).plus(swirl.times(7)));
  const hair = own.minus(0.5);
  const light = tone.times(0.06).plus(0.98).plus(swirl.times(0.03)).plus(hair.times(0.05));
  const bend = noise.fbm(x, y, { across: 9, up: 9, octaves: 3 });
  const strand = hair.times(0.12).plus(swirl.times(0.03));
  // Dapples are pale rounds in a darker net.
  const net = noise.cells(x.plus(bend.times(30)), y.plus(bend.times(22)), 14, 14);
  const dapple = num(0.5).minus(net.edge).plus(strand.times(2)).plus(tone.times(0.25)).times(1.05).times(amount);
  const spots = noise.cells(x.plus(bend.times(26)), y.plus(bend.times(30)), 12, 12);
  const small = spots.id.times(7.3).fract().times(0.26).plus(0.44);
  const spot = when(spots.id.below(amount.times(0.8).plus(0.15)), spots.edge.minus(small).plus(strand).plus(bend.times(0.1)).times(9), 0);
  const isSpotted = mode.above(1.5);
  const part = when(mode.below(0.5), 0, when(isSpotted, spot, dapple)).clamp(0, 1);
  const of = (value: Num, dark: number, name: string) => value.mix(when(isSpotted, setting(name), value.times(dark)), part).times(light);
  return [of(r, 0.66, "r"), of(g, 0.67, "g"), of(b, 0.69, "b"), high.times(0.72).plus(0.12).plus(tone.times(0.05))];
});

/** The long hair of mane and tail. */
export const hairPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const lie = noise.fbm(x, y, { across: 3, up: 2, octaves: 2 }).times(34);
  const lock = noise.fbm(x.plus(lie), y, { across: 14, up: 2, octaves: 2 });
  const strand = noise.fbm(x.plus(lie), y, { across: 64, up: 3, octaves: 3 });
  const tone = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 });
  const light = lock.times(0.2).plus(0.98).plus(strand.times(0.34)).plus(tone.times(0.12));
  const of = (value: Num, sheen: number) => value.times(light).plus(strand.times(sheen));
  return [of(r, 7), of(g, 6), of(b, 5), lock.times(0.25).plus(0.5).plus(strand.times(0.45))];
});

export const nothing: Draw = () => {};

/** Hoof horn: fine tubes from the coronet down, and rings of growth across them. */
export const hornPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const wave = noise.fbm(x, y, { across: 4, up: 4, octaves: 2 });
  const ring = noise.fbm(x, y.plus(wave.times(18)), { across: 2, up: 22, octaves: 2 });
  const tubes = noise.fbm(x.plus(wave.times(10)), y, { across: 90, up: 14, octaves: 3 });
  const light = wave.times(0.16).plus(1).plus(ring.times(0.08)).plus(tubes.times(0.3));
  return [r.times(light), g.times(light), b.times(light).times(0.98), ring.times(0.18).plus(0.5).plus(tubes.times(0.28)).plus(wave.times(0.1))];
});

/** A dark eye: brown towards the edge, with very fine fibres. */
export const eyePixel = drawing(({ x, y, base: [r, g, b] }) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 70, up: 60, octaves: 3 });
  const of = (value: Num, soft: number, sharp: number) => value.plus(cloud.times(soft)).plus(fine.times(sharp));
  return [of(r, 9, 7), of(g, 6, 5), of(b, 4, 4), cloud.times(0.1).plus(0.5).plus(fine.times(0.1))];
});

/** Saddle leather: small uneven pores, creases, and darker where it is handled. */
export const leatherPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const crease = noise.ridged(x, y, { across: 9, up: 7, octaves: 3 });
  const worn = noise.fbm(x, y, { across: 14, up: 12, octaves: 3 });
  const { edge, id } = noise.cells(x.plus(tone.times(12)), y, 90, 90);
  const fine = noise.fbm(x, y, { across: 60, up: 60, octaves: 3 });
  const pore = edge.times(2.4).min(1);
  const deep = crease.times(crease);
  const light = tone.times(0.22).plus(0.93).plus(worn.times(0.26)).plus(fine.times(0.16)).plus(id.minus(0.5).times(0.06)).plus(pore.times(0.08)).minus(deep.times(0.08));
  return [r.times(light), g.times(light), b.times(light), pore.times(0.25).plus(0.35).plus(fine.times(0.12)).plus(tone.times(0.12)).minus(deep.times(0.1))];
});
