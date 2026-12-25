/** Where the skin of a creature in clay needs short edges: around the lids, at nose and lips, and for the toes. */
import type { Eye } from "./eyes.ts";
import type { HeadFrame } from "./frame.ts";

export interface FineLook {
  /** Below this height (in metres) are the toes. */
  paws: number;
  /** Makes every edge longer. */
  coarse?: number;
  /** Nose and lips, in centimetres of the head: they begin this far ahead, lie between two heights, and are half so wide. */
  lips: readonly [front: number, low: number, high: number, wide: number];
  /** Half the opening of an eye. */
  open?: number;
  /** How many times longer the head is than that of a cat, in centimetres. `lips` and `open` are in these units. */
  unit?: number;
}

/** How long an edge of the skin may be, times `coarse`: short where the face has its features, and for the toes below `paws`. */
export function fineOf(frame: HeadFrame, eyes: readonly Eye[], { paws, coarse = 1, lips: [front, lowest, highest, wide], open = 0.72, unit = 1 }: FineLook): (x: number, y: number, z: number) => number {
  const { zero, ahead, over, side } = frame;
  const cm = frame.cm * unit;
  return (px, py, pz) => {
    const [rx, ry, rz] = [px - zero.x, py - zero.y, pz - zero.z];
    const far = Math.sqrt(rx * rx + ry * ry + rz * rz) / cm;
    if (far > 9) return py < paws ? 0.17 * cm * coarse : 1;
    const x = (rx * ahead.x + ry * ahead.y + rz * ahead.z) / cm;
    const y = (rx * over.x + ry * over.y + rz * over.z) / cm;
    const z = (rx * side.x + ry * side.y + rz * side.z) / cm;
    const eye = eyes[z > 0 ? 0 : 1]!;
    const [ex, ey, ez] = [px - eye.middle.x, py - eye.middle.y, pz - eye.middle.z];
    const across = (ex * eye.along.x + ey * eye.along.y + ez * eye.along.z) / cm;
    const high = (ex * eye.up.x + ey * eye.up.y + ez * eye.up.z) / cm;
    const before = (ex * eye.out.x + ey * eye.out.y + ez * eye.out.z) / cm;
    // Edges get longer little by little, or the skin would have dents where long ones meet short ones.
    const lid = Math.max(Math.abs(Math.hypot(across, high * 1.15) - open) - 0.16, 0) + Math.max(0.2 - before, 0);
    const lips = Math.hypot(Math.max(front - x, 0), Math.max(lowest - y, y - highest, 0), Math.max(Math.abs(z) - wide, 0));
    return Math.min(0.05 + 0.16 * lid, 0.065 + 0.1 * lips, 0.23 + 0.06 * Math.max(far - 3.5, 0)) * cm * coarse;
  };
}
