import type { Rng } from "../../../kit/rng.ts";
import { addBow } from "./bow.ts";
import { at, bulge, clamp, filleted, type Flat, type Make, mix, type Piece, plate } from "./forms.ts";
import type { KeyLook } from "./look.ts";

/** The bit: a plate with teeth, and slots for the wards of the lock. All cuts go through. */
function addBit(piece: Piece, look: KeyLook, { side, r, y0 }: { side: 1 | -1; r: number; y0: number }, make: Make, rng: Rng): void {
  const [wide, high] = [look.bitWide + r, look.bitHigh];
  const free = wide - r;
  // A tooth is at least 2 mm high, so small keys have fewer.
  const teeth = Math.max(1, Math.min(Math.round(look.teeth), Math.floor(high / 0.0022)));
  const slot = high / (teeth * 2.15 - 1);
  const points: Flat[] = [[r * 0.2, y0]];
  const ward = { x: r + free * mix(0.2, 0.34, rng.range(0, 1)), w: Math.max(free * 0.13, 0.0011) };
  const cut = (from: number, deep: number) => points.push([ward.x, from], [ward.x, deep], [ward.x + ward.w, deep], [ward.x + ward.w, from]);
  if (look.cuts > 0.15) cut(y0, y0 + high * look.cuts * rng.range(0.3, 0.42));
  points.push([wide, y0]);
  for (let i = 1; i < teeth; i++) {
    const y = y0 + (high * i) / teeth - slot / 2;
    const deep = free * clamp(look.cuts, 0.08, 1) * rng.range(0.28, 0.46);
    points.push([wide, y], [wide - deep, y], [wide - deep, y + slot], [wide, y + slot]);
  }
  points.push([wide, y0 + high]);
  if (look.cuts > 0.4) {
    const deep = y0 + high * (1 - (look.cuts - 0.2) * rng.range(0.24, 0.4));
    points.push([ward.x + ward.w, y0 + high], [ward.x + ward.w, deep], [ward.x, deep], [ward.x, y0 + high]);
  }
  points.push([r * 0.2, y0 + high]);
  const loop = filleted(side > 0 ? points : points.map(([x, y]): Flat => [-x, y]).reverse(), Math.min(slot, free, ward.w * 2) * 0.24, make.steps(5));
  const thick = r * 0.52 * (side > 0 ? 1 : 0.94);
  const radius = Math.min(thick * 0.34, Math.min(slot, ward.w) * 0.1);
  plate(piece.of("metal"), loop, [], (x) => thick * (1 - 0.16 * clamp((Math.abs(x) - r) / free, 0, 1)), { radius, steps: make.steps(4), tint: piece.tint, shift: piece.shift });
}

/** An old key: a forged bow, a turned shank with collars, and a bit. */
export function addWarded(piece: Piece, look: KeyLook, make: Make, rng: Rng): void {
  const r = look.shank;
  const top = look.length - look.bow.size - look.bow.wire * 2;
  addBow(piece, look.bow, top + look.bow.wire, make);
  const long = top + look.bow.wire;
  const steps = make.steps(12);
  const thin = (d: number) => r * (1 - look.taper * 0.4 * clamp(d / long, 0, 1));
  const start = look.bow.wire;
  const profile: Flat[] = [[Math.min(look.bow.wire * 0.7, r), 0], [Math.min(look.bow.wire * 1.2, r * 1.15), start * 0.9], [r * 1.02, start * 1.7]];
  const end = long - look.length * 0.035 - look.bitHigh;
  let d = start * 1.7;
  const [out, half] = [r * look.collarSize * 0.95, r * mix(0.32, 0.62, look.collarSize)];
  for (let i = 0; i < look.collars; i++) {
    // The one in the middle is the largest, as a turner makes it.
    const big = look.collars > 2 && i === 1 ? 1 : i === 0 && look.collars < 3 ? 1 : 0.62;
    const next = d + half * big * 2 + r * 0.24;
    if (next > end - r) break;
    const own = thin(d);
    profile.push([own, d + r * 0.1], ...bulge(own, out * big, d + r * 0.14 + half * big, half * big, steps));
    d = next;
    profile.push([thin(d), d]);
  }
  piece.stem = { y: long - d - (end - d) * 0.3, r: thin(d) };
  profile.push([thin(d), d + r * 0.2]);
  for (const t of [0.35, 0.7]) profile.push([thin(mix(d, long, t)), mix(d + r * 0.2, long - r, t)]);
  const last = thin(long);
  const round = last * 0.34;
  profile.push([last, long - round * 1.4]);
  for (let k = 0; k <= steps; k++) profile.push([last - round * (1 - Math.cos((k / steps) * (Math.PI / 2))), long - round * (1 - Math.sin((k / steps) * (Math.PI / 2)))]);
  const bore = last * 0.62 * look.hollow;
  if (bore > last * 0.15 && !make.rough) profile.push([bore + last * 0.05, long], [bore, long - last * 0.06], [bore, long - r * 3], [bore * 0.3, long - r * 3.6]);
  piece.of("metal").lathe(at(0, long, 0), at(0, -1, 0), profile, { sides: make.rough ? 7 : make.sides(64), crease: 42, tint: () => piece.tint, shift: piece.shift });
  const y0 = look.length * 0.035;
  addBit(piece, look, { side: 1, r: last, y0 }, make, rng.fork("bit"));
  if (look.isDouble) addBit(piece, look, { side: -1, r: last, y0: y0 + look.bitHigh * 0.03 }, make, rng.fork("other bit"));
}
