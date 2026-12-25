/** The face of a fox in centimetres of its head, as on the photos: white from the lips over the cheeks to the throat, with a sharp upper border, and a dark line from the inner corner of the eye to the snout. */
import { clamp, curve, mix, smooth } from "../../../kit/animal.ts";
import { bump } from "../../../kit/creature.ts";
import { PAD } from "./head.ts";

/** The upper border of the white from the nose to behind the ear: x and y. */
const BORDER = [[-12, -3.1], [-8.5, -3.2], [-6, -3], [-4, -2.7], [-2.2, -2.2], [-0.8, -1.65], [0.4, -1.7], [1.6, -2.7], [2.8, -3.25], [4.2, -3.05], [5.4, -2.75], [7, -2.6]] as const;
/** From the inner corner of the eye down to the whiskers: x, y. */
const TEAR = [[0.75, -0.5], [1.5, -1.25], [2.3, -2.3], [3, -3.3]] as const;

function borderAt(x: number): number {
  const i = clamp(BORDER.findIndex(([at]) => at > x) - 1, 0, BORDER.length - 2);
  const of = (n: number) => BORDER[clamp(n, 0, BORDER.length - 1)]!;
  return curve(of(i - 1)[1], of(i)[1], of(i + 1)[1], of(i + 2)[1], clamp((x - of(i)[0]) / (of(i + 1)[0] - of(i)[0])));
}
function tearAt(x: number, y: number): number {
  let least = 9;
  for (let i = 0; i + 1 < TEAR.length; i++) {
    const [[ax, ay], [bx, by]] = [TEAR[i]!, TEAR[i + 1]!];
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    least = Math.min(least, Math.hypot(x - mix(ax, bx, t), y - mix(ay, by, t)) + 0.12 * (i + t));
  }
  return least;
}

/** `x` is without the length of the snout. */
export function foxMask(x: number, y: number, z: number, uneven: number): { white: number; tear: number; warm: number } {
  const wide = Math.abs(z);
  const soft = mix(0.16, 0.5, smooth(-2, -7, x));
  // The colour of the bridge runs down to the nose between the white lips.
  const bridge = smooth(1.05, 0.75, wide + 0.25 * smooth(-2.9, -3.4, y)) * smooth(-3.5, -3.1, y) * smooth(3, 4.2, x);
  const white = smooth(soft, -soft, y - borderAt(x) + uneven) * (1 - bridge);
  const tear = smooth(0.85, 0.3, tearAt(x, y)) * smooth(0.7, 1.05, wide);
  // The hair over the eyes and beside them is a little redder than the crown.
  const warm = bump(Math.hypot((x + 1.2) / 1.6, (y - 0.9) / 1.2), 1) * smooth(0.8, 1.6, wide);
  return { white, tear, warm };
}

/** The bare nose, a rounded triangle with its point down, and the two nostrils, both 0 to 1. `x` is without the length of the snout. */
export function foxNose(x: number, y: number, z: number, snout: number): { pad: number; hole: number } {
  const [ahead, up, wide] = [(x - PAD.x) * snout, y - PAD.y, Math.abs(z)];
  if (ahead < -0.7 || Math.abs(up) > 1.1) return { pad: 0, hole: 0 };
  // Broad at the wings, and round above them.
  const half = up > 0.1 ? 0.8 * Math.sqrt(Math.max(1 - ((up - 0.1) / 0.72) ** 2, 0)) : mix(0.8, 0.22, clamp((0.1 - up) / 0.85) ** 1.3);
  const inside = Math.min(half - wide, ahead + 0.42 - 0.12 * smooth(0.3, 0.8, wide) + 0.15 * smooth(-0.2, -0.7, up));
  const far = Math.hypot((wide - 0.4) / 1.6, up - 0.03 + 0.12 * wide);
  return { pad: smooth(-0.05, 0.13, inside), hole: smooth(0.15, 0.07, far) * smooth(0.1, 0.3, ahead) };
}
