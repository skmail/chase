/** Large round ears: white outside, dark inside, with pale hair that grows from the edges. */
import { addFoldedEars, type Animal, lit, mix, smooth, tilt, tress } from "../../../kit/animal.ts";
import { blend } from "./coat.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export function addEars({ coat, hair }: { coat: Skin; hair: Skin }, zebra: Animal, length: number, white: Tint, black: Tint, { detail, strands, rng }: { detail: number; strands: boolean; rng: Rng }): void {
  const size = zebra.scale * zebra.build.headSize;
  const paint = (t: number, a: number, isInner: boolean): Tint => {
    const edge = smooth(0.84, 0.97, Math.abs(a)) * smooth(0.15, 0.4, t);
    if (isInner) return blend(lit(white, mix(0.42, 0.95, Math.max(smooth(0.25, 0.75, Math.abs(a)), smooth(0.55, 0.95, t)))), black, Math.max(edge, 0.85 * smooth(0.93, 0.99, t)));
    return blend(lit(white, 0.95), black, Math.max(smooth(0.6, 0.68, t) * smooth(0.97, 0.92, t), 0.9 * smooth(0.18, 0.22, t) * smooth(0.36, 0.32, t), edge));
  };
  const leaves = addFoldedEars(coat, zebra, { length, width: 0.034 + length * 0.028, hang: 0, round: 0.92, fur: lit(white, 0.95), inside: lit(white, 0.3), paint }, Math.min(detail * 1.4, 2), rng);
  // White, with a black band under the pale tip on the back, a thin black edge, and darkness deep in the shell.
  const count = Math.round((strands ? 46 : 12) * Math.min(detail, 1.2));
  for (const { left, place, face } of leaves) {
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`hair ${left} ${i}`);
      const from = mix(0.05, 0.8, (i * 0.618) % 1);
      const edge = (i % 2 === 0 ? 1 : -1) * own.range(0.72, 0.93);
      const reach = own.range(0.14, 0.22);
      const path = [0, 1, 2, 3].map((k) => place(Math.min(from + (reach * k) / 3, 0.96), edge * (1 - 0.24 * k * own.range(0.8, 1.1)), (0.0008 + 0.0022 * k + (i % 5) * 0.0005) * size));
      const tint = lit(white, own.range(0.75, 0.95));
      tress(hair, path, path.map((_, k) => face(from + (reach * k) / 3)), { width: Math.max(0.026 * size, 0.024), thick: 0.005 * size, roll: tilt(i), tint, strands, sparse: { point: 0.6, root: lit(white, 0.7) } }, own);
    }
  }
}
