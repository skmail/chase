import type { ObjectId } from '../objects/catalogue.ts';
import { Dice, noise, smooth } from './noise.ts';
import { plainPlace, realPlace, ROUND, ROUND_LENGTH, WORLD_LENGTH } from './worlds.ts';

const SEED = 71;
/** Metres that each of the two walls rises, and how much larger than its form a piece of a wall is. */
const RISE = 17.4;
const SIZE = 1.35;
/** Metres from the foot of the first wall to the foot of the second one. Between them lies a terrace. */
const SECOND = 13;
/** Metres of the way for each piece. A piece is 24 m long, so each one hides the cut ends of its neighbours. */
const STEP = 11;
/** Metres from the front of a piece to its middle. The land goes up inside the piece, between INNER and OUTER. */
const MIDDLE = 3.2;
const INNER = 3.6;
const OUTER = 7;

export interface WallPiece { id: ObjectId; s: number; d: number; size: number; turn: number; sink: number }
export const WALL_KINDS: readonly ObjectId[] = ['red-wall', 'red-wall-wild', 'red-bridge', 'moss-wall', 'gold-wall'];

/** Metres from the middle of the way to the foot of the wall. `side` is -1 or 1. The line is calm, so that the pieces can follow it. */
const footAt = (s: number, side: number): number => 15.5 + noise(s / 43, side, SEED + 1) * 4;

/** Two walls with a terrace between them, and rolling land on top. */
export function canyonHeight(s: number, d: number): number {
  const side = d < 0 ? -1 : 1;
  const far = Math.abs(d) - footAt(s, side);
  const wall = (from: number) => Math.min(Math.max((far - from - INNER) / (OUTER - INNER), 0), 1) * RISE;
  const terrace = smooth(OUTER, OUTER + 2, far) * noise(s / 9, d / 9, SEED + 2) * 0.35;
  return wall(0) + wall(SECOND) + terrace + smooth(24, 60, far) * (noise(s / 60, d / 60, SEED + 3) + 0.6) * 9;
}

/** True where the rock of a wall is: nothing grows there. */
export function isInWall(s: number, d: number): boolean {
  const far = Math.abs(d) - footAt(s, d < 0 ? -1 : 1);
  return (far > -1.2 && far < OUTER + 0.6) || (far > SECOND - 1.2 && far < SECOND + OUTER + 0.6);
}

/** The rock of all walls between two places of the way. `share` is that of the canyon: where it begins, the walls come up out of the earth. */
export function wallsBetween(from: number, to: number, share: (s: number) => number, slope: (s: number) => number): WallPiece[] {
  const pieces: WallPiece[] = [];
  for (let i = Math.ceil(from / STEP); i * STEP < to; i++) {
    const s = i * STEP;
    const here = share(s);
    if (here < 0.08) continue;
    for (const side of [-1, 1]) {
      const bend = (footAt(s + 4, side) - footAt(s - 4, side)) / 8;
      for (const from2 of [0, SECOND]) {
        const dice = new Dice(i * 4 + side + (from2 ? 2 : 0), 977);
        const size = SIZE * dice.between(1, 1.06);
        pieces.push({
          id: dice.next() < 0.5 ? 'red-wall' : 'red-wall-wild', s, size, d: side * (footAt(s, side) + from2 + MIDDLE + dice.between(-0.4, 0.4)),
          turn: (-side * Math.PI) / 2 - Math.atan(slope(s) + side * bend), sink: 0.8 + (1 - here) * RISE,
        });
      }
    }
  }
  // One bridge of rock crosses the way in the middle of each canyon.
  const middle = (ROUND.indexOf('canyon') + 0.5) * WORLD_LENGTH;
  const bridge = realPlace(middle + Math.ceil((plainPlace(from) - middle) / ROUND_LENGTH) * ROUND_LENGTH);
  if (bridge >= from && bridge < to) pieces.push({ id: 'red-bridge', s: bridge, d: 0, size: 1.75, turn: -Math.atan(slope(bridge)), sink: 0.8 });
  return pieces;
}
