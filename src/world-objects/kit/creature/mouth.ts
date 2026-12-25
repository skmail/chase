/** The line between two lips. */
import type { Clay, Slice } from "../clay.ts";
import type { V3 } from "../animal/skin.ts";
import type { HeadFrame } from "./frame.ts";

/** A groove along a line on the skin, `size` centimetres deep. It gets shallower at its last point. */
export function addGroove(clay: Clay, { ahead, cm }: Pick<HeadFrame, "ahead" | "cm">, line: readonly V3[], size: number, melt = 0.16): void {
  const slices = line.map((at, i): Slice => {
    const way = line[Math.min(i + 1, line.length - 1)]!.clone().sub(line[Math.max(i - 1, 0)]!).normalize();
    const up = ahead.clone().addScaledVector(way, -ahead.dot(way)).normalize();
    // Thinner than this, its two walls would flicker.
    const thin = Math.max(size * (i === line.length - 1 ? 0.7 : 1) * cm, 0.00022);
    return { at, up, side: way.clone().cross(up), over: thin * 1.1, under: thin * 1.1, half: thin };
  });
  clay.run(slices, { cut: true, melt: melt * cm });
}
