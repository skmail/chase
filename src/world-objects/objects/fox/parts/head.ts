/**
 * The head of a fox in clay, in real centimetres: x ahead from the front of the eyes, y up, z to the side. Traced on one photo exactly from the side and one exactly
 * from the front. A flat skull, a straight line down to a thin pointed snout, and eyes that stand slanting under a low brow.
 */
import { mix, type V3 } from "../../../kit/animal.ts";
import type { Clay, Slice } from "../../../kit/clay.ts";
import { addCanineNose, addGroove, addLids, type Eye, eyePair, type HeadFrame } from "../../../kit/creature.ts";

export interface FoxHead {
  /** 1 is the red fox of the photos. */
  width: number;
  snout: number;
  jaw: number;
  eyes: number;
  open: number;
}
/** The middle of the bare nose, and its size against that of a wolf. */
export const PAD = { x: 6.55, y: -3.55, size: 0.47 } as const;

export function foxEyes(frame: HeadFrame, { width, eyes, open }: FoxHead): readonly [Eye, Eye] {
  return eyePair(frame, { apart: 2.25 * mix(1, width, 0.8), ball: 1.24 * eyes, ahead: 0.1, aside: 0.5, lift: 0.04, half: 0.98 * eyes, over: 0.55 * eyes, under: 0.47 * eyes, open, slant: 0.2 });
}

/** Places on the snout move with its length, the ones at the eyes do not. */
const ahead = (x: number, snout: number) => (x > 0 ? x * snout : x);

/** The line between the lips, on the skin: from the nose down, and back to both corners. */
export function foxLips(clay: Clay, frame: HeadFrame, { snout, jaw }: FoxHead): { middle: V3[]; sides: readonly [V3[], V3[]] } {
  const deep = (y: number) => -3.4 + (y + 3.4) * jaw;
  const from = (x: number, y: number, z: number, way: V3) => clay.hit(frame.at(ahead(x, snout), deep(y), z).addScaledVector(way, -5 * frame.cm), way, 8 * frame.cm);
  const middle = [-4.15, -4.35, -4.55, -4.75].map((y) => from(5.2, y, 0, frame.way(-1, 0)));
  const side = (left: number) => ([[5.65, -4.82, 0.25, 0.25], [5.3, -4.92, 0.55, 0.6], [4.7, -5.02, 0.8, 1.1], [3.7, -5.08, 0, 1.4], [2.6, -5, 0, 1.5], [1.5, -4.82, 0, 1.52], [0.6, -4.6, 0, 1.55], [-0.2, -4.35, 0, 1.57]] as const)
    .map(([x, y, z, turn]) => from(x, y, left * z, frame.way(-Math.cos(turn), 0, -left * Math.sin(turn))));
  return { middle, sides: [side(1), side(-1)] };
}

export function addFoxHead(clay: Clay, frame: HeadFrame, shape: FoxHead, eyes: readonly Eye[], hasLids: boolean): void {
  const { cm } = frame;
  const { width: wide, jaw, snout } = shape;
  const axes = [frame.ahead, frame.over, frame.side] as const;
  const ball = (x: number, y: number, z: number, half: readonly [number, number, number], melt: number) =>
    clay.ball(frame.at(ahead(x, snout), y, z), [half[0] * cm, half[1] * cm, half[2] * cm], { axes, melt: melt * cm });
  const deep = (y: number) => -3.4 + (y + 3.4) * jaw;
  // A flat skull, and a forehead that runs down to the bridge without a step.
  ball(-5.8, 1.1, 0, [4.4, 3.7, 4 * wide], 1.8);
  ball(-2.9, 1.2, 0, [3.1, 2.9, 3 * wide], 1.2);
  for (const left of [1, -1]) {
    // Cheekbone, brow, and the hollow side below the eye.
    ball(-4.6, -1.7, left * 2.75 * wide, [3.3, 2.8, 2.4], 1.4);
    ball(-1.3, 1.25, left * 1.95 * wide, [1.4, 0.62, 1.3], 1);
    ball(0, -2.7, left * 1.15 * wide, [2.4, 1.7, 1.4], 1.2);
  }
  // The broad root of each ear makes the corners of the flat skull.
  for (const left of [1, -1]) ball(-6.6, 1.7, left * 3.3 * wide, [2.4, 2.7, 1.8], 1.8);
  // The throat behind the jaw.
  ball(-4.6, -4.2, 0, [3.4, 2, 2.7 * wide], 1.5);
  // The bridge of the nose: thin and straight.
  const bridge = ([[-0.8, 2.25, 1.1, 1.6], [1.3, 0.4, 1.1, 1.6], [3.1, -0.8, 1.05, 1.45], [4.8, -1.75, 1, 1.2], [6.3, -2.6, 0.85, 0.92]] as const).map(([x, top, half, tall]): Slice => ({
    at: frame.at(ahead(x, snout), top - tall * 0.87), up: frame.way(0.5, 0.87), side: frame.side, over: tall * cm, under: tall * cm, half: half * cm, narrow: [0.4, 0],
  }));
  clay.run(bridge, { melt: 0.9 * cm });
  for (const left of [1, -1]) {
    ball(5.1, deep(-3.95), left * 0.78, [1.5, 1.12 * jaw, 0.95], left === 1 ? 0.8 : 0.45);
    ball(3.2, deep(-3.85), left * 0.95, [2.3, 1.35 * jaw, 1.15], 0.9);
    ball(1, deep(-3.6), left * 1.3, [2.4, 1.45 * jaw, 1.35], 1);
  }
  // The front of the upper lip, below the nose.
  ball(5.85, deep(-4.3), 0, [0.75, 0.68, 0.72], 0.45);
  // The lower jaw lies narrow under the lips, and ends in a small chin.
  ball(-1.6, deep(-4.2), 0, [3.2, 1.25 * jaw, 2.1 * wide], 1.3);
  const under = ([[-1.5, 0.7, 1.7], [1.3, 0.6, 1.3], [3.2, 0.52, 1.02], [4.85, 0.42, 0.75]] as const).map(([x, tall, half]): Slice => ({ at: frame.at(ahead(x, snout), deep(-4.95)), up: frame.over, side: frame.side, over: tall * cm, under: tall * cm, half: half * cm }));
  clay.run(under, { melt: 0.25 * cm });
  ball(5.1, deep(-4.98), 0, [0.62, 0.42, 0.66], 0.22);
  addCanineNose(clay, frame, [ahead(PAD.x, snout), PAD.y], PAD.size);
  const { middle, sides } = foxLips(clay, frame, shape);
  addGroove(clay, frame, middle, 0.05, 0.18);
  for (const line of sides) addGroove(clay, frame, line, 0.07, 0.22);
  if (hasLids) addLids(clay, eyes, cm, 0.13 * cm);
}
