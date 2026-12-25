/** Scraps of the old veil on a cap: low, broken cushions that follow the skin. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Rng } from "../../../kit/rng.ts";
import { type Cap, clamp, mix, shade, smooth } from "./form.ts";
import { addSheet, type Corner } from "./sheet.ts";

export interface WartSettings {
  count: number;
  /** Width and height, as parts of the usual ones. */
  size: number;
  height: number;
  tint: Tint;
}

export function addWarts(skin: Skin, cap: Cap, place: MATHS.Matrix4, { count, size, height, tint }: WartSettings, budget: number, rng: Rng): void {
  const wanted = Math.round(Math.min(count, budget / 36));
  if (wanted < 1) return;
  const each = budget / wanted;
  const most = Math.round(clamp(Math.sqrt(each) * 1.9, 6, 24));
  const rows = Math.round(clamp(each / (most * 2), 2, 6));
  // The usual distance between two of them on the skin.
  const share = 0.93;
  const step = Math.sqrt((Math.PI * (share * cap.length) ** 2 * 0.72) / Math.max(count, 5));
  const turn = rng.range(0, 6.28);
  const spots = Array.from({ length: wanted }, (_, i) => {
    const own = rng.fork(`wart ${i}`);
    const t = ((i + 0.35) / wanted) ** 0.54;
    const angle = turn + i * 2.39996 + own.range(-0.16, 0.16);
    const sigma = clamp(t * share + own.range(-0.022, 0.022), 0.01, 0.95);
    const s = cap.along(sigma, angle);
    return { own, angle, sigma, s, x: Math.cos(angle) * s * cap.length, y: Math.sin(angle) * s * cap.length };
  });
  for (const spot of spots) {
    const { own, angle, sigma, s, x, y } = spot;
    if (cap.wound(angle) > 0.05 && sigma > 0.55) continue;
    const squeeze = clamp(cap.reachAt(s, 0) / Math.max(s * cap.length, 1e-6), 0.25, 1);
    const near = spots.reduce((least, other) => (other === spot ? least : Math.min(least, Math.hypot(other.x - x, other.y - y))), Infinity) * squeeze;
    const small = mix(1.12, 0.6, smooth(0.35, 1, sigma)) * own.range(0.72, 1.12);
    const wide = Math.min(step * 0.44 * size * small, cap.radius * 0.24, near * 0.41);
    if (wide < 0.0005) continue;
    const sides = Math.round(Math.min(most, Math.max(wide * 12000, 6)));
    const tall = wide * height * own.range(0.75, 1.2) * mix(1, 0.62, sigma);
    // On a round skin the same angle is a shorter way than it looks from the top.
    const narrow = Math.max(squeeze, 0.25);
    const [a, b, long] = [own.range(0, 6.28), own.range(0, 6.28), own.range(-0.16, 0.16)];
    const outline = (angle: number) => 1 + 0.13 * Math.sin(angle * 2 + a) + 0.09 * Math.sin(angle * 3 + b) + 0.035 * Math.sin(angle * 5 + a * 2);
    const uvAt = (u: number, v: number, up: number): [number, number] => [x + u + up * 0.3, y + v + up * 0.3];
    const sunk = Math.max(Math.min(wide * 0.35, cap.thick(s) * 0.6), wide * 0.1);
    const tone = own.range(0.93, 1.03);
    const rings: Corner[][] = [];
    for (let r = 0; r <= rows + 1; r++) {
      const out = r > rows ? 1.1 : Math.sin((r / rows) * Math.PI * 0.5) ** 0.95;
      rings.push(Array.from({ length: sides }, (_, k) => {
        const around = (k / sides) * Math.PI * 2;
        const reach = wide * out * outline(around);
        const [u, v] = [Math.cos(around) * reach * (1 + long), (Math.sin(around) * reach * (1 - long)) / narrow];
        const [px, py] = [x + u * Math.cos(angle) - v * Math.sin(angle), y + u * Math.sin(angle) + v * Math.cos(angle)];
        const rough = 1 + 0.16 * out * Math.sin(around * 2 + b);
        const up = r > rows ? -sunk : tall * (Math.max(1 - out ** 2.1, 0) ** 0.72 * rough * (1 + 0.1 * Math.sin(u * 5.2 / wide + a) * Math.sin(v * 4.4 / wide + b)) + 0.03);
        const far = Math.hypot(px, py) / cap.length;
        return { at: cap.at(Math.min(far, 0.995), Math.atan2(py, px), -up).applyMatrix4(place), uv: uvAt(u, v, up), tint: shade(tint, tone * (r >= rows ? 0.86 : 1)) };
      }));
    }
    addSheet(skin, rings);
  }
}
