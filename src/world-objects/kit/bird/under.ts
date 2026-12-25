/** The outline of the folded wing on the side of the body: the feathers of the body end a little inside it. */
import { clamp, mix, vec } from "../animal/skin.ts";
import type { Bird } from "./species.ts";
import { type WingAt, wingFront } from "./wing.ts";

export interface OnWing {
  /** How far inside the outline of the folded wing, in parts of the height. Below 0 is outside. */
  depth: number;
  edge: "front" | "low" | "back" | "top";
}
/** Where a place on the side of the body is against the folded wing. */
export function underWing(bird: Bird, wing: WingAt): (x: number, y: number) => OnWing {
  const { scale, species: { wing: { flight } } } = bird;
  const pose = wing(0);
  const steps = 8;
  const line = (ahead: (a: number) => number) => Array.from({ length: steps + 1 }, (_, i) => {
    const { at, turn } = pose.frame(i / steps);
    return at.clone().add(vec(ahead(i / steps) * scale, 0).applyQuaternion(turn)).divideScalar(scale);
  });
  const outline = [...line((a) => -wingFront(a)), ...line((a) => mix(flight[0], flight[1], a)).reverse()];
  return (x, y) => {
    let [best, at, isIn] = [Infinity, 0, false];
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-9));
      const far = Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
      if (far < best) [best, at] = [far, i];
      if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / dy) * dx) isIn = !isIn;
    });
    return { depth: isIn ? best : -best, edge: at < steps ? "front" : at === steps ? "low" : at <= steps * 2 ? "back" : "top" };
  };
}
