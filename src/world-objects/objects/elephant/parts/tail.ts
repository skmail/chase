/** The tail: a thin flat rope of skin with two rows of stiff black wires at its end, and the soft hair of a calf. */
import { type Animal, clamp, growFur, mix, smooth, SPARSE_TILE, tress, type V3, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import { blend, tailOf } from "../../../kit/creature.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Coloured } from "./skin.ts";

interface Skins {
  hide: Skin;
  hair: Skin;
}
export interface TailLook {
  thickness: number;
  tuft: number;
  hair: Tint;
  detail: number;
  strands: boolean;
}
/** Hair as thick as wire on a large animal, and finer on a calf. In steps, so many of them share a drawing. */
export const hairSize = ({ scale }: Animal) => clamp(Math.round(scale * 3) / 5, 0.6, 2.4);
export const hairTile = (animal: Animal) => SPARSE_TILE * hairSize(animal);
const radiusOf = (thickness: number) => (t: number) => thickness * mix(0.0235, 0.0085, smooth(0, 0.75, t)) * (1 + 1.1 * smooth(0.12, 0, t));

/** So long is the brush at its end, in parts of the height. */
const brushOf = (tuft: number) => mix(0.06, 0.15, tuft);
/** A tail that is as long as the setting says, and still hangs over the ground. */
export function hungTail(animal: Animal, { length, raise, tuft }: { length: number; raise: number; tuft: number }): (t: number) => V3 {
  const { scale, drop } = animal;
  const tail = (long: number) => tailOf(animal, { length: long, raise, curl: 0, swing: 0 });
  const isClear = (long: number) => { const middle = tail(long); return [0.7, 0.85, 1].every((t) => middle(t).y > (drop + 0.03 + brushOf(tuft) * t) * scale); };
  if (isClear(length)) return tail(length);
  let [low, high] = [0.2, length];
  for (let i = 0; i < 10; i++) { const middle = (low + high) / 2; if (isClear(middle)) low = middle; else high = middle; }
  return tail(low);
}

/** The root of it grows out of the rump, under the last bones of the back. */
export function addTailRoot(clay: Clay, { scale: s }: Animal, middle: (t: number) => V3, thickness: number): void {
  const at = middle(0.015);
  clay.ball(at, [0.05 * s * thickness, 0.075 * s, 0.036 * s * thickness], { melt: 0.05 * s });
}

export function addRope({ hide, hair }: Skins, animal: Animal, { middle, coloured }: { middle: (t: number) => V3; coloured: Coloured }, { thickness, tuft, hair: dark, detail, strands }: TailLook, rng: Rng): void {
  const s = animal.scale;
  const radius = radiusOf(thickness);
  const steps = Math.max(Math.round(26 * detail), 8);
  const path = Array.from({ length: steps + 1 }, (_, i) => middle((i / steps) * 0.985));
  const side = vec(0, 0, 1);
  // Narrow from behind, and broad from the side towards its end.
  hide.tube(path, (t) => radius(t) * s * Math.sqrt(1 - smooth(0.93, 1.02, t) ** 2), { sides: Math.max(Math.round(12 * detail), 6), up: vec(1, 0, 0), shape: (t, angle) => 1 + 0.35 * smooth(0.45, 0.9, t) * Math.cos(angle * 2), tint: (at, t) => blend(coloured(vec(at.x, at.y, at.z), side, 0.06 + 0.1 * t), dark, tuft < 0.03 ? 0 : 0.7 * smooth(0.62, 0.92, t)) });
  if (tuft < 0.03) return;
  const count = Math.round(mix(22, 72, tuft) * detail ** 0.9);
  const long = brushOf(tuft) * s;
  for (let i = 0; i < count; i++) {
    const t = mix(0.56, 0.985, ((i + 0.5) / count) ** 0.62) + rng.range(-0.02, 0.01);
    // The first wires are few, short and thin.
    const full = smooth(0.54, 0.78, t);
    const way = middle(Math.min(t + 0.03, 1)).sub(middle(t - 0.03)).normalize();
    // Two rows, ahead and behind, that spread around the end.
    const flat = vec(-way.y, way.x).normalize().multiplyScalar(i % 2 === 0 ? 1 : -1).applyAxisAngle(way, rng.range(-0.75, 0.75));
    const beside = flat.clone().cross(way);
    const root = middle(t).addScaledVector(flat, radius(t) * s * 0.75);
    const own = long * rng.range(0.7, 1.1) * mix(0.62, 1, t) * mix(0.45, 1, full);
    const [open, aside] = [rng.range(0.14, 0.34), rng.range(-0.2, 0.2)];
    const line = [0, 0.25, 0.5, 0.75, 1].map((u) => root.clone().addScaledVector(way, own * u).addScaledVector(flat, own * open * (u - 0.42 * u * u)).addScaledVector(beside, own * aside * u));
    const out = line.map(() => beside.clone().multiplyScalar(aside >= 0 ? 1 : -1));
    tress(hair, line, out, { width: Math.max(0.017 * s, 0.014) * mix(0.8, 1.15, tuft) * mix(0.55, 1, full) * mix(2.4, 1, detail), thick: 0.006 * s, roll: rng.range(-0.5, 0.5), tint: dark, size: hairSize(animal), sparse: { point: 0.35, root: [dark[0] * 1.3, dark[1] * 1.3, dark[2] * 1.3] }, strands }, rng);
  }
}

/** The drawing of the hair is darker than its colour. On the skin a loose hair hardly shows, and one sees it at the outline. */
const lit = ([r, g, b]: Tint): Tint => [r * 1.24, g * 1.24, b * 1.24];

export interface Fuzz extends Pick<TailLook, "hair" | "detail" | "strands"> {
  amount: number;
}
/** Long loose hair on the head and the back, as a calf has it. */
export function addFuzz({ hide, hair }: Skins, animal: Animal, { amount, hair: colour, detail, strands }: Fuzz, rng: Rng): void {
  if (amount < 0.04 || detail < 0.5) return;
  const { scale: s, drop, keys, spine } = animal;
  const head = spine.section(keys.poll).top;
  // The hair of a very small calf does not get thinner than hair is.
  const least = Math.max(1.12 / s, 1) * hairSize(animal);
  growFur(hair, hide, {
    scale: s,
    length: (at, normal) => {
      const near = smooth(0.42, 0.05, at.distanceTo(head) / s);
      const back = smooth(0.35, 0.9, normal.y) * smooth(0.6, 0.8, at.y / s - drop);
      const on = Math.max(near * smooth(-0.2, 0.5, normal.y + 0.3), back * 0.75);
      return on > 0.12 ? Math.max(0.066 * on * mix(0.7, 1.25, amount) * Math.sqrt(s / 0.9), 0.062 * least) : 0;
    },
    gap: 0.027 * mix(2.4, 0.9, amount), width: 0.031 * least, lift: 0.15, wave: 0.45, bends: 2,
    way: (_, normal) => vec(-0.75, 0.25 + 0.4 * clamp(normal.y), 0),
    tint: () => lit(colour),
    floor: 0, size: hairSize(animal),
    sparse: { thin: () => 0.3, skin: lit },
    strands, most: strands ? 1500 : 90,
  }, rng);
}
