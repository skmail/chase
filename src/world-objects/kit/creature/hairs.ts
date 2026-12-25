/** Single hairs: whiskers, and the pale hair in open ears. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { clamp, mix, type V3, vec } from "../animal/skin.ts";
import type { Ear } from "./ears.ts";
import type { HeadFrame } from "./frame.ts";

/** Each hair turns its three sides another way, so no two of them that cross share a plane. */
const anyWay = (rng: Rng): V3 => vec(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();

/** One whisker, `long` and `thick` in metres. It hangs down by `fall` of its length. */
export function addWhisker(skin: Skin, rng: Rng, { root, way, over, tint = [1.05, 1.03, 1] }: { root: V3; way: V3; over: V3; tint?: Tint }, [long, thick, fall]: readonly [number, number, number]): void {
  const path = Array.from({ length: 9 }, (_, i) => root.clone().addScaledVector(way, (i / 8) * long).addScaledVector(over, -fall * long * (i / 8) ** 2));
  skin.tube(path, (t) => thick * (1 - 0.8 * t), { sides: 3, up: anyWay(rng), ends: [false, false], tint: () => tint });
}

/** Pale single hairs that sweep from the inner edge over the opening of the ear, and a tuft on its tip for long-haired cats. */
export function addEarHair(hair: Skin, ears: readonly Ear[], frame: HeadFrame, tint: Tint, { amount, tuft, tips, unit = 1, apart = 0, detail, strands }: { amount: number; tuft: number; tips: Tint; unit?: number; /** Hairs of a large ear that come nearer to another one than this are left out, in parts of their thickness. */ apart?: number; detail: number; strands: boolean }, rng: Rng): void {
  if (detail < 0.5 || !strands) return;
  const { cm } = frame;
  // Fewer in a small ear, or they would lie closer together than a picture can tell apart.
  const count = Math.round(42 * Math.min(cm / 0.0085, 1) * unit);
  const line = [0, 0.25, 0.5, 0.75, 1];
  for (const { left, at } of ears) {
    const grown: V3[] = [];
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`ear ${left} ${i}`);
      const start = 0.02 + 0.62 * ((i * 0.618) % 1);
      // Most grow at the inner edge, some at the outer one. Neighbours go nearly the same way, so they lie beside each other.
      const isOuter = i % 4 === 3;
      const [from, to] = isOuter ? [0.8, 0.5 + 0.1 * Math.sin(start * 20)] : [-0.9 + 0.3 * start, (0.1 + 0.22 * Math.sin(start * 17 + left)) * mix(0.8, 1.2, amount)];
      const [rise, high] = [0.3 + 0.04 * Math.sin(start * 9), (isOuter ? 0.35 : 0.65) * (1 - 0.6 * start) + own.range(-0.04, 0.04)];
      const light = own.range(0.85, 1.05);
      const path = line.map((s) => at(clamp(start + rise * s ** 0.8, 0, 0.96), mix(from, to, s), 0.1 + high * Math.sin(s * 1.9)));
      if (apart > 0) {
        // Two hairs can cross between the points of their lines, so the places between them count too.
        const own = path.slice(1).flatMap((to, k) => [0, 0.2, 0.4, 0.6, 0.8].map((t) => path[k]!.clone().lerp(to, t)));
        if (own.some((point) => grown.some((other) => other.distanceTo(point) < apart * 0.016 * unit * cm))) continue;
        grown.push(...own);
      }
      hair.tube(path, (t) => 0.016 * unit * cm * (1 - 0.85 * t), { sides: 3, up: anyWay(own), ends: [false, false], tint: () => [tint[0] * light, tint[1] * light, tint[2] * light] });
    }
    for (let i = 0; i < Math.round(tuft * 16); i++) {
      const own = rng.fork(`tuft ${left} ${i}`);
      const root = at(0.9, own.range(-0.6, 0.6), 0.03);
      const way = at(1, 0, 0).sub(at(0.7, 0, 0)).normalize().addScaledVector(frame.ahead, own.range(-0.25, 0.1)).addScaledVector(frame.side, own.range(-0.15, 0.15));
      hair.tube(line.map((s) => root.clone().addScaledVector(way, s * tuft * own.range(1.3, 1.5) * cm)), (t) => 0.025 * cm * (1 - 0.9 * t), { sides: 3, up: anyWay(own), ends: [false, false], tint: () => tips });
    }
  }
}
