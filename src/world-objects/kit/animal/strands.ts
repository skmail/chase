/** Long fur on cards, as a drawing of the library, see drawing.ts. */
import { drawing, noise, num, type Num, table, topmost, when } from "../drawing.ts";
import { chance } from "../known.ts";

const UNITS = 1024;
/**
 * Where the bundles of hair are on a tile of fur, in parts of it: three long ones, and beside them two columns of short ones. All hairs
 * have the same width there, so short fur does not need thinner ones.
 */
export const BUNDLES = { long: 3, width: 0.25, short: 0.125 } as const;
/** Hairs lie in layers. The upper ones are lighter, and have fewer and looser wisps. */
const WISPS = [6, 6, 5, 5, 4, 4, 3] as const;
const HAIRS = 11;
const MOST = WISPS.reduce((sum, count) => sum + count, 0);
/** The number of a bundle comes from its column, up to the last short one, and its row. */
const [ROWS, COLUMNS] = [11, 8];

/** One wisp. The place of a hair in it, the number of each of its hairs, and where its longest one ends. */
function wispOf(bundle: number, item: number): number[] {
  const isLong = bundle / ROWS < BUNDLES.long;
  let [layer, k] = [0, item];
  const countOf = (at: number) => (isLong ? WISPS[at]! : Math.ceil(WISPS[at]! * 0.6));
  while (layer < WISPS.length && k >= countOf(layer)) k -= countOf(layer++);
  if (layer === WISPS.length) return Array.from({ length: 7 }, () => 0);
  const count = countOf(layer);
  const [a, c, d] = [chance(bundle, layer, k), chance(k, bundle, layer + 9), chance(layer, k, bundle + 21)];
  const start = ((k + 0.5) / count - 0.5) * 0.8 + (a - 0.5) * 0.09;
  // The outer wisps are shorter, so the sides of a card never show as straight lines.
  const reach = (isLong ? 0.42 + 0.58 * c ** 0.8 : 0.32 + 0.68 * c) * (1 - 0.9 * start * start);
  return [layer, count, start, reach, a, c, d, ...Array.from({ length: HAIRS + 2 }, (_, hair) => chance(hair - 1 + k * 17, layer + 3, bundle + 5))];
}

/**
 * Bundles of single hairs, with holes between them. Wisps of hairs start side by side, swing on their way, and draw together towards
 * their ends. Every hair ends at another length, so the end of the card is thin and ragged. The lowest layer closes the upper half.
 */
export const furPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const { long, width, short } = BUNDLES;
  const wisps = table(MOST, ROWS * COLUMNS, 7 + HAIRS + 2, (item, bundle) => wispOf(bundle, item));
  const place = x.over(UNITS);
  const isLong = place.below(long * width).steady();
  const [wide, tall] = [when(isLong, width, short), when(isLong, 1, short)];
  const column = place.over(wide).floor().steady();
  const rows = y.over(UNITS).over(tall);
  const bundle = column.times(ROWS).plus(rows.floor());
  const across = place.over(wide).minus(column).minus(0.5);
  const t = rows.fract();
  // A short bundle is half as wide, so it has half as many hairs.
  const hairs = when(isLong, HAIRS, HAIRS - 2);
  const { high, own, wisp } = topmost(MOST, { own: 0.5, wisp: 0.5 }, (item) => {
    const [layer, count, start, reach, a, c, d] = [0, 1, 2, 3, 4, 5, 6].map((field) => wisps(item, bundle, field)) as [Num, Num, Num, Num, Num, Num, Num];
    const half = num(0.72).over(count.max(1)).times(num(1).minus(t.over(reach.max(0.001)).min(1).pow(1.4).times(0.72))).times(d.times(0.4).plus(0.8));
    const bend = t.times(t).times(0.3);
    const swing = t.times(a.times(5).plus(4)).plus(d.times(6.3)).sin().times(0.055).times(t.times(2).min(1));
    const middle = start.times(num(1).minus(bend)).plus(a.minus(0.5).times(bend)).plus(swing).max(half.minus(0.485)).min(num(0.485).minus(half));
    const inside = across.minus(middle).over(half);
    // Hairs of a wisp cross each other, and each layer in another way.
    const turn = inside.plus(1).times(0.5).times(hairs).plus(t.times(d.times(4).plus(4)).plus(a.times(9)).plus(inside.times(3.2)).sin().times(0.9));
    const hair = turn.floor();
    const id = wisps(item, bundle, hair.plus(1 + 7).clamp(7, 7 + HAIRS + 1));
    const end = reach.times(id.times(0.45).plus(0.55).minus(inside.abs().times(0.12)));
    const thin = end.minus(t).over(reach.times(0.5)).min(1).pow(0.75);
    const thick = when(layer.below(0.5), 0.56, 0.47).times(thin).times(when(t.below(0.4), 1, num(1).minus(t.minus(0.4).times(0.35))));
    const off = turn.minus(hair).minus(0.5).over(thick);
    const here = layer.times(0.065).plus(0.34).plus(num(1).minus(off.times(off)).max(0).sqrt().times(0.22).times(num(1).minus(inside.times(inside)).max(0).sqrt().times(0.25).plus(0.75)));
    return { tests: [t.below(reach), inside.abs().below(1), t.below(end), off.abs().below(1)], high: here.times(num(1).minus(off.abs()).times(2.4).min(1)), own: { own: id, wisp: c } };
  });
  const tone = noise.fbm(x, y, { across: 4, up: 3, octaves: 3 });
  const rising = t.over(0.75).min(1);
  const light = rising.times(num(2).minus(rising)).times(0.24).plus(0.82).times(high.times(0.2).plus(0.86)).times(own.minus(0.5).times(0.3).plus(1).plus(wisp.minus(0.5).times(0.14)).plus(tone.times(0.08)));
  // The ends are bleached by the sun: lighter, and a little more yellow.
  const pale = t.minus(0.35).max(0).times(own.times(own).times(0.9).plus(0.3));
  return [r.times(light).plus(pale.times(26)), g.times(light).plus(pale.times(22)), b.times(light).plus(pale.times(13)), high];
});
