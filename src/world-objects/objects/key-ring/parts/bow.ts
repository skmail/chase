import type { BowLook } from "./look.ts";
import { at, ball, bulge, circle, clamp, type Flat, type Loop, type Make, mix, type Piece, TAU, wire } from "./forms.ts";

/** The outline of a bow around 0,0: round to square, wide or tall, with lobes. The shank meets it below, between two lobes. */
export function bowLoop({ size, wide, square, lobes, lobeCount }: BowLook, count: number): Loop {
  const power = 2 / mix(2, 5, square);
  const deep = lobes * (1 - square * 0.7) * (lobeCount <= 4 ? 0.34 : 0.62 / Math.sqrt(lobeCount));
  const points = Array.from({ length: count }, (_, i): Flat => {
    const angle = (i / count) * TAU - Math.PI / 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    // Round lobes that meet in soft notches, as in a church window.
    const reach = 1 - deep * (1 - Math.sqrt(Math.sin((lobeCount * (angle + Math.PI / 2)) / 2) ** 2 + 0.05));
    return [Math.sign(c) * Math.abs(c) ** power * reach, Math.sign(s) * Math.abs(s) ** power * reach];
  });
  const [x, y] = [0, 1].map((k) => points.reduce((most, point) => Math.max(most, Math.abs(point[k]!)), 0)) as [number, number];
  return points.map(([px, py]) => [(px / x) * (size / 2) * wide, (py / y) * (size / 2)]);
}

/** A forged loop with a round section. Rings fill it like a church window, and beads and a finial sit on it. Returns where the shank starts. */
export function addBow(piece: Piece, bow: BowLook, y0: number, make: Make): number {
  const metal = piece.of("metal");
  const count = make.rough ? (make.many ? 14 : 20) : Math.max(48, make.sides(144));
  const r = bow.wire;
  const around = bowLoop(bow, count);
  const below = around[0]![1];
  const middle = y0 - below;
  const place = (loop: Loop): Loop => loop.map(([x, y]) => [x, y + middle]);
  const { tint, shift } = piece;
  wire(metal, place(around), r, r * 0.86, make.rough ? 6 : make.sides(44), { tint, shift });

  const m = bow.lobes > 0.2 ? clamp(bow.lobeCount, 3, 6) : 3 + Math.round(bow.pierced * 3);
  const rings = Array.from({ length: m }, (_, j) => {
    const [x, y] = around[Math.round(((j + 0.5) / m) * count) % count]!;
    const share = Math.sin(Math.PI / m);
    const reach = Math.hypot(x, y) - r * 0.45;
    return { x: x / (1 + share), y: y / (1 + share) + middle, r: (reach * share) / (1 + share) };
  });
  const inner = Math.min(bow.size / 2, (bow.size / 2) * bow.wide) * (1 - bow.lobes * 0.2) - r;
  piece.hole = { x: 0, y: middle, r: inner, half: r };
  if (bow.pierced > 0.05) {
    const thin = Math.min(r * mix(0.34, 0.66, bow.pierced), rings[0]!.r * 0.4);
    rings.forEach((ring, j) => {
      // Neighbours that touch have another depth, so no two faces share a plane.
      wire(metal, circle(ring.x, ring.y, ring.r, make.rough ? 9 : Math.max(24, make.sides(64))), thin, thin * 0.9 + (j === m - 1 && m % 2 === 1 ? 2 : j % 2) * 0.0004, make.rough ? 4 : make.sides(24), { tint, shift });
    });
    const top = rings.reduce((best, ring) => (ring.y > best.y + 1e-6 ? ring : best));
    piece.hole = { x: top.x, y: top.y, r: top.r - thin, half: thin };
    const [first] = rings;
    const gap = Math.hypot(first!.x, first!.y - middle) - first!.r + thin * 0.6;
    if (bow.pierced > 0.45 && gap > thin) ball(metal, at(0, middle, 0), Math.min(gap, r * 1.7), make, tint);
  }
  if (bow.beads > 0.05) {
    const beads = Math.round(clamp(bow.lobes > 0.2 ? bow.lobeCount * 2 : 10, 6, 14));
    for (let j = 1; j < beads; j++) {
      if (make.rough && j % 2 === 0) continue;
      const [x, y] = around[Math.round((j / beads) * count) % count]!;
      const long = Math.hypot(x, y);
      const big = r * mix(0.45, 1.05, bow.beads);
      ball(metal, at(x + (x / long) * (r + big * 0.45), y + middle + (y / long) * (r + big * 0.45), 0), big, make, tint);
    }
  }
  if (bow.finial > 0.05) {
    const high = r * mix(1.6, 5, bow.finial);
    const steps = make.steps(8);
    const top = middle + around[Math.floor(count / 2)]![1] + r * 0.5;
    const profile: Flat[] = [[r * 0.7, 0], [r * 0.7, high * 0.12], ...bulge(r * 0.62, r * 0.5, high * 0.3, high * 0.09, steps), [r * 0.5, high * 0.45], ...bulge(r * 0.45, r * 0.42, high * 0.68, high * 0.2, steps), [r * 0.3, high * 0.92], [r * 0.12, high]];
    metal.lathe(at(0, top, 0), at(0, 1, 0), profile, { sides: make.rough ? 6 : make.sides(44), crease: 50, tint: () => tint, shift });
  }
  return middle;
}
