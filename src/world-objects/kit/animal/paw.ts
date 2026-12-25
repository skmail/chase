/** The paw of dog, cat, wolf, fox, bear and lion: four toes with knuckles that stand on pads, a palm behind them, and claws. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { clamp, mix, smooth, type V3, vec } from "./skin.ts";
import type { Animal, Leg } from "./species.ts";

/** Middle toes reach further than the outer ones, and all of them spread a little to the front. */
const TOES = [
  { across: 0.7, reach: 0.8, spread: 0.2, size: 0.92 },
  { across: 0.255, reach: 1, spread: 0.05, size: 1 },
  { across: -0.255, reach: 0.985, spread: -0.05, size: 1 },
  { across: -0.7, reach: 0.78, spread: -0.2, size: 0.92 },
] as const;

export interface PawLook {
  detail: number;
  exaggeration: number;
  claws: Skin;
  /** The colour of the coat there. */
  fur: Tint;
  claw: Tint;
}

export function addPaw(coat: Skin, { coronet, tip, isFront, shape: { foot } }: Leg, { build, scale }: Animal, { detail, exaggeration, claws, fur, claw }: PawLook, rng: Rng): void {
  const thick = build.legThickness * (1 + exaggeration * 0.3);
  const big = thick * build.footSize * thick ** -0.25 * scale;
  const [fore, up] = [vec(Math.cos(tip), Math.sin(tip)), vec(-Math.sin(tip), Math.cos(tip))];
  const [, sole] = foot.toe;
  const wide = Math.max(...foot.rows.map(([, , , half]) => half)) * big * (isFront ? 1 : 0.92);
  // `toe` is its real length, also of a large paw, because the foot rolls over that point. The claws reach to it, and the pads end before it.
  const long = foot.toe[0] * 0.88 * scale;
  const floor = sole * scale;
  // The height of the foot goes with its size, and it still stands on the ground.
  const high = foot.rows[0]![0] * scale * mix(1, big / scale, 0.7) - floor;
  const place = (x: number, y: number, z: number): V3 => coronet.clone().addScaledVector(fore, x).addScaledVector(up, floor + y).add(vec(0, 0, z));
  const sides = Math.max(Math.round(20 * detail), 6);
  const dark: Tint = [fur[0] * 0.62, fur[1] * 0.58, fur[2] * 0.55];
  const shade = (p: Readonly<V3>): Tint => {
    const t = clamp((p.clone().sub(coronet).dot(up) - floor) / (high * 0.3));
    return [mix(dark[0], fur[0], t), mix(dark[1], fur[1], t), mix(dark[2], fur[2], t)];
  };
  // The palm: from the end of the leg down to its large pad, wide and flat.
  const rows = foot.rows;
  const steps = detail < 0.35 ? [0, 2, rows.length - 1] : rows.map((_, i) => i);
  coat.loft(steps.map((i) => {
    const [y, toe, heel, half] = rows[i]!;
    return Array.from({ length: sides }, (_, j) => {
      const angle = (j / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      return place((c > 0 ? toe : heel) * c * big, i === rows.length - 1 ? 0.0055 * scale : y * scale - floor, s * half * big * (isFront ? 1 : 0.92));
    });
  }), { crease: 80, tint: shade });
  const bends = Math.max(Math.round(14 * detail), 5);
  for (const [n, { across, reach, spread, size }] of TOES.entries()) {
    const own = rng.fork(`toe ${n}`);
    const width = wide * 0.31 * size * own.range(0.97, 1.03);
    const end = long * reach;
    const start = long * (0.01 + n * 0.022);
    // Out of the palm, up over the knuckle, and down to the ground: high at a third of the way, and round in front.
    const lineOf = (t: number): readonly [number, number, number] => {
      const x = mix(start, end - width * 0.42, t);
      return [x, 0, across * wide * mix(0.72, 1, smooth(0, 0.6, t)) + spread * (x - start) * 0.6];
    };
    const crown = (t: number) => high * size * (0.7 + 0.24 * Math.sin(Math.PI * clamp(t * 1.15 + 0.12)) - 0.24 * smooth(0.5, 1, t));
    const rings = Array.from({ length: bends + 1 }, (_, i) => {
      const t = i / bends;
      // The last part closes like the end of a finger.
      const round = Math.sqrt(1 - clamp((t - 0.72) / 0.29) ** 2);
      const [x, , z] = lineOf(t);
      const half = width * (0.86 + 0.14 * Math.sin(Math.PI * t)) * mix(0.3, 1, round);
      const top = crown(t) * mix(0.55, 1, round);
      // Neighbours do not share one plane on the ground.
      const low = (n % 2 === 0 ? 0.001 : 0.003) * scale + (1 - round) * high * 0.12;
      return Array.from({ length: sides }, (_, j) => {
        const angle = (j / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const y = (top + low) / 2 + ((top - low) / 2) * (s < 0 ? -(Math.abs(s) ** 0.7) : s);
        return place(x, y, z - c * half);
      });
    });
    coat.loft(rings, { crease: 80, tint: shade });
    if (detail < 0.35) continue;
    const [x, , z] = lineOf(1);
    const nail = width * 0.27;
    const ahead = width * own.range(0.42, 0.6);
    const path = [-0.8, 0, 0.35, 0.7, 1].map((t) => place(x + width * 0.12 + ahead * t, high * 0.4 - high * 0.27 * Math.max(t, 0) ** 1.7, z + spread * ahead * t * 0.6));
    claws.tube(path, (t) => nail * (1 - 0.82 * t ** 1.8), { sides: Math.max(Math.round(10 * detail), 5), tint: () => claw });
  }
}
