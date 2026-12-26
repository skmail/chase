/** The large ears of a deer: a broad leaf that is rolled at its root, dark at the edge, with long pale hair in it. */
import { type Animal, clamp, lit, mix, smooth, tress, type V3 } from "../../../kit/animal.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { blend } from "./coat.ts";

export interface EarLook {
  /** In heights of the withers. */
  length: number;
  fur: Tint;
  inside: Tint;
  edge: Tint;
  detail: number;
  strands: boolean;
  /** The size of the drawing of the hair. */
  drawn: number;
}
/** Half its width from the root to the tip, against the widest place. Traced from the front. */
const LEAF = [0.4, 0.62, 0.82, 0.95, 1, 0.99, 0.94, 0.84, 0.69, 0.47, 0.06] as const;
const leafAt = (t: number) => {
  const at = clamp(t) * (LEAF.length - 1);
  const i = Math.min(Math.floor(at), LEAF.length - 2);
  return mix(LEAF[i]!, LEAF[i + 1]!, at - i);
};
/** Half the angle of the roll. */
const spanAt = (t: number) => mix(mix(2.1, 0.75, smooth(0, 0.5, t)), 0.12, smooth(0.8, 1, t));

export function addDeerEars({ coat, hair }: { coat: Skin; hair: Skin }, { species: { ear }, spine, scale, build, headKey }: Animal, { length, fur, inside, edge, detail, strands, drawn }: EarLook, rng: Rng): void {
  const [rows, columns] = [Math.max(Math.round(26 * detail), 7), Math.max(Math.round(17 * detail), 5)];
  const size = build.headSize * scale;
  const key = headKey(ear.at);
  const nose = spine.at(headKey(0.6), Math.PI).sub(spine.at(headKey(0.1), Math.PI)).normalize();
  const [long, widest] = [length * size, (0.014 + length * 0.185) * size];
  for (const left of [1, -1]) {
    const own = rng.fork(`ear ${left}`);
    const side = spine.section(key).side.clone().multiplyScalar(left);
    const up = side.clone().multiplyScalar(left).cross(nose).normalize();
    const along = up.clone().addScaledVector(nose, ear.lean + own.range(-0.08, 0.08)).addScaledVector(side, ear.aside + own.range(-0.08, 0.08)).normalize();
    const open = nose.clone().addScaledVector(side, ear.open).addScaledVector(up, 0.25);
    open.addScaledVector(along, -open.dot(along)).normalize();
    const wide = open.clone().cross(along);
    const root = spine.at(key, Math.PI - left * ear.turn, -0.014 * size);
    const thick = (columns < 9 ? 0.012 : 0.0045) * size;
    // At the root the leaf is a tube that is open in front, and towards the tip it is flat.
    const place = (t: number, a: number, lift: number): V3 => {
      const half = leafAt(t) * widest;
      const span = spanAt(t);
      const r = half / Math.max(Math.sin(Math.min(span, Math.PI / 2)), 0.1);
      const turn = a * span;
      return root.clone().addScaledVector(along, t * long).addScaledVector(open, t * t * 0.1 * long + (r - lift) * (1 - Math.cos(turn)) - half * 0.55 + lift).addScaledVector(wide, (r - lift) * Math.sin(turn));
    };
    const inward = (t: number, a: number) => open.clone().multiplyScalar(Math.cos(a * spanAt(t))).addScaledVector(wide, -Math.sin(a * spanAt(t)));
    const tintOf = new Map<V3, Tint>();
    const rings = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows;
      const outside = Array.from({ length: columns }, (_, c) => {
        const a = -1 + (2 * c) / (columns - 1);
        const p = place(t, a, 0);
        tintOf.set(p, blend(fur, edge, 0.8 * Math.max(smooth(0.7, 1, Math.abs(a)), smooth(0.7, 1, t))));
        return p;
      });
      const within = Array.from({ length: columns - 1 }, (_, c) => {
        const a = 1 - (2 * (c + 0.5)) / (columns - 1);
        const p = place(t, a * 0.97, thick * (1 - 0.7 * t));
        // Dark skin shows in the depth and near the edge, and pale hair lies over the rest.
        const rim = Math.max(smooth(0.74, 0.97, Math.abs(a)), smooth(0.78, 0.97, t));
        tintOf.set(p, blend(lit(inside, mix(0.4, 0.82, smooth(0.05, 0.4, t))), edge, 0.85 * rim));
        return p;
      });
      return [...outside, ...within];
    });
    coat.loft(rings, { crease: 70, ends: [false, true], tint: (p) => tintOf.get(p as V3) ?? fur });
    if (detail < 0.5 || long < 0.09) continue;
    // Tresses begin at the front edges and in the depth, and lie towards the tip.
    const count = Math.round(54 * detail);
    for (let i = 0; i < count; i++) {
      const at = own.fork(`hair ${i}`);
      const from = ((i * 0.618) % 1) * 1.44 - 0.72;
      const start = 0.14 + 0.54 * (((i * 7) % count) / count);
      const reach = at.range(0.18, 0.36);
      const steps = [0, 0.25, 0.5, 0.75, 1];
      const [far, across] = [(s: number) => start + reach * s, (s: number) => from * (1 - 0.35 * s)];
      const path = steps.map((s) => place(far(s), across(s), thick + 0.002 * size + 0.007 * Math.sin(Math.PI * s * 0.7) * size));
      tress(hair, path, steps.map((s) => inward(far(s), across(s))), { width: at.range(0.014, 0.022) * Math.max(size, 0.95 * drawn) * (strands ? 1 : 0.6), thick: 0.003 * size, roll: at.range(-0.15, 0.15), tint: blend(lit(inside, at.range(0.88, 1.06)), edge, 0.75 * smooth(0.36, 0.62, start)), size: drawn, strands }, at);
    }
  }
}
