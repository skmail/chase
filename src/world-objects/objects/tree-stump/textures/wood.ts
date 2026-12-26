import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, hypot, noise, num, when } from "../../../kit/drawing.ts";

/** Year rings around the middle of the tile. Wide rings are pale spring wood, and each ends in a thin darker line. */
const ringPixel = drawing(({ x, y, base, setting }) => {
  const [dx, dy] = [x.minus(512), y.minus(512)];
  const away = hypot(dx, dy);
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const drift = noise.fbm(x.plus(400), y.plus(90), { across: 3, up: 3, octaves: 2 });
  const line = away.plus(bend.times(13)).over(512).times(setting("rings")).plus(drift.times(1.4));
  const ring = line.minus(line.floor());
  const late = ring.minus(0.5).over(0.5).max(0).pow(2).times(when(ring.above(0.94), num(1).minus(ring).over(0.06), 1));
  const good = line.floor().times(2.4).sin().times(0.5).plus(0.5);
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const patch = noise.fbm(x.plus(700), y.plus(300), { across: 4, up: 4, octaves: 4 });
  const saw = noise.fbm(x.plus(y.times(0.35)), y, { across: 5, up: 110, octaves: 2 });
  const heart = num(1).minus(away.plus(bend.times(50)).minus(210).over(110).clamp());
  const light = num(1.03).minus(late.times(good.times(0.13).plus(0.17))).minus(good.times(0.05)).plus(grain.times(0.06)).plus(patch.times(0.12)).plus(saw.times(0.018)).minus(heart.times(0.1));
  return [base[0].times(light).times(heart.times(0.02).plus(1)), base[1].times(light).times(num(1).minus(heart.times(0.03))), base[2].times(light).times(num(1).minus(heart.times(0.1))), late.times(0.3).plus(0.45).plus(grain.times(0.14)).plus(saw.times(0.04)).plus(patch.times(0.12))];
});

/** Wood that split along the grain: long soft fibres. */
const fibrePixel = drawing(({ x, y, base }) => {
  const bend = noise.fbm(x, y, { across: 4, up: 2, octaves: 3 });
  const strand = noise.fbm(x.plus(bend.times(40)), y, { across: 46, up: 3, octaves: 3 });
  const fine = noise.fbm(x.plus(bend.times(40)), y, { across: 128, up: 10, octaves: 3 });
  const patch = noise.fbm(x.plus(510), y.plus(200), { across: 4, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 90, octaves: 3 });
  const light = strand.times(0.14).plus(1).plus(fine.times(0.08)).plus(patch.times(0.16)).plus(grain.times(0.05));
  return [base[0].times(light), base[1].times(light).times(num(1).minus(patch.times(0.02))), base[2].times(light).times(num(1).minus(patch.times(0.05))), strand.times(0.42).plus(0.5).plus(fine.times(0.18)).plus(patch.times(0.1)).plus(grain.times(0.05))];
});

/** Rings about a centimetre wide, whatever the size of the tile. */
export const cutTexture = (metres: number): TextureSpec => ({
  metres, reliefDepth: 0.0022, pixel: ringPixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.4 }, vars: { rings: Math.min(15 + Math.round(metres * 17), 42) },
});
export const fibreTexture: TextureSpec = { metres: 0.5, reliefDepth: 0.005, pixel: fibrePixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.5 } };
