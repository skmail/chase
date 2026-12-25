/** Ears that stand, tip over or hang: one leaf of skin with a fold that moves from its tip to its root. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { lit } from "./face.ts";
import { clamp, mix, smooth, type Spine, type V3 } from "./skin.ts";
import type { Animal } from "./species.ts";

export interface EarLook {
  /** Of an animal of one metre. */
  length: number;
  width: number;
  /** 0 stands, about 0.5 tips over in the middle, 1 hangs from its root. */
  hang: number;
  /** 0 is a sharp tip and 1 a round one. */
  round: number;
  fur: Tint;
  inside: Tint;
  /** For ears with dark edges and tips: the colour at a place, `t` from root to tip and `a` from edge to edge (-1 to 1). */
  paint?: (t: number, a: number, isInner: boolean) => Tint;
}
/** A place on the inner side of an ear: `t` from root to tip, `a` from edge to edge (-1 to 1), and how far over the skin. */
export interface EarLeaf {
  left: number;
  place: (t: number, a: number, lift: number) => V3;
  face: (t: number) => V3;
}
const SHARP = [0.52, 0.93, 1, 0.94, 0.8, 0.6, 0.36, 0.05] as const;
const ROUND = [0.56, 0.78, 0.94, 1, 0.98, 0.86, 0.62, 0.12] as const;

/** Moves a point of a hanging ear out of the head, to lie on the cheek. */
function onCheek(spine: Spine, at: V3, side: V3, lift: number): V3 {
  const key = spine.keyOf(at);
  const { top, bottom } = spine.section(key);
  const middle = top.clone().add(bottom).multiplyScalar(0.5);
  const up = top.clone().sub(middle);
  const level = clamp(at.clone().sub(middle).dot(up) / up.lengthSq(), -0.75, 0.95);
  const skin = spine.at(key, Math.PI - Math.sign(side.z) * Math.acos(level));
  const lacks = skin.sub(middle).dot(side) + lift - at.clone().sub(middle).dot(side);
  return lacks > 0 ? at.clone().addScaledVector(side, lacks) : at;
}

export function addFoldedEars(coat: Skin, { species: { ear }, spine, scale, build, headKey }: Animal, { length, width, hang, round, fur, inside, paint }: EarLook, detail: number, rng: Rng): EarLeaf[] {
  const rows = Math.max(Math.round(24 * detail), 7);
  const columns = Math.max(Math.round(14 * detail), 4);
  const size = build.headSize * scale;
  const key = headKey(ear.at);
  const nose = spine.at(headKey(0.6), Math.PI).sub(spine.at(headKey(0.1), Math.PI)).normalize();
  const widthAt = (t: number) => {
    const at = clamp(t) * (SHARP.length - 1);
    const i = Math.min(Math.floor(at), SHARP.length - 2);
    const of = (list: readonly number[]) => mix(list[i]!, list[i + 1]!, at - i);
    return mix(of(SHARP), of(ROUND), round) * width * size;
  };
  return [1, -1].map((left) => {
    const own = rng.fork(`ear ${left}`);
    const side = spine.section(key).side.clone().multiplyScalar(left);
    const up = side.clone().multiplyScalar(left).cross(nose).normalize();
    const along = up.clone().addScaledVector(nose, ear.lean + own.range(-0.06, 0.06)).addScaledVector(side, mix(ear.aside, 0.75, hang)).normalize();
    // A standing ear looks to the front, a hanging one folds to the side and lies on the cheek.
    const open = nose.clone().multiplyScalar(mix(1, 0.32, smooth(0.3, 1, hang))).addScaledVector(side, mix(ear.open, 1.1, smooth(0.3, 1, hang)));
    open.addScaledVector(along, -open.dot(along)).normalize();
    const wide = open.clone().cross(along);
    const from = mix(0.62, -0.08, hang);
    const total = 2.75 * smooth(0, 1, hang) ** 0.6;
    const [cup, thick] = [mix(0.8, 0.2, smooth(0.2, 0.9, hang)), (columns < 9 ? 0.018 : 0.0075) * size];
    let at = spine.at(key, Math.PI - left * ear.turn, -0.012 * size);
    let before = 0;
    const inner = new Set<V3>();
    const acrossOf = new Map<V3, number>();
    const levels: { point: (a: number, lift: number) => V3; face: V3 }[] = [];
    const rings = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows;
      const turn = total * smooth(from, from + 0.42, t) + own.range(-0.01, 0.01);
      const way = along.clone().multiplyScalar(Math.cos(turn)).addScaledVector(open, Math.sin(turn));
      const face = open.clone().multiplyScalar(Math.cos(turn)).addScaledVector(along, -Math.sin(turn));
      at = at.clone().addScaledVector(way, (t - before) * length * size);
      before = t;
      if (hang > 0.7 && t > 0.12) at = onCheek(spine, at, side, (0.007 + 0.012 * smooth(0.12, 0.4, t)) * (columns < 9 ? 2.5 : 1) * size);
      const half = widthAt(t);
      const deep = half * cup * (1 - 0.45 * t);
      const here = at;
      const point = (a: number, lift: number) => here.clone().addScaledVector(wide, a * half).addScaledVector(face, deep * (0.45 - Math.cos((a * Math.PI) / 2)) + lift);
      levels.push({ point, face });
      const outside = Array.from({ length: columns }, (_, c) => point(-1 + (2 * c) / (columns - 1), -thick * 0.5));
      const within = Array.from({ length: columns - 1 }, (_, c) => {
        const a = 1 - (2 * (c + 0.5)) / (columns - 1);
        return point(a * 0.97, thick * 0.5 * Math.cos((a * Math.PI) / 2) ** 0.5 * (1 - 0.5 * t));
      });
      for (const p of within) inner.add(p);
      if (paint) {
        outside.forEach((p, c) => acrossOf.set(p, -1 + (2 * c) / (columns - 1)));
        within.forEach((p, c) => acrossOf.set(p, 1 - (2 * (c + 0.5)) / (columns - 1)));
      }
      return [...outside, ...within];
    });
    coat.loft(rings, { crease: 70, ends: [true, true], tint: (p, t) => (paint ? paint(t, acrossOf.get(p as V3) ?? 0, inner.has(p as V3)) : inner.has(p as V3) ? inside : lit(fur, 1 - 0.12 * smooth(0.6, 1, t))) });
    const near = (t: number) => {
      const i = Math.min(Math.floor(clamp(t) * rows), rows - 1);
      return [levels[i]!, levels[i + 1]!, clamp(t) * rows - i] as const;
    };
    return {
      left,
      place: (t, a, lift) => { const [p, q, s] = near(t); return p.point(a, thick * 0.5 + lift).lerp(q.point(a, thick * 0.5 + lift), s); },
      face: (t) => { const [p, q, s] = near(t); return p.face.clone().lerp(q.face, s).normalize(); },
    };
  });
}
