import * as MATHS from "../../../maths/index.ts";

export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

/** A place on the wall: `s` along it, `h` up it, `out` away from it. Past an edge, `s` and `h` go on round the bend. */
export interface Spot {
  s: number;
  h: number;
  out: number;
}
export interface Opening {
  half: number;
  low: number;
  high: number;
}
export interface Site {
  width: number;
  height: number;
  /** How far the plant goes round the corner and back over the top, in metres. */
  corner: number;
  over: number;
  left: number;
  right: number;
  top: number;
  opening: Opening | null;
}

/** Length of the bend round an edge. */
const BEND = 0.1;
const ARC = (BEND * Math.PI) / 2;

export function siteOf(width: number, height: number, corner: number, over: number, window: { width: number; height: number; sill: number }): Site {
  const open = window.width > 0.02 && window.height > 0.02 && window.sill < height;
  return {
    width, height, corner, over,
    left: -width / 2,
    right: width / 2 + corner,
    top: height + over,
    opening: open ? { half: window.width / 2, low: window.sill, high: window.sill + window.height } : null,
  };
}

/** Splits a way past an edge in the turn there, 0 to a quarter, and the way after it. */
function past(way: number): [number, number] {
  if (way <= 0) return [0, 0];
  return way < ARC ? [way / BEND, 0] : [Math.PI / 2, way - ARC];
}

export function place(site: Site, { s, h, out }: Spot): MATHS.Vector3 {
  const edge = site.width / 2;
  const [turn, along] = site.corner > 0 ? past(s - edge) : [0, 0];
  const [tip, back] = site.over > 0 ? past(h - site.height) : [0, 0];
  const reach = out * Math.cos(tip) - back;
  const x = site.corner > 0 ? Math.min(s, edge) : s;
  const y = site.over > 0 ? Math.min(h, site.height) : h;
  return new MATHS.Vector3(x + Math.sin(turn) * reach, y + out * Math.sin(tip), Math.cos(turn) * reach - along);
}

/** Directions at a place: along the wall, up the wall and away from it. */
export function axesAt(site: Site, spot: Spot) {
  const at = place(site, spot);
  const away = place(site, { ...spot, out: spot.out + 0.05 }).sub(at).normalize();
  const up = place(site, { ...spot, h: spot.h + 0.01, out: Math.max(spot.out, 0.02) }).sub(place(site, { ...spot, h: spot.h - 0.01, out: Math.max(spot.out, 0.02) }));
  up.addScaledVector(away, -up.dot(away)).normalize();
  return { at, away, up, side: up.clone().cross(away) };
}

/** Metres of free wall between a place and the opening or the mitre on top of a corner. Negative is not allowed. */
export function roomAt(site: Site, s: number, h: number): number {
  let room = 9;
  if (site.opening) {
    const { half, low, high } = site.opening;
    const [dx, dy] = [Math.abs(s) - half, Math.max(low - h, h - high)];
    room = Math.max(dx, dy);
  }
  if (site.corner > 0 && site.over > 0 && h > site.height) room = Math.min(room, Math.abs(s - site.width / 2 - ARC / 2) - (h - site.height) * 1.05);
  return room;
}

/** The opening is a door: nothing passes under it. */
export const isDoor = ({ opening, width }: Site): boolean => opening !== null && opening.low < 0.12 && opening.half < width / 2;
/** The side of a door on which a trunk stands, -1 or 1, and 0 without a door. */
export const sideOfDoor = (site: Site, s: number) => (!isDoor(site) ? 0 : s < 0 ? -1 : 1);
/** Height that a branch needs above the opening to lean over to the other side. */
export const leanOver = ({ half }: Opening) => Math.max(half * 0.9, 0.3);

/**
 * Leads a whole runner past the opening. It changes sides only below or above it, and never crosses it.
 * With `first` (-1 or 1) it comes up on that side, and goes to the other side only above the opening.
 */
export function aroundOpening(site: Site, points: readonly Spot[], margin: number, first = 0): Spot[] {
  if (!site.opening) return [...points];
  const { half, low, high } = site.opening;
  const wide = half + margin;
  let side = first;
  return points.map((spot) => {
    const { s, h } = spot;
    if (side === 0) side = s < 0 ? -1 : 1;
    const far = Math.max(low - h, h - high, 0);
    if (far > margin) {
      if (first === 0) side = s < 0 ? -1 : 1;
      if (s * side >= wide) return spot;
      const moved = mix(s, side * wide, 1 - smooth((far - margin) / leanOver(site.opening!)));
      if (moved * side <= -wide) side = -side;
      return { ...spot, s: moved };
    }
    const own = s * side;
    return { ...spot, s: side * (own >= wide * 1.3 ? own : wide + Math.max(own, 0) * 0.23) };
  });
}
