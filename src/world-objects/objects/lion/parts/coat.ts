/** The colours of a lion at every place of its skin: the tawny coat, its pale side, the face, spots of a cub, and what a long life leaves. */
import { clamp, type CoatSpot, type Paint, smooth, type V3 } from "../../../kit/animal.ts";
import { against, blend, type HeadFrame, type Muzzle } from "../../../kit/creature.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";

export interface CoatLook { coat: string; light: string; dark: string; nose: string; scar: string; tip: string; tuft: number; grey: number; dust: number; saddle: number; pale: number; mask: number; spots: number; cloud: number }
/** A scar is a line on the skin, and half as wide as `wide`. */
export interface Scar { line: readonly V3[]; wide: number }
export interface Marks {
  frame: HeadFrame; muzzle: Muzzle; mask: (x: number, y: number, z: number) => number; rims: (at: V3) => number; lips: (at: V3) => number;
  poll: number; scale: number; drop: number; tail: number; tailAt: (at: V3) => number; scars: readonly Scar[];
  /** The nose has a surface of its own. A plain style has too few faces for it. */
  hasLeather: boolean;
}
const INK: Tint = [0.028, 0.022, 0.02];
const GREY: Tint = [0.52, 0.45, 0.37];
const DUST: Tint = [0.42, 0.3, 0.19];

const wave = ({ x, y, z }: V3, k: number) => 0.5 * Math.sin(x * k + 1.4 * Math.sin(z * k * 0.8 + y * k * 0.5)) + 0.5 * Math.sin(y * k * 1.2 + 1.2 * Math.sin(x * k * 0.7 + 2) + z * k * 0.6);
const luck = (a: number, b: number, c: number) => Math.abs(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5) % 1;
/** 1 in the round soft spots of a cub. */
function spotAt({ x, y, z }: V3, cell: number): number {
  const [i, j, k] = [x, y, z].map((value) => Math.floor(value / cell)) as [number, number, number];
  let most = 0;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) {
    const far = Math.hypot(x / cell - a - 0.2 - 0.6 * luck(a, b, c), y / cell - b - 0.2 - 0.6 * luck(b, c, a + 3), z / cell - c - 0.2 - 0.6 * luck(c, a, b + 5));
    most = Math.max(most, smooth(0.42, 0.22, far));
  }
  return most;
}
function toLine(at: V3, line: readonly V3[]): number {
  let near = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const way = b.clone().sub(a);
    const t = clamp(at.clone().sub(a).dot(way) / Math.max(way.lengthSq(), 1e-9));
    near = Math.min(near, a.clone().addScaledVector(way, t).distanceTo(at));
  }
  return near;
}

export function lionCoat(p: CoatLook, { frame, muzzle, mask, rims, lips, poll, scale, drop, tail, tailAt, scars, hasLeather }: Marks): (spot: CoatSpot) => Paint {
  const [coat, light, dark, nose, scar, tip] = [p.coat, p.light, p.dark, p.nose, p.scar, p.tip].map((hex) => against(hex)) as [Tint, Tint, Tint, Tint, Tint, Tint];
  const furOf = ({ at, normal, part, limb, level }: CoatSpot): Tint => {
    if (part === tail) return blend(coat, tip, p.tuft * smooth(0.82, 0.92, tailAt(at)));
    const own = blend(coat, dark, 0.3 * p.cloud * wave(at, 9 / scale));
    if (limb >= 0) {
      const inner = smooth(0.1, 0.8, -Math.sign(at.z) * normal.z) * smooth(0.12, 0.3, at.y / scale - drop);
      return blend(own, light, p.pale * Math.max(0.8 * inner, 0.2 * smooth(0.35, 0.1, at.y / scale - drop)));
    }
    return blend(blend(own, dark, 0.75 * p.saddle * smooth(0.62, 0.98, level) * smooth(0.08, 0.02, Math.abs(at.z) / scale)), light, p.pale * 0.85 * smooth(-0.45, -0.92, level));
  };
  const faceOf = (hair: Tint, at: V3): Tint => {
    const [x, y, z] = frame.of(at);
    const own = mask(x, y, z) * p.mask;
    let tint = own > 0 ? blend(hair, light, clamp(own)) : blend(hair, INK, clamp(-0.8 * own));
    if (p.grey > 0.02) tint = blend(tint, GREY, 0.55 * p.grey * clamp(smooth(1.5, 7, x) + 0.35 * smooth(-1, 2, x)));
    const [bare, hole] = [clamp(muzzle.bare(x, y, z)), clamp(muzzle.hole(x, y, z))];
    if (bare > 0 || hole > 0) return blend(blend(tint, nose, smooth(0.05, 0.75, bare) * 0.94), INK, hole * (0.7 + 0.3 * bare));
    return blend(blend(tint, INK, rims(at)), INK, Math.max(0.88 * lips(at), 0.55 * (muzzle.spots?.(x, y, z) ?? 0)));
  };
  const isLeather = ({ at, part, limb, key }: CoatSpot) => hasLeather && part === 0 && limb < 0 && key >= poll - 0.8 && muzzle.bare(...frame.of(at)) > 0.9;
  return (spot) => {
    const { at, part, limb, key, level } = spot;
    let tint = furOf(spot);
    if (p.spots > 0.02 && part !== tail) tint = blend(tint, dark, 0.7 * p.spots * spotAt(at, 0.085 * scale) * (limb >= 0 ? 0.9 : smooth(0.9, 0.3, level)) * (key > poll && limb < 0 ? 0.4 : 1));
    if (p.dust > 0.02) tint = blend(tint, DUST, p.dust * 0.7 * smooth(0.42, 0.06, at.y / scale - drop + 0.06 * wave(at, 22 / scale)));
    if (part === 0 && limb < 0 && key >= poll - 0.8) tint = faceOf(tint, at);
    for (const { line, wide } of scars) {
      const far = toLine(at, line);
      if (far < wide * 2) tint = blend(blend(tint, INK, 0.3 * smooth(wide * 2, wide, far)), scar, 0.85 * smooth(wide, wide * 0.6, far));
    }
    // No hair grows on the leather. The change lies inside it, where both sides have its colour.
    return { tint, skin: isLeather(spot) ? 1 : 0 };
  };
}

/** Where claws and teeth hit it: on the bridge, the cheeks, the shoulders and the flanks. `hit` finds the skin from the side. */
export function scarsOf(count: number, long: number, { frame, scale, hit }: { frame: HeadFrame; scale: number; hit: (at: V3, out: V3) => V3 }, rng: Rng): Scar[] {
  const { cm } = frame;
  return Array.from({ length: count }, (_, i): Scar => {
    const own = rng.fork(`scar ${i}`);
    const left = own.chance(0.5) ? 1 : -1;
    const isFace = i % 3 !== 2;
    const reach = (isFace ? own.range(3.5, 7) * cm : own.range(0.09, 0.2) * scale) * long;
    const from = isFace ? frame.at(own.range(1, 9), own.range(-3, 5), left * 4) : frame.zero.clone().add(frame.side.clone().multiplyScalar(left * 0.1 * scale)).setX(own.range(-0.45, 0.25) * scale).setY(own.range(0.62, 0.86) * scale);
    const angle = own.range(-0.9, 0.9) + (isFace ? 0.9 : 0);
    const bow = own.range(-0.2, 0.2);
    const line = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const [a, b] = [(t - 0.5) * reach, bow * reach * Math.sin(t * Math.PI)];
      const place = from.clone();
      place.x += Math.cos(angle) * a - Math.sin(angle) * b;
      place.y += Math.sin(angle) * a + Math.cos(angle) * b;
      return hit(place, frame.side.clone().multiplyScalar(left));
    });
    return { line, wide: (isFace ? 0.32 * cm : 0.0055 * scale) * own.range(0.8, 1.3) };
  });
}
