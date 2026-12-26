import type { Rng } from "../../../kit/rng.ts";
import { at, ball, boxLoop, circle, clamp, filleted, type Flat, inset, type Make, mix, type Piece, plate, wire } from "./forms.ts";
import type { KeyLook } from "./look.ts";

/** A plastic card with a chip, a coloured band and a lamp. What lies in it stands out on both sides by less than half a millimetre. */
export function addCard(piece: Piece, look: KeyLook, make: Make, rng: Rng): void {
  const [long, wide] = [look.length, look.length * clamp(0.63 * Math.sqrt(look.bow.wide), 0.5, 0.85)];
  const half = clamp(look.shank * 0.17, 0.0006, 0.0014);
  const plastic = piece.of("plastic");
  const r = clamp(long * 0.036, 0.0024, 0.0045);
  const hole = { x: 0, y: long - r - long * 0.05, r, half };
  const outline = boxLoop(-wide / 2, wide / 2, 0, long, long * 0.05, make.steps(12));
  plate(plastic, outline, [circle(hole.x, hole.y, r, make.rough ? 9 : Math.max(24, make.sides(64)))], half, { radius: half * 0.7, steps: make.steps(6) });
  const out = make.rough ? 0.0008 : 0.0004;
  const inlay = { radius: out * 0.8, steps: make.steps(3) };
  // The band across the card tells from far away what it is.
  plate(piece.of("ring"), boxLoop(-wide / 2 + long * 0.035, wide / 2 - long * 0.035, long * 0.63, long * mix(0.7, 0.8, look.cuts), long * 0.018, make.steps(6)), [], half + out, inlay);
  const [cx, cy, cw, ch] = [-wide * 0.2, long * 0.44, long * 0.15, long * 0.13];
  if (make.rough) plate(piece.of("metal"), boxLoop(cx - cw / 2, cx + cw / 2, cy - ch / 2, cy + ch / 2, ch * 0.2, 1), [], half + out, inlay);
  else {
    const rows = Math.max(2, Math.min(Math.round(look.teeth), 4));
    const gap = ch * 0.045;
    for (let i = 0; i < rows; i++) {
      const [y0, y1] = [cy - ch / 2 + (ch * i) / rows + gap / 2, cy - ch / 2 + (ch * (i + 1)) / rows - gap / 2];
      for (const [x0, x1] of [[cx - cw / 2, cx - cw * 0.17], [cx - cw * 0.17 + gap, cx + cw * 0.17 - gap], [cx + cw * 0.17, cx + cw / 2]] as const) {
        plate(piece.of("metal"), boxLoop(x0, x1, y0, y1, ch * 0.05, make.steps(3)), [], half + out, { ...inlay, tint: piece.tint });
      }
    }
  }
  // Marks: a ring with a point, and bars that show how far the card opens doors.
  wire(piece.of("ring"), circle(wide * 0.24, cy, long * 0.055, make.rough ? 9 : make.sides(64)), long * 0.009, half + out * 0.9, make.rough ? 4 : make.sides(16));
  ball(piece.of("light"), at(wide * 0.24, cy, 0), Math.max(half + out * 1.8, long * 0.016), make);
  const bars = Math.max(1, Math.min(look.collars + 1, 5));
  for (let i = 0; i < bars; i++) {
    const [x, w, h] = [-wide * 0.36 + i * long * 0.052, long * 0.03, long * (0.05 + i * 0.022 + rng.range(0, 0.004))];
    plate(piece.of("ring"), boxLoop(x, x + w, long * 0.12, long * 0.12 + h, long * 0.006, make.steps(4)), [], half + out * 0.8, inlay);
  }
  piece.hole = hole;
}

const mirrored = (points: Flat[], side: number) => (side > 0 ? points : points.map(([x, y]): Flat => [-x, y]).reverse());

/** A key of a space station: a frame with a light in it, a shaft with sleeves, and a bit of stepped blades. */
export function addFuture(piece: Piece, look: KeyLook, make: Make, rng: Rng): void {
  const { bow, length } = look;
  const metal = piece.of("metal");
  const { tint, shift } = piece;
  const [h, w] = [bow.size, bow.size * bow.wide];
  const top = length - h;
  const middle = top + h / 2;
  const bevel = Math.min(w, h) * mix(0.32, 0.14, bow.square);
  const corners: Flat[] = [[w / 2, middle - h / 2 + bevel], [w / 2, middle + h / 2 - bevel], [w / 2 - bevel, middle + h / 2], [bevel - w / 2, middle + h / 2], [-w / 2, middle + h / 2 - bevel], [-w / 2, middle - h / 2 + bevel], [bevel - w / 2, middle - h / 2], [w / 2 - bevel, middle - h / 2]];
  const border = Math.min(Math.max(bow.wire * 1.9, Math.min(w, h) * 0.12), Math.min(w, h) * 0.2, bevel * 1.4);
  const half = Math.max(bow.wire * 1.15, h * 0.075);
  const inner = filleted(inset(corners, border), bevel * 0.35, make.steps(8));
  plate(metal, filleted(corners, bevel * 0.35, make.steps(8)), [inner], half, { radius: Math.min(half * 0.42, border * 0.32), steps: make.steps(7), tint, shift });
  // The lens stands in the frame on two arms.
  const lens = (Math.min(w, h) / 2 - border) * mix(0.52, 0.78, bow.pierced);
  for (const side of [-1, 1]) {
    const from = middle + side * lens * 0.95;
    const to = middle + side * (h / 2 - border * 0.6);
    metal.lathe(at(0, Math.min(from, to), 0), at(0, 1, 0), [[half * 0.62, 0], [half * 0.62, Math.abs(to - from)]], { sides: make.rough ? 5 : make.sides(40), tint: () => tint });
  }
  const sides = make.rough ? 9 : make.sides(72);
  wire(metal, circle(0, middle, lens, sides), half * 0.42, half * 0.74, make.rough ? 5 : make.sides(24), { tint, shift });
  const steps = make.steps(10);
  const dome: Flat[] = make.rough
    ? [[lens * 0.4, -half * 0.6], [lens * 0.98, -half * 0.1], [lens * 0.98, half * 0.1], [lens * 0.4, half * 0.6]]
    : Array.from({ length: steps + 1 }, (_, i): Flat => [lens * 0.98 * Math.sin((i / steps) * Math.PI), -Math.cos((i / steps) * Math.PI) * half * 0.62]);
  piece.of("light").lathe(at(0, middle, 0), at(0, 0, 1), dome, { sides, crease: 60 });
  // Shaft: sleeves of plastic, rings of light and collars of metal.
  const r = look.shank * 1.12;
  const y1 = top + border * 0.5;
  metal.lathe(at(0, y1, 0), at(0, -1, 0), [[r, 0], [r, y1 - r * 1.2], [r * 0.93, y1 - r * 0.6], [r * 0.7, y1 - r * 0.2], [r * 0.4, y1]], { sides: make.rough ? 7 : make.sides(64), crease: 30, tint: () => tint, shift });
  const sleeve = (role: "plastic" | "light" | "metal", from: number, to: number, out: number) => {
    const cut = Math.min((to - from) * 0.3, r * 0.22);
    const steps = make.steps(5);
    const turn = Array.from({ length: steps + 1 }, (_, k) => (k / steps) * (Math.PI / 2));
    const reach = (a: number) => r * out - cut * (1 - Math.sin(a));
    const profile: Flat[] = [[r * 0.8, from], ...turn.map((a): Flat => [reach(a), from + cut * (1 - Math.cos(a))]), ...turn.toReversed().map((a): Flat => [reach(a), to - cut * (1 - Math.cos(a))]), [r * 0.8, to]];
    piece.of(role).lathe(at(0, y1, 0), at(0, -1, 0), profile, { sides: make.rough ? 7 : make.sides(64), crease: 40, ends: [false, false], shift });
  };
  const y0 = length * 0.03;
  const bitTop = y0 + look.bitHigh;
  let d = border * 0.5 - r * 0.1;
  const end = y1 - bitTop - r * 0.9;
  sleeve("metal", d, d + r * 1.1, 1.5);
  d += r * 1.05;
  const count = Math.max(1, look.collars);
  const long = Math.max((end - d) / count, r * 0.8);
  for (let i = 0; i < count && d + long * 0.99 <= end + r; i++) {
    sleeve("light", d + r * 0.02, d + r * 0.42, 1.16);
    sleeve("plastic", d + r * 0.38, d + long * 0.94, 1.2 + look.collarSize * 0.16);
    d += long;
  }
  sleeve("metal", d, d + r * 0.8, 1.42);
  // Blades with cut corners, each of another length.
  const blades = Math.max(2, Math.round(look.teeth));
  const step = look.bitHigh / blades;
  for (const side of look.isDouble ? [1, -1] : [1]) {
    for (let i = 0; i < blades; i++) {
      const reach = r + look.bitWide * (1 - look.cuts * (i % 2 === 0 ? rng.range(0, 0.15) : rng.range(0.4, 0.62)));
      const [a, b] = [y0 + step * (i + 0.05), y0 + step * (i + 0.95)];
      const cut = Math.min((b - a) * 0.34, reach * 0.25);
      const points: Flat[] = [[r * 0.3, a], [reach - cut, a], [reach, a + cut], [reach, b - cut * 0.4], [reach - cut * 0.4, b], [r * 0.3, b]];
      const thick = r * (0.66 - (i % 2) * 0.05 - (side < 0 ? 0.02 : 0));
      plate(metal, filleted(mirrored(points, side), cut * 0.8, make.steps(6)), [], thick, { radius: Math.min(thick * 0.3, (b - a) * 0.11), steps: make.steps(5), tint, shift });
      // A line of light runs along each blade on both faces.
      const [from, to, mid, line] = [r * 1.05, reach - cut * 1.1, (a + b) / 2, (b - a) * 0.13];
      if (to - from > line * 3) plate(piece.of("light"), mirrored([...boxLoop(from, to, mid - line, mid + line, line * 0.6, make.steps(4))], side), [], thick + 0.0004, { radius: Math.min(line * 0.3, 0.0004), steps: 1 });
    }
  }
  // A ring goes through the corner between the lens and the frame.
  const rim = lens + half * 0.42;
  const gap = (Math.min(w, h) / 2 - border) * 1.33 - rim;
  piece.hole = { x: (rim + gap / 2) * 0.7, y: middle + (rim + gap / 2) * 0.7, r: Math.max(gap / 2, 0.0014), half };
  piece.stem = { y: bitTop + r * 0.2, r: r * 1.05 };
}
