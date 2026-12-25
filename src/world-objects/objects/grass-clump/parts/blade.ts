import * as MATHS from "../../../maths/index.ts";
import type { Tint } from "../../../kit/shape.ts";
import { LANE_METRES } from "../textures/leaf.ts";
import { smooth, type Corner, type Sheet } from "./sheet.ts";

export interface Forces {
  /** How strongly the weight turns the tip down. */
  droop: number;
  /** Horizontal push. Its length is the strength. */
  wind: MATHS.Vector3;
}

export interface Growth extends Forces {
  root: MATHS.Vector3;
  direction: MATHS.Vector3;
  length: number;
  steps: number;
  /** Nothing goes below this height. */
  floor: number;
  /** Where it is snapped, from 0 to 1, and the direction of the broken part. */
  kink?: { at: number; to: MATHS.Vector3 };
}

/**
 * The line of a leaf or stem. Weight and wind turn the direction a little at every step, and more where the leaf is
 * thin, so an upright leaf stays up and a leaning one falls over.
 */
export function grow({ root, direction, length, steps, floor, droop, wind, kink }: Growth): MATHS.Vector3[] {
  const path = [root.clone()];
  const heading = direction.clone().normalize();
  const at = root.clone();
  const fine = 2;
  const part = 1 / (steps * fine);
  let snapped = false;
  for (let i = 0; i < steps * fine; i++) {
    const s = (i + 0.5) * part;
    const soft = (0.12 + 1.75 * s) * part;
    heading.y -= droop * soft;
    heading.addScaledVector(wind, soft);
    if (kink && !snapped && s > kink.at) {
      snapped = true;
      heading.copy(kink.to);
    }
    heading.normalize();
    at.addScaledVector(heading, length * part);
    if (at.y < floor) {
      at.y = floor + (floor - at.y) * 0.05;
      heading.y = Math.abs(heading.y) * 0.15;
      if (Math.hypot(heading.x, heading.z) < 0.2) heading.x += direction.x + 0.1;
      heading.normalize();
    }
    if (i % fine === fine - 1) path.push(at.clone());
  }
  return path;
}

export interface BladeLook {
  width: number;
  /** Angle around its own line at the root, and how much it turns up to the tip. */
  roll: number;
  twist: number;
  /** Depth of the channel along the middle, as a part of the half width. */
  fold: number;
  /** Which of the drawn blades it shows, and where that drawing starts. */
  lane: number;
  start: number;
  /** An animal bit the end off. */
  cut: boolean;
  /** Slow waves along the edges, as a part of the width. */
  wave: number;
  /** `s` runs from root to tip, `edge` is 0 in the middle and 1 at the margin. */
  tint: (s: number, edge: number, at: MATHS.Vector3) => Tint;
}

const widthAt = (s: number, cut: boolean) => (0.5 + 0.5 * smooth(0, 0.22, s)) * (cut ? 1 - 0.25 * s : Math.pow(Math.max(1 - Math.pow(s, 1.9), 0), 0.85));

/** A leaf: a sheet with a channel along the middle that narrows to a point. */
export function addBlade(sheet: Sheet, path: readonly MATHS.Vector3[], look: BladeLook): void {
  const last = path.length - 1;
  const first = path[1]!.clone().sub(path[0]!).normalize();
  const side = new MATHS.Vector3(-first.z, 0, first.x);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  const along = new MATHS.Vector3();
  let travelled = look.start;
  const squeeze = Math.min(1, (LANE_METRES * 0.94) / look.width);
  const middle = (look.lane + 0.5) * LANE_METRES;
  let before: [Corner, Corner, Corner] | null = null;
  for (let i = 0; i <= last; i++) {
    const at = path[i]!;
    along.copy(path[Math.min(i + 1, last)]!).sub(path[Math.max(i - 1, 0)]!).normalize();
    side.addScaledVector(along, -side.dot(along)).normalize();
    if (i > 0) travelled += at.distanceTo(path[i - 1]!);
    const s = i / last;
    const turn = look.roll + look.twist * s * s;
    const over = side.clone().cross(along);
    const wide = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(over, Math.sin(turn));
    const face = wide.clone().cross(along).normalize();
    const share = widthAt(s, look.cut);
    const half = Math.max(look.width * share * 0.5, 1e-5);
    const depth = half * look.fold * (1 - 0.6 * s);
    const ripple = Math.sin(s * 17 + look.start * 90) * look.wave * half;
    // The veins of a real blade run together towards the tip, so the drawing narrows less than the blade.
    const drawn = half * squeeze * Math.min(Math.pow(1 / Math.max(share, 0.05), 0.45), 2.6);
    const corner = (x: -1 | 0 | 1): Corner => {
      const p = at.clone().addScaledVector(wide, x * half).addScaledVector(face, Math.abs(x) * depth + x * ripple);
      if (look.cut && i === last) p.addScaledVector(along, x * half * 1.6 - Math.abs(x) * half);
      // In a sharp bend the inner edge would run back over the part before it.
      const earlier = before?.[x + 1];
      if (earlier) {
        const least = at.distanceTo(path[i - 1]!) * 0.12;
        const step = p.clone().sub(earlier.p).dot(along);
        if (step < least) p.addScaledVector(along, least - step);
      }
      return {
        p,
        n: face.clone().addScaledVector(wide, -x * look.fold * 0.9).normalize(),
        uv: [middle + x * drawn, travelled],
        tint: look.tint(s, Math.abs(x), at),
      };
    };
    const row: [Corner, Corner, Corner] = [corner(-1), corner(0), corner(1)];
    if (before) {
      for (const [a, b] of [[0, 1], [1, 2]] as const) {
        // Counter-clockwise from the side that the normal points to.
        if (i === last && !look.cut) sheet.triangle(before[a], before[b], row[1]);
        else {
          sheet.triangle(before[a], before[b], row[b]);
          sheet.triangle(before[a], row[b], row[a]);
        }
      }
    }
    before = row;
  }
}
