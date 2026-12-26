import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";
import { at, ball, boxLoop, circle, clamp, filleted, type Flat, type Loop, type Make, mix, Piece, plate, TAU, wire } from "./forms.ts";

/** A leather tag with a brass eyelet. It may be a narrow strip or nearly a square. */
export function tagOf(size: number, form: number, length: number, make: Make, rng: Rng): Piece {
  const piece = new Piece([1, 1, 1], [rng.range(0, 0.1), rng.range(0, 0.1)]);
  const long = length * mix(0.3, 0.72, size);
  const wide = long * mix(0.32, 0.72, form);
  const half = clamp(long * 0.03, 0.0011, 0.0026);
  const r = clamp(wide * 0.13, 0.002, 0.0045);
  const y = long * 0.97 - r * 2.6;
  const [neck, w] = [r * 2.1, wide / 2];
  const points: Flat[] = [[w * 0.92, 0], [w, long * 0.12], [w, long * 0.62], [neck, long * 0.97], [-neck, long * 0.97], [-w, long * 0.62], [-w, long * 0.12], [-w * 0.92, 0]];
  plate(piece.of("cloth"), filleted(points, wide * 0.16, make.steps(10)), [circle(0, y, r, make.rough ? 8 : Math.max(24, make.sides(64)))], half, { radius: Math.min(half * 0.75, r * 0.34), steps: make.steps(6) });
  // A second piece of the same leather is sewn on it.
  const x = w * 0.68;
  plate(piece.of("cloth"), boxLoop(-x, x, long * 0.12, long * 0.6, wide * 0.09, make.steps(8)), [], half * 1.35 + 0.0003, { radius: half * 0.4, steps: make.steps(4), tint: [0.8, 0.76, 0.74], shift: [0.03, 0.05] });
  wire(piece.of("ring"), circle(0, y, r + half * 0.35, make.rough ? 8 : Math.max(24, make.sides(64))), half * 0.75, half * 1.35, make.rough ? 4 : make.sides(20));
  piece.hole = { x: 0, y, r: r - half * 0.4, half: half * 1.35 };
  return piece;
}

type Stem = NonNullable<Piece["stem"]>;
/** A cog. On a shank it lies in the plane of the key, so the key still lies flat. */
function addCog(piece: Piece, stem: Stem, amount: number, length: number, make: Make): void {
  const teeth = make.rough ? 6 : 10;
  const r = Math.max(stem.r * mix(1.9, 2.4, amount), length * 0.05);
  const loop: Loop = filleted(Array.from({ length: teeth * 4 }, (_, i): Flat => {
    const angle = ((i + 0.5) / (teeth * 4)) * TAU;
    const reach = i % 4 < 2 ? r : r * 0.76;
    return [Math.cos(angle) * reach, stem.y + Math.sin(angle) * reach];
  }), r * 0.05, make.steps(3));
  const { hole } = piece;
  const thick = piece.stem ? (stem.half ?? Math.min(stem.r * 0.42, length * 0.02)) : hole.half + 0.0012;
  plate(piece.of("ring"), loop, piece.stem ? [] : [circle(0, stem.y, hole.r * 1.08, make.rough ? 9 : 32)], thick, { radius: thick * 0.3, steps: make.steps(4) });
  if (piece.stem) wire(piece.of("ring"), circle(0, stem.y, r * 0.52, make.rough ? 9 : make.sides(48)), r * 0.09, thick + 0.001, make.rough ? 4 : make.sides(16));
}
/** A collar with beads around the shank, or beads around the hole. */
function addBeads(piece: Piece, stem: Stem, amount: number, make: Make): void {
  const { hole } = piece;
  const skin = piece.of("ring");
  if (!piece.stem) {
    for (let i = 0; i < 6; i++) ball(skin, at(Math.cos((i / 6) * TAU) * hole.r * 1.75, hole.y + Math.sin((i / 6) * TAU) * hole.r * 1.75, 0), (hole.half + 0.0009) * 1.3, make);
    return;
  }
  const [y, out, big] = [stem.y + stem.r * 0.4, stem.r * 1.1, stem.r * mix(0.24, 0.36, amount)];
  const profile: Flat[] = [[stem.r * 0.7, -big * 1.6], [out + big * 0.3, -big * 1.4], [out + big * 0.5, -big * 0.8], [out + big * 0.1, 0], [out + big * 0.5, big * 0.8], [out + big * 0.3, big * 1.4], [stem.r * 0.7, big * 1.6]];
  skin.lathe(at(0, y, 0), at(0, 1, 0), profile, { sides: make.rough ? 7 : make.sides(56), crease: 50, ends: [false, false] });
  if (make.rough) return;
  for (let i = 0; i < 10; i++) ball(skin, at(Math.cos((i / 10) * TAU) * (out + big * 0.2), y, Math.sin((i / 10) * TAU) * (out + big * 0.2)), big * 0.72, make);
}
/** A cord is wound around it, with a loose end. */
function addCord(piece: Piece, stem: Stem, amount: number, length: number, make: Make, rng: Rng): void {
  const { hole } = piece;
  const turns = make.rough ? 2 : Math.round(mix(3, 5, amount));
  const thin = piece.stem ? clamp(stem.r * 0.24, 0.0007, 0.0014) : 0.0009;
  const path: ReturnType<typeof at>[] = [];
  const per = make.rough ? 6 : Math.max(12, make.sides(32));
  for (let i = 0; i <= turns * per; i++) {
    const [angle, t] = [(i / per) * TAU, i / (turns * per)];
    if (piece.stem) path.push(at(Math.cos(angle) * (stem.r + thin * 0.5), stem.y - stem.r * 0.9 - t * turns * thin * 1.8, Math.sin(angle) * (stem.r + thin * 0.5)));
    else {
      // Through the hole and around the end of the card.
      const around = (length - hole.y + thin * 2) / 2;
      path.push(at((t - 0.5) * hole.r * 0.9, hole.y + around - around * Math.cos(angle), Math.sin(angle) * (hole.half + thin * 1.4)));
    }
  }
  const last = path.at(-1)!;
  const away = rng.range(0.8, 1.1) * length * 0.13;
  for (let i = 1; i <= 8; i++) path.push(at(last.x + (away * i) / 8, last.y + Math.sin(i * 0.7) * away * 0.16, last.z * (1 - i / 8)));
  const tint: Tint = [0.92, 0.88, 0.8];
  piece.of("cloth").tube(path, thin, { sides: make.rough ? 4 : 10, tint: () => tint });
}

/** What a theme adds to a key: a cog on the shank, a collar of beads, a wound cord. */
export function addTheme(piece: Piece, { machinery, ornament, decay }: { machinery: number; ornament: number; decay: number }, length: number, make: Make, rng: Rng): void {
  const stem = piece.stem ?? { y: piece.hole.y, r: piece.hole.r * 1.6 };
  if (machinery > 0.1) addCog(piece, stem, machinery, length, make);
  if (ornament > 0.15) addBeads(piece, stem, ornament, make);
  if (decay > 0.15) addCord(piece, stem, decay, length, make, rng);
}
