/** The mane of a lion: a mass around the neck, and on it single locks from the cheeks to the shoulders and the breast. Golden around the face, dark on neck and breast. */
import { type Paint, spineSlices, type Spot } from "../animal/clay.ts";
import { tress } from "../animal/fur.ts";
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Animal } from "../animal/species.ts";
import type { Clay, Slice } from "../clay.ts";
import { type Hold, strongest } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import type { BigFace } from "./big-cat.ts";
import { gridOf } from "./grid.ts";
import type { HeadFrame } from "./frame.ts";
import { against, blend } from "./paint.ts";

/** What makes one mane differ from another. Lengths are factors, and 1 is the mane of a grown lion. */
export interface ManeLook {
  /** The colours beside the face and on neck and breast, and how far from the face it gets dark. */
  front: Tint;
  back: Tint;
  darkFrom: number;
  crown: number;
  cheeks: number;
  neck: number;
  breast: number;
  /** How far it goes on over the shoulders, in sections of the back. */
  shoulders: number;
  curl: number;
  /** How many locks stand beside each other. */
  many: number;
  /** 0 combed, 1 every lock goes its own way. */
  wild: number;
  /** 0 the locks lie back along the neck, 1 they fall down over it. */
  fall: number;
  /** Wind from the side, below 0 from the other one. */
  wind: number;
  /** How the end of a lock hangs behind its root: `t` is 0 at the root and 1 at the end. */
  flow?: (held: Hold, t: number) => Hold;
}
const PLAIN: ManeLook = { front: against("#ad8a5a"), back: against("#4a372a"), darkFrom: 0.22, crown: 1, cheeks: 1, neck: 1, breast: 1, shoulders: 0, curl: 1, many: 1, wild: 0, fall: 0, wind: 0 };
/** How dark it is: `far` is 0 at the cheeks and 1 at the shoulder, `low` 0 on the crest and 1 on the breast. */
const toneOf = (far: number, low: number, { front, back, darkFrom }: ManeLook): Tint => blend(front, back, clamp(smooth(darkFrom, darkFrom + 0.53, far + 0.22 * smooth(0.55, 1, low) + 0.12 * smooth(0.3, 0, low)) * 0.97));

/** The mass under the locks, wider than the neck and deep under the throat. */
export function addManeMass(clay: Clay, { spine, scale, keys: { withers, poll } }: Animal, frame: HeadFrame, { lines }: BigFace, amount: number): void {
  const { at, unit, wide } = gridOf(frame, lines);
  const { over: up, side, cm } = frame;
  const neck = spineSlices(spine, withers - 0.4, poll).map((slice, i, all): Slice => {
    const more = amount * scale * Math.sin(Math.PI * clamp(mix(0.06, 0.8, i / (all.length - 1)))) ** 0.7;
    return { ...slice, over: slice.over + more * 0.05, under: slice.under + more * 0.055, half: slice.half + more * 0.055 };
  });
  clay.run(neck, { melt: 0.05 * scale });
  clay.run(([[-59, 0, 47, 53, 43], [-47, -2, 48, 52, 42], [-35, -3, 44, 48, 38]] as const).map(([x, y, top, low, half]): Slice => ({ at: at(x, y), up, side, over: mix(0.9, 1, amount) * top * unit, under: mix(0.9, 1, amount) * low * unit, half: mix(0.85, 1, amount) * half * wide * cm })), { melt: 9 * unit });
}

/** The skin under the mane has its colours, so no gap between two locks shows. */
export function maned(paint: (spot: Spot) => Paint, { spine, keys: { withers, poll } }: Animal, frame: HeadFrame, { lines }: BigFace, { amount, look = PLAIN }: { amount: number; look?: ManeLook }): (spot: Spot) => Paint {
  if (amount === 0) return paint;
  const { of } = gridOf(frame, lines);
  return (spot) => {
    const own = paint(spot);
    if (spot.limb >= 0 || spot.part !== 0) return own;
    const { top, bottom } = spine.section(Math.min(spot.key, poll));
    const low = clamp((top.y - spot.at.y) / Math.max(top.y - bottom.y, 1e-6));
    const [x, y] = of(...frame.of(spot.at));
    const isHead = spot.key > poll - 0.3;
    const covers = isHead ? smooth(-8, -15, x + 4 * smooth(16, 26, y) - 10 * smooth(-40, -46, y)) : smooth(withers - mix(0.1, 1.2, low) - look.shoulders, withers + mix(0.9, 0.3, low) - look.shoulders, spot.key);
    const far = isHead ? 0.35 * clamp((-14 - x) / 42) : mix(1, 0.35, clamp((spot.key - withers) / (poll - withers)));
    return { ...own, tint: blend(own.tint, toneOf(far, low, look), Math.min(amount * 1.4, 1) * covers) };
  };
}

interface Ring {
  middle: V3;
  up: V3;
  ahead: V3;
  /** Length of its locks in units of the head. */
  long: number;
  far: number;
}
/** A lock follows what holds it, and its end hangs behind. */
const flowing = ({ flow }: ManeLook, held: (at: V3) => Hold, root: V3, length: number) => (at: V3): Hold => (flow ? flow(held(at), clamp(at.distanceTo(root) / length)) : held(at));
/** How long the locks of one place are: on the crown, beside the face, on the neck and on the breast. */
const partOf = ({ crown, cheeks, neck, breast }: ManeLook, far: number, low: number): number => mix(mix(cheeks, neck, smooth(0.15, 0.45, far)), breast, smooth(0.6, 0.85, low) * smooth(0.1, 0.4, far)) * mix(crown, 1, smooth(0.06, 0.3, low));
/** So many locks beside each other make one clump. */
const CLUMP = 5;
/** What the locks of one clump share: where they go, how long and how light they are. */
interface Clump { middle: number; long: number; stray: number; stands: number; curl: number; tone: number; light: number }
const clumpOf = (rng: Rng, middle: number): Clump => ({
  middle, long: rng.range(0.82, 1.12), stray: rng.range(-1, 1), stands: rng.range(-0.2, 0.5), curl: rng.range(-0.11, 0.11), tone: rng.range(-0.05, 0.05), light: rng.range(0.94, 1.06),
});

/** One lock before it lies on the body. `over` lifts it over the locks behind it. */
interface Lay { root: V3; out: V3; way: V3; around: V3; side: V3; length: number; curl: number; together: number; bends: number; unit: number; over: number }
/** So far under the skin the end of a lock is still found and laid on it. */
const REACH = 110;
/** The path of a lock from its root to its end, on what is under it. */
function laid(clay: Clay, { root, out, way, around, side, length, curl, together, bends, unit, over }: Lay): { path: V3[]; outs: V3[] } {
  const path: V3[] = [];
  for (let k = 0; k <= bends; k++) {
    const t = k / bends;
    const point = root.clone().addScaledVector(out, -7 * unit * (1 - t)).addScaledVector(way, length * t).addScaledVector(side, curl * length * Math.sin(t * Math.PI)).addScaledVector(out, length * 0.1 * Math.sin(t * Math.PI)).addScaledVector(around, together * t ** 1.5);
    point.y -= length * 0.22 * t * t;
    // From far enough out: the end of a long lock would be deep in the body.
    const from = point.clone().addScaledVector(out, REACH * unit);
    const skin = clay.hit(from, out.clone().negate(), (REACH + 20) * unit);
    const high = skin.sub(point).dot(out) + (0.4 + 6.5 * t + over) * unit;
    if (k > 0 && high > 0 && high < (REACH + 5) * unit) point.addScaledVector(out, high);
    path.push(point);
  }
  return { path, outs: path.map(() => out) };
}
/** The locks beside the face go with the head, so the cheeks stay whole when only the head turns. */
function nearFace(held: Hold, head: Hold, share: number): Hold {
  if (share === 0) return held;
  const weights = new Map(held.map(([bone, weight]) => [bone, weight * (1 - share)]));
  for (const [bone, weight] of head) weights.set(bone, (weights.get(bone) ?? 0) + weight * share);
  return strongest(Array.from({ length: Math.max(...weights.keys()) + 1 }, (_, bone) => weights.get(bone) ?? 0));
}
/** Some stand on their edge, so a clump has a body when one looks along it. */
const rollOf = (canStand: boolean, own: Rng): number => (canStand && own.chance(0.22) ? (own.chance(0.5) ? 1 : -1) * own.range(0.7, 1.15) : own.range(-0.22, 0.22));

/** Locks of different length that lie over each other from the shoulder to the face. */
export function addLocks(hair: Skin, clay: Clay, { spine, scale, drop, keys: { withers, poll } }: Animal, frame: HeadFrame, look: { face: BigFace; ear: ((at: V3) => { on: number }) | undefined; rng: Rng; amount: number; detail: number; size: number; strands: boolean; onBody: (at: V3) => Hold; onHead: (at: V3) => Hold; mane?: ManeLook }): void {
  if (look.amount === 0) return;
  const { at, unit } = gridOf(frame, look.face.lines);
  const { amount, detail, strands, rng, mane = PLAIN } = look;
  const { side } = frame;
  const rim = at(-20, 0);
  const necks = (strands ? 8 : 4) + Math.round(mane.shoulders * (strands ? 3 : 1));
  const rings: Ring[] = [
    ...Array.from({ length: necks }, (_, i): Ring => {
      const t = i / (necks - 1);
      const { top, bottom } = spine.section(mix(withers - 0.5 - mane.shoulders, poll - 0.3, t));
      const up = top.clone().sub(bottom).normalize();
      return { middle: top.clone().lerp(bottom, 0.5), up, ahead: up.clone().cross(side), long: mix(112, 108, t), far: mix(1, 0.38, t) };
    }),
    ...[[-50, 102, 0.3], [-39, 94, 0.2], [-27, 86, 0.1], [-20, 80, 0.05], [-14, 72, 0]].map(([x, long, far]): Ring => ({ middle: at(x!, -4), up: frame.over, ahead: frame.ahead, long: long!, far: far! })),
  ];
  const step = (strands ? 5.8 : 21) / Math.min(detail, 1) ** 0.5;
  rings.forEach(({ middle, up, ahead, long, far }, r) => {
    const around = Math.round((210 / step) * (strands ? mane.many : Math.min(mane.many, 1.5)) * mix(1, 1.15, far));
    for (let i = 0; i < around; i++) {
      const own = rng.fork(`${r} ${i}`);
      const n = Math.floor(i / CLUMP);
      const clump = clumpOf(rng.fork(`clump ${r} ${n}`), ((Math.min((n + 0.5) * CLUMP, around) + 0.5 * (r % 2)) / around) * Math.PI * 2);
      const angle = ((i + 0.5 * (r % 2) + own.range(-0.3, 0.3)) / around) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const low = (1 - c) / 2;
      // On the withers the mane ends early, and on the breast it goes on down between the front legs.
      if (far > 0.93 && low < 0.12) continue;
      const out = up.clone().multiplyScalar(c).addScaledVector(side, s).normalize();
      // Over the forehead it begins further back than beside the cheeks.
      const start = far < 0.08 ? middle.clone().addScaledVector(ahead, -6 * unit * smooth(0.35, 0.1, low)) : middle;
      const root = clay.hit(start.clone().addScaledVector(out, 0.36 * scale), out.clone().negate(), 0.36 * scale);
      // Not on the legs, and it ends over the elbows.
      const least = (drop + 0.45) * scale;
      if (root.y < least + 0.02 * scale || (look.ear?.(root).on ?? 0) > 0.2) continue;
      // Before the ears it is short, so they stand free.
      const beforeEar = far < 0.25 ? smooth(0.5, 0.2, Math.abs(Math.abs(Math.atan2(s, c)) - 0.85)) : 0;
      const wished = long * unit * amount * clump.long * own.range(0.9, 1.05) * (1 - 0.45 * beforeEar) * mix(0.82, 0.92, smooth(0.1, 0.8, low)) * partOf(mane, far, low);
      // Longer than this, its drawing would be pulled apart. The hair of a very large animal is not longer for that.
      const length = Math.min(wished, 0.7 * look.size, Math.max((root.y - least) * own.range(0.7, 1.1), 14 * unit));
      const face = 1 - smooth(0, 0.35, far);
      const way = ahead.clone().multiplyScalar(-mix(0.75, 0.55, low) * (1 - 0.6 * mane.fall)).addScaledVector(out, mix(0.16, mix(0.24, 1.05, smooth(0.05, 0.35, low)), face * (1 - low * 0.35)));
      way.y -= mix(0.25, 1.1, smooth(0.05, 0.6, low)) + 0.45 * mane.fall;
      const stray = 0.13 + 0.45 * mane.wild;
      way.addScaledVector(side, (clump.stray + own.range(-0.3, 0.3)) * stray + 0.7 * mane.wind).addScaledVector(out, clump.stands * mane.wild).normalize();
      const bends = strands ? 4 : 3;
      const curl = (clump.curl + own.range(-0.02, 0.02)) * mane.curl;
      // The ends of a clump come together.
      const around0 = up.clone().multiplyScalar(-s).addScaledVector(side, c);
      const together = (clump.middle - angle) * Math.min(root.distanceTo(middle), 0.4 * scale) * mix(0.8, 0.35, smooth(0.75, 0.95, low));
      const { path, outs } = laid(clay, { root, out, way, around: around0, side, length, curl, together, bends, unit, over: 2.2 * (r / rings.length) });
      const before = root.clone().sub(rim).dot(frame.ahead) / unit;
      const byRoot = nearFace(look.onBody(root), look.onHead(root), Math.max(smooth(0.25, 0.6, low) * smooth(-100, -45, before), smooth(-30, 0, before)));
      // A lock on the crown or the nape lies on the skin, so each point goes with the skin under it, or its end would sink in when the neck bends. At the sides it hangs from its root.
      const lies = smooth(0.6, 0.25, low) * smooth(0, -30, before);
      const held = (point: V3) => nearFace(byRoot, look.onBody(point), lies);
      // The crown is of the front mane: gold, and each lock ends in a point.
      const crown = smooth(0.3, 0.12, low) * smooth(0.85, 0.6, far);
      hair.follow = flowing(mane, held, root, length);
      const tone = toneOf(clamp(far * (1 - 0.7 * crown) + clump.tone), low, mane);
      const end = toneOf(clamp(far * (1 - 0.7 * crown) + clump.tone + mix(0.12, 0.5, low)), low, mane);
      const light = clump.light * own.range(0.97, 1.03);
      const roll = rollOf(strands && low > 0.35 && far < 0.8, own);
      tress(hair, path, outs, { width: step * (strands ? 1.75 * mane.many ** -0.65 : 1.85) * unit * own.range(0.8, 1.25) * (1 + 0.15 * crown), thick: 3.4 * unit, roll, point: mix(0.55, 0.8, crown), tint: tone.map((value) => value * light) as unknown as Tint, tip: end.map((value) => value * light) as unknown as Tint, mottle: 0.35, size: look.size, strands }, own);
    }
  });
}
