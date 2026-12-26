import type { Rng } from "../../../kit/rng.ts";
import { bowLoop } from "./bow.ts";
import { at, circle, clamp, filleted, type Flat, inset, type Make, mix, type Piece, plate } from "./forms.ts";
import type { KeyLook } from "./look.ts";

/** The blade: milled grooves along both sides, and valleys that lift the pins of the lock. */
function addBlade(piece: Piece, look: KeyLook, { wide, thick, top }: { wide: number; thick: number; top: number }, make: Make, rng: Rng): void {
  const pins = Math.max(2, Math.round(look.teeth) + 2);
  const tip = wide * 0.55;
  const [low, high] = [tip * 1.1, top - wide * 0.55];
  const pitch = (high - low) / pins;
  const start = rng.int(0, 7);
  const valley = Array.from({ length: pins }, (_, i) => ({ y: low + pitch * (i + 0.5), deep: wide * 0.46 * clamp(look.cuts, 0.05, 1) * [0.95, 0.35, 0.75, 0.2, 1, 0.55, 0.3, 0.85][(i + start) % 8]! * rng.range(0.85, 1.1) }));
  const lost = (y: number) => valley.reduce((most, { y: at, deep }) => Math.max(most, deep - Math.max(Math.abs(y - at) - pitch * 0.05, 0) * 0.95), 0);
  const smooth = (y: number) => [-1.5, -0.75, 0, 0.75, 1.5].reduce((sum, k) => sum + lost(y + k * pitch * 0.07), 0) / 5;
  const count = make.rough ? pins * 3 + 2 : Math.max(pins * 9, make.sides(120));
  const from = top + wide * 0.4;
  const [cut, slope] = [thick * 0.22, thick * 0.3];
  const rings = Array.from({ length: count + 1 }, (_, i) => {
    const y = mix(from, 0.0002, i / count);
    const near = clamp(1 - y / tip, 0, 1);
    // The grooves run out at the tip, so its end is flat.
    const deep = thick * 0.42 * clamp((y - 0.0002) / (tip * 0.35), 0, 1);
    const point = wide * (0.42 * near + 0.05 * near ** 6);
    const right = Math.max(wide / 2 - Math.max(y < top ? smooth(y) : 0, point), -wide * 0.3 + wide * 0.36 * (1 - near));
    const left = -(look.isDouble ? right : wide / 2 - point * 0.9);
    const inside = (x: number) => clamp(x, left + cut * 1.1, right - cut * 1.1);
    const front = [wide * 0.12, wide * 0.02 - slope, -wide * 0.1, -wide * 0.1 - slope].map(inside);
    const back = [-wide * 0.36, -wide * 0.36 + slope, -wide * 0.2, -wide * 0.2 + slope].map(inside);
    const flat = (x: number, z: number) => at(x, y, z);
    // The front groove is wide, the one at the back lies nearer to the spine.
    return [
      flat(right, cut - thick), flat(right, thick - cut), flat(right - cut, thick),
      flat(front[0]!, thick), flat(front[1]!, thick - deep), flat(front[2]!, thick - deep), flat(front[3]!, thick),
      flat(left + cut, thick), flat(left, thick - cut), flat(left, cut - thick), flat(left + cut, -thick),
      flat(back[0]!, -thick), flat(back[1]!, deep - thick), flat(back[2]!, deep - thick), flat(back[3]!, -thick), flat(right - cut, -thick),
    ];
  });
  piece.of("metal").loft(rings, { crease: 34, ends: [false, true], tint: () => piece.tint, shift: piece.shift });
}

/** A key of a door or a padlock: a stamped head with a hole, a shoulder and a blade. */
export function addCut(piece: Piece, look: KeyLook, make: Make, rng: Rng): void {
  const { bow, length } = look;
  const wide = clamp(look.bitWide * 0.7, bow.size * 0.2, bow.size * bow.wide * 0.6);
  const thick = clamp(look.shank * 0.34, 0.0009, 0.002);
  const top = length - bow.size;
  const middle = top + bow.size / 2;
  const count = make.rough ? (make.many ? 14 : 20) : Math.max(64, make.sides(144));
  const head = bowLoop({ ...bow, lobes: bow.lobes * 0.6 }, count).map(([x, y]): Flat => [x, y + middle]);
  const half = thick * (look.plasticHead ? 1.7 : 1) + 0.0011;
  const role = look.plasticHead ? "plastic" : "metal";
  const r = clamp(bow.size * mix(0.1, 0.17, bow.pierced), 0.0017, bow.size * bow.wide * 0.2);
  const y = length - r - bow.size * 0.13;
  const hole = circle(0, y, r, make.rough ? 9 : Math.max(24, make.sides(64)));
  const tint = look.plasticHead ? ([1, 1, 1] as const) : piece.tint;
  // The edge of the hole and the edge of the head need room beside each other.
  const room = Math.min(bow.size * 0.13, (bow.size * bow.wide) / 2 - r) * 0.22 * (1 - bow.lobes * 0.5);
  const edge = { radius: Math.min(half * (look.plasticHead ? 0.7 : 0.42), room), steps: make.steps(8), tint, shift: piece.shift };
  plate(piece.of(role), head, [hole], half, edge);
  if (!make.rough) {
    // The stamped field in the middle of the head stands out a little and has the same outline.
    const border = bow.size * 0.085;
    const low = middle - bow.size * 0.36;
    const field = inset(head, border).map(([x, fy]): Flat => [x, clamp(fy, low, y - r - border * 0.7)]);
    const [x0, x1] = [Math.min(...field.map(([x]) => x)) * 0.86, Math.max(...field.map(([x]) => x)) * 0.86];
    const [y0, y1] = [low + bow.size * 0.06, y - r - border * 0.8];
    if (y1 - y0 > bow.size * 0.12) plate(piece.of(role), filleted([[x1, y0], [x1 * 0.86, y1], [x0 * 0.86, y1], [x0, y0]], bow.size * 0.13, make.steps(8)), [], half + Math.max(half * 0.2, 0.0004), { ...edge, radius: Math.max(half * 0.2, 0.0004) });
  }
  // The shoulder stops the key in the lock.
  const stop = wide * 0.72;
  const neck = filleted([[stop, top - wide * 0.3], [stop * 1.15, top + bow.size * 0.2], [-stop * 1.15, top + bow.size * 0.2], [-stop, top - wide * 0.3]], wide * 0.16, make.steps(5));
  plate(piece.of("metal"), neck, [], thick + 0.0005, { radius: Math.min(thick * 0.35, wide * 0.06), steps: make.steps(4), tint: piece.tint, shift: piece.shift });
  addBlade(piece, look, { wide, thick, top: top - wide * 0.3 }, make, rng.fork("blade"));
  piece.hole = { x: 0, y, r, half };
  piece.stem = { y: top - wide * 0.12, r: wide * 0.8, half: half + Math.max(half * 0.2, 0.0004) + 0.0007 };
}
