import { clamp, mix } from "./forms.ts";

export interface BowLook {
  /** Height in metres, and width as a share of it. */
  size: number;
  wide: number;
  square: number;
  /** Radius of the metal. */
  wire: number;
  lobes: number;
  lobeCount: number;
  pierced: number;
  beads: number;
  finial: number;
}
export interface KeyLook {
  length: number;
  bow: BowLook;
  /** Radius of the shank, and how much thinner its end is. */
  shank: number;
  taper: number;
  hollow: number;
  collars: number;
  collarSize: number;
  teeth: number;
  cuts: number;
  bitWide: number;
  bitHigh: number;
  isDouble: boolean;
  plasticHead: boolean;
}
export interface Settings {
  length: number;
  bowSize: number;
  bowWidth: number;
  bowSquare: number;
  bowThick: number;
  lobes: number;
  lobeCount: number;
  pierced: number;
  beads: number;
  finial: number;
  shank: number;
  taper: number;
  hollow: number;
  collars: number;
  collarSize: number;
  teeth: number;
  cuts: number;
  bitWidth: number;
  bitHeight: number;
  doubleBit: boolean;
  plasticHead: boolean;
}

/** Real sizes in metres, a little stronger than real ones, so a player knows the key from far away. */
export function lookOf(p: Settings, fat: number): KeyLook {
  const size = p.length * p.bowSize;
  const strong = 1 + fat * 0.45;
  const wire = clamp(size * p.bowThick * strong, 0.0012, (size * Math.min(p.bowWidth, 1)) / (5 + p.lobes * 3));
  return {
    length: p.length,
    bow: { size, wide: p.bowWidth, square: p.bowSquare, wire, lobes: p.lobes, lobeCount: p.lobeCount, pierced: p.pierced, beads: p.beads, finial: p.finial },
    shank: p.length * p.shank * strong,
    taper: p.taper,
    hollow: p.hollow,
    collars: p.collars,
    collarSize: mix(0.15, 1, p.collarSize),
    teeth: p.teeth,
    cuts: p.cuts,
    bitWide: p.length * p.bitWidth * (1 + fat * 0.2),
    bitHigh: Math.min(p.length * p.bitHeight, (p.length - size) * 0.55),
    isDouble: p.doubleBit,
    plasticHead: p.plasticHead,
  };
}
