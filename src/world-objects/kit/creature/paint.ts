/** Colours of a creature, and the drawings of its bare nose and of its iris. */
import { Color } from "../../maths/index.ts";
import type { Pixel } from "../draw.ts";
import type { Tint } from "../shape.ts";
import { mix } from "../animal/skin.ts";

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
export const nosePixel: Pixel = (x, y, noise, [r, g, b]) => {
  const tone = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 2 });
  const light = 0.98 + tone * 0.07 + grain * 0.04;
  return [r * light, g * light, b * light, 0.5 + grain * 0.12];
};

/** The iris: fine threads that run out from the pupil. The tile is one ball, seen from the front. */
export const irisPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const [dx, dy] = [x / 512 - 1, y / 512 - 1];
  const far = Math.hypot(dx, dy);
  const turn = ((Math.atan2(dy, dx) / Math.PI + 1) / 2) * 1024;
  const thread = noise.fbm(turn, far * 160, { across: 90, up: 5, octaves: 3 });
  // The corners of the tile are never seen, and are plain, so the tile has no seam.
  const own = thread * Math.min(Math.max((0.97 - far) * 12, 0), 1);
  const light = 0.98 + own * 0.34;
  return [r * light, g * light, b * light, 0.5 + own * 0.1];
};
