/** The ears of an African elephant: large sheets of skin, traced from the front, with an upper edge that rolls over and a lobe that ends in a soft point. */
import type { HeadLines } from "../animal/head-lines.ts";
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Skin, Tint } from "../shape.ts";
import { elephantGrid } from "./elephant.ts";
import type { HeadFrame } from "./frame.ts";

/** Where it is hung on the skull, from the lobe up: ahead, height, to the side. */
const ROOT = [[-88, -66, 62], [-90, -24, 74], [-88, 20, 82], [-82, 62, 80], [-72, 98, 68]] as const;
/** The free edge, from the lobe up: away from the root, and height. */
const EDGE = [[-7, -164], [13, -174], [43, -164], [76, -146], [112, -123], [146, -94], [174, -58], [195, -20], [209, 19], [213, 48], [193, 80], [166, 111], [132, 138], [99, 150], [67, 148], [36, 139], [9, 128]] as const;

const along = (rows: readonly (readonly number[])[], t: number, k: number): number => {
  const at = clamp(t) * (rows.length - 1);
  const i = Math.min(Math.floor(at), rows.length - 2);
  const [a, b, c, d] = [rows[Math.max(i - 1, 0)]![k]!, rows[i]![k]!, rows[i + 1]![k]!, rows[Math.min(i + 2, rows.length - 1)]![k]!];
  const u = at - i;
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
};

/** How much of the edge rolls over there. */
const rolled = (a: number) => smooth(0.6, 0.72, a);

export interface SheetLook {
  /** 1 is the measured ear. */
  length: number;
  width: number;
  /** 0 lies on the neck and 1 stands out to the side. */
  aside: number;
  /** How wavy its free edge is. */
  wave: number;
}
export const earRoots = (frame: HeadFrame, lines: HeadLines): readonly [V3, V3] => { const { at } = elephantGrid(frame, lines); return [at(-88, 20, 78), at(-88, 20, -78)]; };

export function addElephantEars(skin: Skin, frame: HeadFrame, lines: HeadLines, { length, width, aside, wave }: SheetLook, { tint, hold, detail }: { tint: Tint; hold: (left: number) => Hold; detail: number }): void {
  const { at, axes: [fore, over, side], unit } = elephantGrid(frame, lines);
  const turn = mix(0.2, 1.45, aside);
  const [strips, steps] = [Math.max(Math.round(26 * detail), 8), Math.max(Math.round(11 * detail), 5)];
  for (const left of [1, -1]) {
    const out = fore.clone().multiplyScalar(-Math.cos(turn)).addScaledVector(side, left * Math.sin(turn));
    const front = fore.clone().multiplyScalar(Math.sin(turn)).addScaledVector(side, left * Math.cos(turn));
    /** A place on the middle of the sheet: `a` from the lobe up, `t` from the head to the free edge. */
    const place = (a: number, t: number): V3 => {
      const root = at(along(ROOT, a, 0), along(ROOT, a, 1), left * along(ROOT, a, 2));
      const [u, v] = [along(EDGE, a, 0) * length, mix(20, along(EDGE, a, 1), width)];
      const away = mix(0, u, t);
      const y = mix(along(ROOT, a, 1), v, t);
      // Hollow behind the head, and the free edge comes ahead again. Folds run out to the lower edge.
      const low = smooth(0.62, 0.2, a);
      const loose = wave * t * t * (0.35 + 0.65 * low);
      const deep = -13 * Math.sin(Math.PI * Math.min(t * 1.05, 1)) + 9 * t * t + loose * (9 * Math.sin(a * 21 + 0.6) + 4 * Math.sin(a * 43 + 2));
      return root.addScaledVector(out, away * unit).addScaledVector(over, (y - along(ROOT, a, 1)) * unit).addScaledVector(front, deep * unit);
    };
    /** The upper edge rolls over to the back. */
    const spot = (a: number, t: number): V3 => {
      const [roll, from] = [rolled(a), 0.86];
      if (roll < 0.01 || t < from) return place(a, t);
      const [base, before] = [place(a, from), place(a, from - 0.04)];
      const way = base.clone().sub(before).normalize();
      const [angle, r] = [((t - from) / (1 - from)) * 2.5 * roll, 10 * unit];
      return place(a, t).lerp(base.clone().addScaledVector(way, Math.sin(angle) * r).addScaledVector(front, (Math.cos(angle) - 1) * r), roll);
    };
    const ring = (a: number): V3[] => {
      const sheet = Array.from({ length: steps + 1 }, (_, i) => {
        const t = mix(-0.12, 1, (i / steps) ** 0.85);
        const [own, near, next] = [spot(a, t), spot(a, t + (t > 0.5 ? -0.03 : 0.03)), spot(clamp(a + (a > 0.5 ? -0.03 : 0.03)), t)];
        const normal = near.sub(own).cross(next.sub(own)).normalize();
        if (normal.dot(front) < 0 && (t < 0.86 || rolled(a) < 0.5)) normal.negate();
        if (t >= 0.86 && rolled(a) >= 0.5) { const [b, c] = [place(a, 0.82), place(a, 0.86)]; const way = c.sub(b).normalize(); const angle = ((t - 0.86) / 0.14) * 2.5 * rolled(a); normal.copy(front).multiplyScalar(Math.cos(angle)).addScaledVector(way, Math.sin(angle)); }
        // Thick where it leaves the head, and a thin soft edge.
        const thick = (mix(15, 3.4, smooth(-0.1, 0.42, t)) - 1.4 * smooth(0.8, 1, t)) * unit * mix(0.35, 1, smooth(0, 0.08, Math.min(a, 1 - a)));
        return { own, by: normal.multiplyScalar(thick / 2) };
      });
      const faces = [...sheet.map(({ own, by }) => own.clone().add(by)), ...sheet.toReversed().map(({ own, by }) => own.clone().sub(by))];
      return left > 0 ? faces : faces.toReversed();
    };
    skin.follow = () => hold(left);
    skin.loft(Array.from({ length: strips + 1 }, (_, i) => ring(i / strips)), { crease: 70, tint: () => tint });
  }
}
