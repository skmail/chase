/** Thin bent bodies for a picture: blades of short grass, needles and stalks. */
import { UNITS } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import { lay, nearTo, type Body, type Laid } from "./laid.ts";

export interface Blade extends Body {
  cos: number;
  sin: number;
  length: number;
  half: number;
  bend: number;
  /** Height of the root and of the highest place. */
  low: number;
  high: number;
  id: number;
  /** The tone of the tuft that it belongs to, 0 to 1. */
  tuft: number;
}
export interface BladeBed {
  tufts: number;
  perTuft: number;
  /** Radius of a tuft. */
  wide: number;
  length: readonly [number, number];
  half: readonly [number, number];
  bend: number;
  /** 1: blades point away from the middle of their tuft. 0: they lie anyhow. */
  order: number;
  seed: number;
}

export function bladeBed({ tufts, perTuft, wide, length, half, bend, order, seed }: BladeBed): Laid<Blade> {
  const rng = createRng(seed);
  const blades: Blade[] = [];
  for (let t = 0; t < tufts; t++) {
    const [cx, cy, tuft, tall] = [rng.range(0, UNITS), rng.range(0, UNITS), rng.range(0, 1), rng.range(0.72, 1)];
    for (let n = 0; n < perTuft; n++) {
      const around = rng.range(0, Math.PI * 2);
      const away = wide * Math.sqrt(rng.range(0, 1));
      const turn = around + rng.range(-Math.PI, Math.PI) * (1 - order) + rng.range(-0.7, 0.7) * order;
      const long = rng.range(...length);
      const [x, y] = [cx + Math.cos(around) * away + UNITS, cy + Math.sin(around) * away + UNITS];
      // Blades in the middle of a tuft stand up and lie over the outer ones.
      const high = tall * (1 - 0.45 * (away / wide)) * rng.range(0.72, 1);
      blades.push({
        x: x % UNITS, y: y % UNITS, reach: long * 1.05, cos: Math.cos(turn), sin: Math.sin(turn), length: long, half: rng.range(...half),
        bend: (rng.range(-bend, bend)) / long, low: high * 0.35, high, id: rng.range(0, 1), tuft,
      });
    }
  }
  return lay(blades, passes);
}
/** Does a blade come into a square, whose corners are `room` from its middle? */
function passes({ cos, sin, length, half, bend }: Blade, x: number, y: number, room: number): boolean {
  const s = x * cos + y * sin;
  if (s < -room || s > length + room) return false;
  // Between the ends of the square the blade bends by this much more or less.
  const far = Math.min(Math.max(s, 0) + room, length);
  const near = Math.max(Math.min(s, length) - room, 0);
  const off = y * cos - x * sin;
  const [a, b] = [bend * near * near, bend * far * far];
  return off > Math.min(a, b) - half - room && off < Math.max(a, b) + half + room;
}

export interface BladePoint {
  height: number;
  /** 0 at the root, 1 at the tip. */
  along: number;
  blade: Blade | null;
}
const found: BladePoint = { height: 0, along: 0, blade: null };
/** The highest blade at a point. The answer is used again by the next call. */
export function bladeAt(bed: Laid<Blade>, x: number, y: number): BladePoint {
  found.height = 0;
  found.along = 0;
  found.blade = null;
  for (const { body, x: left, y: top } of nearTo(bed, x, y)) {
    if (body.high <= found.height) continue;
    const [dx, dy] = [x - left, y - top];
    const s = dx * body.cos + dy * body.sin;
    if (s < 0 || s > body.length) continue;
    const t = s / body.length;
    const off = Math.abs(dy * body.cos - dx * body.sin - body.bend * s * s);
    const half = body.half * (1 - t * t * t);
    if (off >= half) continue;
    // It rises from the root, is highest at two thirds, and its tip hangs down again.
    const rise = 1 - ((t - 0.66) / 0.66) ** 2;
    const height = (body.low + (body.high - body.low) * rise) * (1 - 0.22 * (off / half) ** 2);
    if (height <= found.height) continue;
    found.height = height;
    found.along = t;
    found.blade = body;
  }
  return found;
}
