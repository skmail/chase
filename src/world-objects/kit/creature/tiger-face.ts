/**
 * The drawing on the face of a tiger, traced from a photo exactly from the front, in the grid of big-cat.ts: white over the eyes, on the cheeks and the pads, and black strokes
 * that are thick in the middle and thin at both ends. A stroke is a line on the face laid flat, so it goes on around the cheek and over the crown.
 */
import type { CoatDrawing } from "../coat/wild.ts";
import { clamp, mix, smooth } from "../animal/numbers.ts";
import type { BigFace } from "./big-cat.ts";
import { gridOf } from "./grid.ts";
import type { HeadFrame } from "./frame.ts";

type Place = readonly [out: number, up: number];
/** Half the width in the middle, and the places it goes through. The pupils are at 16 and 6.5. */
const STROKES: readonly (readonly [wide: number, ...line: Place[]])[] = [
  [1.1, [22.6, 19], [21, 14.8], [18.4, 13.6]], [1.2, [14.2, 22.6], [12.8, 18.6]], [0.9, [9.2, 16.4], [8.4, 10.4]],
  [1.2, [18, 24.6], [12.6, 25.8], [8, 27.4]], [1.4, [11, 31], [4.6, 33.4], [-1, 32.4]], [1, [7.6, 21.6], [4, 22.6], [1.8, 21]], [0.9, [6, 27.2], [0, 28.8]],
  [1.4, [20, 30], [13, 34.6], [6, 37]], [1.5, [15, 40], [6, 42.4], [-1, 42]],
  [1.2, [29.4, 12.6], [26.6, 8]], [1.6, [35.4, 15.4], [28, 18.4]], [1.5, [31, 24], [24, 28]],
  [2.3, [38.6, 10.6], [38, 2], [40.4, -7.6], [41.4, -15]], [1.6, [28, 4.6], [26.6, -0.4], [22.6, -2.6]], [1.3, [31.6, -9.6], [27.4, -14.4]],
  [1, [24, -20], [22.6, -13.4], [17.6, -10.4]], [2.1, [49.4, 9], [51, -4.6], [47.6, -13]], [2.2, [45, -18], [36.6, -24.4], [26, -26.4]],
  [2, [54, -22], [46, -31], [35, -35]], [1.4, [29, -34.6], [21, -36]], [0.9, [13.4, -19.4], [10.8, -24], [3.4, -31.4]], [0.55, [18.6, -27.4], [8.6, -29.2]], [0.5, [18, -24.6], [11, -25.6]],
];
/** 1 in the middle of a stroke, 0 at its edge. */
function strokeAt(out: number, up: number, rough: number): number {
  let most = -1;
  for (const [wide, ...line] of STROKES) {
    for (let i = 1; i < line.length; i++) {
      const [[ax, ay], [bx, by]] = [line[i - 1]!, line[i]!];
      const [ux, uy] = [bx - ax, by - ay];
      const t = clamp(((out - ax) * ux + (up - ay) * uy) / (ux * ux + uy * uy));
      const along = (i - 1 + t) / (line.length - 1);
      const half = wide * (0.4 + 1.2 * Math.sqrt(4 * along * (1 - along))) * (1 + 0.3 * rough);
      most = Math.max(most, 1 - Math.hypot(out - ax - ux * t, up - ay - uy * t) / half);
    }
  }
  return most;
}
const oval = (a: number, b: number, wide: number, high: number) => smooth(1.2, 0.75, Math.hypot(a / wide, b / high));

/** `much` is 1 for the coat of a tiger and 0 for one without stripes across the body. */
export function tigerFace(frame: HeadFrame, { lines }: BigFace, much: number): CoatDrawing | undefined {
  if (much <= 0) return undefined;
  const { of } = gridOf(frame, lines);
  return (point) => {
    const [ahead, up, side] = of(...frame.of(point));
    const share = much * smooth(-40, -27, ahead);
    if (share === 0) return undefined;
    // The cheek and the crown laid flat. The two sides are never quite the same.
    const rough = Math.sin(up * 0.9 + side * 0.35) * 0.6 + Math.sin(side * 1.1 - up * 0.5 + 2) * 0.4;
    const own = Math.sign(side) * 0.5 * Math.sin(up * 0.31 + 1);
    const out = Math.abs(side) + 0.45 * Math.max(-4 - ahead, 0) + own;
    const high = up + 0.5 * Math.max(-10 - ahead, 0) * smooth(24, 34, up) + 0.4 * own;
    const cheek = smooth(24, 31, out + 0.25 * Math.min(-8 - high, 0) + rough) * smooth(4, -10, high);
    const white = Math.max(oval(out - 17.4, high - 16.4, 7.2, 7.4), 0.9 * oval(out - 17, high - 1.6, 8, 3.4), cheek, smooth(-22, -27, high + 0.6 * rough) * smooth(5, 9, out + smooth(-27, -31, high) * 9), 0.75 * oval(out - 32, high - 7, 5, 9));
    return { share, white: white * mix(0.86, 1, 0.5 + 0.5 * rough), mark: clamp(2.6 * strokeAt(out, high, rough), -1, 1) };
  };
}
