/** Colours of a creature, and the drawings of its bare nose and of its iris. */
import { Color } from "../../maths/index.ts";
import type { Tint } from "../shape.ts";
import { mix } from "../animal/skin.ts";
import { drawing, hypot, noise, num } from "../drawing.ts";

/** The surface is nearly white, so white marks lie on any coat. */
export const LIGHT = "#e4e4e4";
/** The tint that makes a surface of the colour `surface` look like `wanted`. */
export function against(wanted: string, surface = LIGHT): Tint {
  const [a, b] = [new Color(wanted), new Color(surface)];
  return [a.r / b.r, a.g / b.g, a.b / b.b];
}
export const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** 1 at 0, and falls softly to 0 beyond `wide`. */
export const bump = (value: number, wide: number): number => Math.exp(-((value / wide) ** 2));

/** Fine round grains, as on the pad of a finger. */
export const nosePixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 2 });
  const light = tone.times(0.07).plus(0.98).plus(grain.times(0.04));
  return [r.times(light), g.times(light), b.times(light), grain.times(0.12).plus(0.5)];
});

/** The iris: fine threads that run out from the pupil. The tile is one ball, seen from the front. */
export const irisPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const [dx, dy] = [x.over(512).minus(1), y.over(512).minus(1)];
  const far = hypot(dx, dy);
  const turn = dy.atan2(dx).over(Math.PI).plus(1).over(2).times(1024);
  const thread = noise.fbm(turn, far.times(160), { across: 90, up: 5, octaves: 3 });
  // The corners of the tile are never seen, and are plain, so the tile has no seam.
  const own = thread.times(num(0.97).minus(far).times(12).clamp());
  const light = own.times(0.34).plus(0.98);
  return [r.times(light), g.times(light), b.times(light), own.times(0.1).plus(0.5)];
});
