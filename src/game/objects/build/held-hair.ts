/**
 * The lion 1.2.2 of the library holds the locks on top of the neck by the head, and the skin below them by the neck: when the head goes down, the skin
 * comes up over the mane. Here such a lock gets the bones of the skin under it. Reported as lion-c66c7ae1: remove this file when it is repaired there.
 */
import type { RawObject, RawPart } from '../../../world-objects/kit/raw.ts';

/** Floats of a corner, and bytes of what holds it: four bones and their weights. */
const CORNER = 9;
const HOLD = 8;
/** Metres of a cell of the grid in which the skin is looked up. */
const CELL = 0.05;
/** Metres from the skin up to which a lock is held by it in full, and from which on no more. */
const NEAR = 0.04;
const FAR = 0.1;

const smooth = (from: number, to: number, x: number): number => { const t = Math.min(Math.max((x - from) / (to - from), 0), 1); return t * t * (3 - 2 * t); };
const floatsOf = ({ vertices }: RawPart): Float32Array => new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
const cellOf = (x: number, y: number, z: number): number => (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;

type Nearest = (x: number, y: number, z: number) => { corner: number; far: number };
function nearestOn(skin: Float32Array): Nearest {
  const cells = new Map<number, number[]>();
  for (let c = 0; c < skin.length / CORNER; c++) {
    const key = cellOf(skin[c * CORNER], skin[c * CORNER + 1], skin[c * CORNER + 2]);
    const list = cells.get(key);
    if (list) list.push(c); else cells.set(key, [c]);
  }
  return (x, y, z) => {
    const best = { corner: -1, far: Infinity };
    for (let k = 0; k < 27; k++) for (const c of cells.get(cellOf(x + ((k % 3) - 1) * CELL, y + ((Math.floor(k / 3) % 3) - 1) * CELL, z + (Math.floor(k / 9) - 1) * CELL)) ?? []) {
      const far = Math.hypot(skin[c * CORNER] - x, skin[c * CORNER + 1] - y, skin[c * CORNER + 2] - z);
      if (far < best.far) Object.assign(best, { corner: c, far });
    }
    return best;
  };
}

/** Goes a share of the way from one hold to another, and keeps the four strongest bones. */
function mixHolds(out: Uint8Array, o: number, { to, from, share }: { to: Uint8Array; from: number; share: number }): void {
  const sums = new Map<number, number>();
  for (let k = 0; k < 4; k++) {
    sums.set(out[o + k], (sums.get(out[o + k]) ?? 0) + out[o + 4 + k] * (1 - share));
    sums.set(to[from + k], (sums.get(to[from + k]) ?? 0) + to[from + 4 + k] * share);
  }
  const four = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const all = four.reduce((sum, [, weight]) => sum + weight, 0);
  let left = 255;
  for (let k = 3; k >= 0; k--) {
    const weight = k === 0 ? left : Math.round(((four[k]?.[1] ?? 0) / all) * 255);
    out[o + k] = four[k]?.[0] ?? 0;
    out[o + 4 + k] = weight;
    left -= weight;
  }
}

export function holdMane({ parts, rig }: RawObject): void {
  const [fur, coat] = ['fur', 'coat'].map((wanted) => parts.find(({ name }) => name === wanted));
  if (!rig?.skeleton.some(({ name }) => name === 'mane') || !fur?.holds || !coat?.holds) return;
  const [first, head] = ['neck1', 'head'].map((wanted) => rig.skeleton.find(({ name }) => name === wanted)!.at);
  const size = head[1];
  const nearest = nearestOn(floatsOf(coat));
  const hair = floatsOf(fur);
  for (let c = 0; c < hair.length / CORNER; c++) {
    const [x, y, z] = hair.subarray(c * CORNER, c * CORNER + 3);
    // Only over the line of the neck: beside the face the locks go with the head, so the cheeks stay whole when it turns.
    const line = first[1] + (head[1] - first[1]) * Math.min(Math.max((x - first[0]) / (head[0] - first[0]), 0), 1);
    const over = smooth(0, 0.08 * size, y - line);
    if (over === 0) continue;
    const { corner, far } = nearest(x, y, z);
    const share = over * smooth(FAR, NEAR, far);
    if (share > 0) mixHolds(fur.holds, c * HOLD, { to: coat.holds, from: corner * HOLD, share });
  }
}
