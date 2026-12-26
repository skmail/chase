import { lookAside } from '../chase/chase-car.ts';
import { SPEED } from '../chase/story.ts';
import { sharesAt } from './worlds.ts';

/** The middle of the way. */
export const wayX = (s: number): number => 24 * Math.sin(s / 83) + 9 * Math.sin(s / 41 + 1.3) + 2.5 * Math.sin(s / 17.7 + 4);
/** Metres to the side for each metre forward. */
export const waySlope = (s: number): number => (24 / 83) * Math.cos(s / 83) + (9 / 41) * Math.cos(s / 41 + 1.3) + (2.5 / 17.7) * Math.cos(s / 17.7 + 4);

/** The side on which something beside the way comes nearer to the middle of the picture, by the bends of the way and by the place of the camera. `u`: metres beside the way. */
export function openSide(s: number, u: number): 1 | -1 {
  const turn = (side: number) => {
    let sum = 0;
    for (let back = 35; back <= 95; back += 10) {
      const from = s - back;
      const seen = (wayX(from + 12) - wayX(from)) / 12 + lookAside(from / SPEED, sharesAt(from)[1]);
      sum += Math.abs((wayX(s) + side * u - wayX(from)) / back - seen);
    }
    return sum;
  };
  return turn(1) <= turn(-1) ? 1 : -1;
}
