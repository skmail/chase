import { clamp, mix } from './noise.ts';
import { obstacleOf, OBSTACLE_STEP } from './obstacles.ts';
import { hasPerch, perchOf } from './perches.ts';
import { plainPlace, remembered, ROUND_LENGTH } from './worlds.ts';

/** The large rise and fall of the way in one round of the worlds: metres of the way, and height. The marsh and the opening lie at 0. */
const HEIGHTS: readonly (readonly [number, number])[] = [
  [0, 0], [610, 0], [790, 8], [1000, 0], [1765, 0], [1860, -4], [1960, -4], [2060, 0], [ROUND_LENGTH, 0],
];
/** Metres around an obstacle or a rock that stay level, and the part of a climb in which its slope begins and ends. */
const LEVEL = 10;
const EASE = 0.3;

function wishAt(s: number): number {
  const plain = plainPlace(s);
  const into = plain - Math.floor(plain / ROUND_LENGTH) * ROUND_LENGTH;
  let k = 1;
  while (HEIGHTS[k][0] < into) k++;
  const [[from, low], [to, high]] = [HEIGHTS[k - 1], HEIGHTS[k]];
  return mix(low, high, (into - from) / (to - from));
}

/** From 0 to 1 with an even slope in the middle and soft ends. */
function ramp(t: number): number {
  const u = clamp(t);
  const v = Math.min(u, 1 - u);
  // The integral of a slope that rises as a smooth step within EASE.
  const w = clamp(v / EASE);
  const sum = EASE * (w ** 3 - w ** 4 / 2) + Math.max(v - EASE, 0);
  const share = sum / (1 - EASE);
  return u < 0.5 ? share : 1 - share;
}

/** The part of the way after an obstacle on which nothing needs level ground: it may climb there. */
export interface Gap { from: number; to: number }
const gaps = remembered<Gap>();
export function gapAfter(index: number): Gap {
  let gap = gaps.get(index);
  if (!gap) {
    const end = hasPerch(index + 1) ? perchOf(index + 1, 1).s : obstacleOf(index + 1).s;
    gaps.set(index, gap = { from: obstacleOf(index).s + LEVEL, to: end - LEVEL });
  }
  return gap;
}

/** The middle of the free part of the way that is nearest to a place. */
export function freeNear(s: number): number {
  const near = Math.round((s - 62) / OBSTACLE_STEP);
  let best = Infinity;
  for (let index = near - 2; index <= near + 1; index++) {
    const { from, to } = gapAfter(index);
    const middle = (from + to) / 2;
    if (Math.abs(middle - s) < Math.abs(best - s)) best = middle;
  }
  return best;
}

/** Height of the ground line of the way: level at each obstacle, and it climbs or falls between two of them. */
export function climbAt(s: number): number {
  let index = Math.floor((s - 62) / OBSTACLE_STEP) + 1;
  while (gapAfter(index).from > s) index--;
  const { from, to } = gapAfter(index);
  const [low, high] = [wishAt(from - LEVEL), wishAt(obstacleOf(index + 1).s)];
  return low === high ? low : mix(low, high, ramp((s - from) / (to - from)));
}
