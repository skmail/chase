/** Finer faces only where the edge of a mark runs, so narrow stripes stay clean and the rest of the skin stays light. */
import type { Place } from "./skin.ts";

interface Marked {
  readonly place: Place;
  readonly mask: number;
}

/** A place on an edge of the skin. At the root of a limb the skin of the trunk becomes that of the limb. */
export function placeBetween(a: Place, b: Place, t: number): Place {
  const at = a.at.clone().lerp(b.at, t);
  if (a.limb !== b.limb) return { limb: Math.max(a.limb, b.limb), key: 0, level: 0, along: 0, at };
  return { limb: a.limb, key: a.key + (b.key - a.key) * t, level: a.level + (b.level - a.level) * t, along: a.along + (b.along - a.along) * t, at };
}

/**
 * Halves the edges that a mark crosses or comes near, until they are as short as `limit` says at both ends (Infinity never halves). Each edge decides for itself, so both of its
 * faces halve it in the same place and no gap opens.
 */
export function refine<T extends Marked>(face: readonly [T, T, T], limit: (corner: T) => number, between: (a: T, b: T) => T, put: (face: readonly [T, T, T]) => void, turns = 3): void {
  const [a, b, c] = face;
  const halve = (p: T, q: T) => {
    const long = p.place.at.distanceTo(q.place.at);
    const [m, n] = [p.mask, q.mask];
    const isCut = m > 0 !== n > 0;
    if (turns === 0 || (!isCut && Math.min(Math.abs(m), Math.abs(n)) > long * 0.5)) return null;
    const most = Math.min(limit(p), limit(q));
    if (most === Infinity) return null;
    const isLong = long > most;
    if (isCut) return isLong ? between(p, q) : null;
    // A thin stripe, or a thin gap, lies between two corners that do not see it.
    const middle = between(p, q);
    return middle.mask > 0 !== m > 0 || (isLong && Math.min(Math.abs(m), Math.abs(n)) < long * 0.3) ? middle : null;
  };
  const go = (...corners: [T, T, T]) => refine(corners, limit, between, put, turns - 1);
  const [ab, bc, ca] = [halve(a, b), halve(b, c), halve(c, a)];
  if (ab && bc && ca) {
    go(a, ab, ca);
    go(ab, b, bc);
    go(ca, bc, c);
    go(ab, bc, ca);
  } else if (ab && bc) {
    go(ab, b, bc);
    go(a, ab, c);
    go(ab, bc, c);
  } else if (bc && ca) {
    go(bc, c, ca);
    go(b, bc, a);
    go(bc, ca, a);
  } else if (ca && ab) {
    go(ca, a, ab);
    go(c, ca, b);
    go(ca, ab, b);
  } else if (ab) {
    go(a, ab, c);
    go(ab, b, c);
  } else if (bc) {
    go(b, bc, a);
    go(bc, c, a);
  } else if (ca) {
    go(c, ca, b);
    go(ca, a, b);
  } else put(face);
}

/** So close to the edge of a mark is on it, in metres. */
const EXACT = 1e-4;
/** Where on an edge the mark ends: 0 is its end in the mark, 1 the one outside. A mask is nearly straight, so mostly two questions are enough. */
export function edgeOf(inside: number, outside: number, maskAt: (t: number) => number): number {
  let [low, high] = [0, 1];
  let [a, b] = [inside, outside];
  let t = 0;
  for (let turn = 0; turn < 6; turn++) {
    t = low + (high - low) * Math.min(Math.max(a / (a - b), 0.05), 0.95);
    const mask = maskAt(t);
    if (Math.abs(mask) < EXACT) break;
    // The end that stays counts half, so the other one comes closer too.
    if (mask > 0) [low, a, b] = [t, mask, b / 2];
    else [high, b, a] = [t, mask, a / 2];
  }
  // Not too close to a corner, or the zones become slivers.
  return Math.min(Math.max(t, 0.07), 0.93);
}

/** Cuts a face exactly where the mark ends. `crossing` finds that place on an edge from the mark to the outside, so the line runs on from face to face. */
export function divide<T extends Marked>(face: readonly [T, T, T], crossing: (from: T, to: T) => T, put: (zone: readonly T[], isMark: boolean) => void): void {
  const isIn = (corner: T) => corner.mask > 0;
  const own = face.filter(isIn).length;
  if (own === 0 || own === 3) return put(face, own === 3);
  const zones: [T[], T[]] = [[], []];
  face.forEach((corner, i) => {
    const next = face[(i + 1) % 3]!;
    zones[isIn(corner) ? 1 : 0].push(corner);
    if (isIn(corner) === isIn(next)) return;
    const edge = isIn(corner) ? crossing(corner, next) : crossing(next, corner);
    zones[0].push(edge);
    zones[1].push(edge);
  });
  put(zones[0], false);
  put(zones[1], true);
}
