import { hasPerch } from '../world/perches.ts';

/** Metres between the nose of the lion and the rump of the gazelle, at so many metres before (-) or after an obstacle. */
type Gaps = readonly (readonly [at: number, gap: number])[];

/** What happens in one round, between two obstacles. All rounds begin and end at a similar gap, so any of them can follow any other. */
export interface Hunt {
  gaps: Gaps;
  /** Metres before the obstacle at which the lion lunges. */
  lunges: readonly number[];
  /** Metres before the obstacle between which the gazelle looks back. */
  glance: { from: number; to: number };
  /** The part of the full way to the side from which the gazelle cuts in to the obstacle. */
  cuts: number;
  /** A cut before that one, to the other side: metres before the obstacle at which it begins and ends, and metres to the side. */
  feint: { from: number; to: number; wide: number } | null;
  /** The high bounds of the gazelle: how many more than two, and the metres before the obstacle at which they end. */
  bounds: { more: number; until: number };
}

/** The place of the last lunge, before the cut. */
export const LUNGE = 27;
const AFTER: Gaps = [[0, 3.6], [20, 6.4], [30, 6.2]];

/** Near, a look back, one lunge that misses, a hard cut. The lion of a rock dives in the same moment. */
const STRIKE: Hunt = { gaps: [[-60, 2.5], [-42, 1.25], [-LUNGE, 0.42], [-13, 2.2], ...AFTER], lunges: [LUNGE], glance: { from: 56, to: 40 }, cuts: 1, feint: null, bounds: { more: 1, until: 58 } };
/** The gazelle throws itself from side to side. The lion strikes twice, and is each time on the wrong side. */
const ZIGZAG: Hunt = { gaps: [[-66, 2.6], [-54, 0.85], [-41, 1.75], [-LUNGE, 0.45], [-13, 2.3], ...AFTER], lunges: [54, LUNGE], glance: { from: 76, to: 62 }, cuts: 1, feint: { from: 48, to: 28, wide: 2 }, bounds: { more: 0, until: 76 } };
/** No strike at all: a long race at one speed, the nose of the lion at the heels of the gazelle, until the obstacle parts them. */
const RACE: Hunt = { gaps: [[-60, 1.7], [-46, 0.95], [-30, 0.72], [-15, 0.95], [0, 2.7], [20, 6], [30, 6.2]], lunges: [], glance: { from: 40, to: 22 }, cuts: 0.45, feint: null, bounds: { more: 0, until: 66 } };
/** The gazelle is far ahead and shows its strength in high bounds, and the lion only keeps its pace. The land has the picture. */
const BREATH: Hunt = { gaps: [[-66, 6.5], [-44, 7.2], [-22, 7.1], [0, 6.9], [20, 6.6], [30, 6.2]], lunges: [], glance: { from: 34, to: 16 }, cuts: 0.3, feint: null, bounds: { more: 2, until: 40 } };

/** In this order on the rounds without a rock. A rock comes in every third one, so no kind comes twice in a row. */
const ORDER = [ZIGZAG, RACE, BREATH, STRIKE] as const;

/** The hunt that ends at an obstacle. */
export function huntOf(index: number): Hunt {
  if (index < 2 || hasPerch(index)) return STRIKE;
  // Two rounds of three have no rock: 2 and 3, 5 and 6, and so on.
  return ORDER[(Math.floor((index - 2) / 3) * 2 + ((index - 2) % 3)) % ORDER.length];
}

/** How the gap changes with the way where one round ends and the next begins: the lion comes nearer again. */
const CLOSING = -0.06;

const hermite = (t: number, a: number, b: number, slopeA: number, slopeB: number): number => {
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * slopeA + (3 * t2 - 2 * t3) * b + (t3 - t2) * slopeB;
};

/** The slopes at the points: 0 at a turning point, so that the curve never swings over it. */
const knotsOf = (gaps: Gaps): number[] => gaps.map(([at, gap], k) => {
  if (k === 0 || k === gaps.length - 1) return CLOSING;
  const a = (gap - gaps[k - 1][1]) / (at - gaps[k - 1][0]);
  const b = (gaps[k + 1][1] - gap) / (gaps[k + 1][0] - at);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
});
const KNOTS = new Map([STRIKE, ZIGZAG, RACE, BREATH].map((hunt) => [hunt, knotsOf(hunt.gaps)]));

function within(hunt: Hunt, at: number): number {
  const { gaps } = hunt;
  const knots = KNOTS.get(hunt)!;
  let i = 0;
  while (i < gaps.length - 2 && at > gaps[i + 1][0]) i++;
  const wide = gaps[i + 1][0] - gaps[i][0];
  return hermite((at - gaps[i][0]) / wide, gaps[i][1], gaps[i + 1][1], knots[i] * wide, knots[i + 1] * wide);
}

/** The gap at a place between two obstacles: first the end of the hunt that was, then the one that comes. */
export function gapBetween(from: { index: number; s: number }, to: { index: number; s: number }, s: number): number {
  const [was, comes] = [huntOf(from.index), huntOf(to.index)];
  const [last, first] = [was.gaps[was.gaps.length - 1], comes.gaps[0]];
  const [start, end] = [from.s + last[0], to.s + first[0]];
  if (s <= start) return within(was, s - from.s);
  if (s >= end) return within(comes, s - to.s);
  return hermite((s - start) / (end - start), last[1], first[1], CLOSING * (end - start), CLOSING * (end - start));
}
