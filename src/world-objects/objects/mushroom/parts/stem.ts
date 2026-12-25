/** The stem with its bulb, the bands on the bulb, and the ring that hangs round it. */
import * as MATHS from "../../../maths/index.ts";
import { framesOf, type Frame, type Skin, type Tint } from "../../../kit/shape.ts";
import type { Rng } from "../../../kit/rng.ts";
import { clamp, mix, mixTint, shade, smooth } from "./form.ts";
import { addSheet, type Corner } from "./sheet.ts";

export interface StemSettings {
  radius: number;
  taper: number;
  bulb: number;
  ribs: number;
  bands: number;
  /** Colours of the stem and of the flesh at its top. */
  tone: Tint;
  flesh: Tint;
  age: number;
}
export interface Stem {
  path: MATHS.Vector3[];
  length: number;
  radiusAt(t: number): number;
  /** The widest place at the foot. */
  foot: number;
  settings: StemSettings;
}

/** A stem leaves the ground outwards and turns up to the light. */
export function stemOf(from: MATHS.Vector3, to: MATHS.Vector3, bend: number, inside: number, settings: StemSettings, rng: Rng): Stem {
  const { radius, taper, bulb } = settings;
  const tall = to.y - from.y;
  const turn = rng.range(0, 6.28);
  const bow = new MATHS.Vector3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(bend * tall * 0.3);
  const start = to.clone().sub(from).multiplyScalar(1.15).add(bow.clone().multiplyScalar(2.6));
  const end = new MATHS.Vector3((to.x - from.x) * 0.25, tall * 1.05, (to.z - from.z) * 0.25).addScaledVector(bow, -1.5);
  const curve = Array.from({ length: 31 }, (_, i) => {
    const t = i / 30;
    const [t2, t3] = [t * t, t * t * t];
    return new MATHS.Vector3()
      .addScaledVector(from, 2 * t3 - 3 * t2 + 1)
      .addScaledVector(start, t3 - 2 * t2 + t)
      .addScaledVector(to, -2 * t3 + 3 * t2)
      .addScaledVector(end, t3 - t2);
  });
  let length = 0;
  for (let i = 1; i < curve.length; i++) length += curve[i]!.distanceTo(curve[i - 1]!);
  const neck = length;
  curve.push(to.clone().addScaledVector(end.clone().normalize(), inside));
  length += inside;
  const fat = radius * (1 + bulb * 1.15);
  const radiusAt = (t: number) => {
    const l = t * length;
    const plain = radius * (1 + taper * 0.55 * (1 - t) ** 1.4);
    const ball = radius * bulb * 1.15 * Math.exp(-(((l - fat * 0.62) / Math.min(fat * 0.95, length * 0.32)) ** 2));
    const flare = radius * 0.3 * Math.exp(-(((neck - l) / Math.min(radius * 0.8, length * 0.15)) ** 2));
    // The end in the flesh is narrow, so it never comes out of the skin.
    return (plain + ball + flare) * (1 - 0.6 * smooth(0, 1, (l - neck) / inside));
  };
  return { path: curve, length, radiusAt, foot: Math.max(...[0, 0.05, 0.1, 0.2, 0.3].map(radiusAt)), settings };
}

/** The frame at a place between the ground (0) and the cap (1). */
export function frameAt(stem: Stem, t: number): Frame {
  const frames = framesOf(stem.path, new MATHS.Vector3(0, 0, 1));
  return frames.reduce((best, frame) => (Math.abs(frame.t - t) < Math.abs(best.t - t) ? frame : best));
}

export function addStem(skin: Skin, stem: Stem, budget: number, rng: Rng): void {
  const { radius, ribs, bands, tone, flesh, age } = stem.settings;
  const sides = Math.round(clamp(Math.sqrt(budget) * 0.95, 5, 72));
  const rows = Math.round(clamp(budget / (sides * 2), 4, 34));
  const count = rng.int(7, 10);
  const [turn, other] = [rng.range(0, 6.28), rng.range(0, 6.28)];
  const curve = new MATHS.CatmullRomCurve3(stem.path);
  const path = Array.from({ length: rows + 1 }, (_, i) => curve.getPointAt(mix(i / rows, (i / rows) ** 1.5, 0.55)));
  // One ring stands where the stem meets the cap.
  path.splice(-1, 0, stem.path.at(-2)!.clone());
  const banding = (t: number, angle: number) => {
    const l = (t * stem.length) / (stem.foot * 1.5);
    if (l > 1 || l < 0.1) return 0;
    const saw = (l * 3.4 + 0.12 * Math.sin(angle * 3 + turn) + 0.07 * Math.sin(angle * 7 + other)) % 1;
    return bands * smooth(0, 0.7, saw) * smooth(1, 0.82, saw) * smooth(0.1, 0.25, l) * smooth(1, 0.8, l);
  };
  const ribbing = (t: number, angle: number) =>
    ribs * (0.055 * Math.sin(angle * count + turn + t * 1.1) + 0.03 * Math.sin(angle * (count * 2 + 1) + other - t)) * (0.5 + 1.6 * (1 - t) ** 3) + 0.022 * Math.sin(angle * 2 + turn + t * 5) + 0.016 * Math.sin(angle * 3 + other - t * 7);
  // At the ground the rings lie level, however much the stem leans, so all of a group stand equally deep.
  const rings = framesOf(path, new MATHS.Vector3(0, 0, 1)).map((frame) => {
    const own = stem.radiusAt(frame.t);
    const level = smooth(own * 0.6, own * 5, frame.t * stem.length);
    return Array.from({ length: sides }, (_, k) => {
      const angle = (k / sides) * Math.PI * 2;
      const reach = own * (1 + ribbing(frame.t, angle) + banding(frame.t, angle) * 0.13);
      const point = frame.at.clone().addScaledVector(frame.side, Math.cos(angle) * reach).addScaledVector(frame.up, Math.sin(angle) * reach);
      return point.setY(mix(frame.at.y, point.y, level));
    });
  });
  skin.loft(rings, {
    ends: [false, true],
    crease: 180,
    shift: [rng.range(0, 1), rng.range(0, 1)],
    tint: (_, t) => {
      const base = mixTint(tone, flesh, smooth(0.55, 1, t) * 0.6);
      return shade(base, 1 - (0.2 + age * 0.3) * smooth(radius * 5, 0, t * stem.length));
    },
  });
}

/** A thin skirt: it leaves the stem, falls over and hangs in soft folds. */
export function addRing(skin: Skin, stem: Stem, { size, at, tint }: { size: number; at: number; tint: Tint }, budget: number, rng: Rng): void {
  if (size < 0.03) return;
  const { radius } = stem.settings;
  const frame = frameAt(stem, clamp(at, 0.2, 0.9));
  const own = stem.radiusAt(frame.t);
  const columns = Math.round(clamp(Math.sqrt(budget) * 1.6, 8, 96));
  const rows = Math.round(clamp(columns / 8, 3, 11));
  const wide = radius * (0.3 + 1.7 * size);
  const drop = Math.min(radius * (0.3 + 1.9 * size), stem.length * 0.3);
  const thick = Math.max(radius * 0.03, stem.length * 0.002);
  const folds = rng.int(8, 12);
  const [turn, other] = [rng.range(0, 6.28), rng.range(0, 6.28)];
  const point = (u: number, angle: number, below: number) => {
    const fold = u * u * (0.075 * Math.cos(angle * folds + turn) + 0.09 * Math.sin(angle * 3 + other));
    const reach = own * 0.86 + (own * 0.14 + wide * (1 - (1 - u) ** 1.5)) * (1 + fold) - below * smooth(0.1, 0.8, u);
    const hem = 1 + 0.14 * Math.sin(angle * 2 + other) + 0.08 * Math.sin(angle * 5 + turn);
    const down = drop * hem * u ** 1.6 + below * (1 - smooth(0.2, 1, u) * 0.75);
    return frame.at.clone().addScaledVector(frame.side, Math.cos(angle) * reach).addScaledVector(frame.up, -Math.sin(angle) * reach).addScaledVector(frame.along, -down);
  };
  const shift = [rng.range(0, 1), rng.range(0, 1)] as const;
  const middle = own + wide * 0.7;
  const ring = (u: number, below: number, far: number): Corner[] =>
    Array.from({ length: columns }, (_, k) => {
      const angle = (k / columns) * Math.PI * 2;
      // The drawing is mirrored at half the way round, so it has no seam.
      const along = Math.abs(k / columns - 0.5) * Math.PI * 2 * middle;
      return { at: point(u, angle, below), uv: [shift[0] + along, shift[1] + far], tint: shade(tint, (below > 0 ? 0.86 : 1) - 0.06 * Math.cos(angle * folds + turn) * u) };
    });
  const far = wide + drop;
  const rings: Corner[][] = [];
  for (let i = 0; i <= rows; i++) rings.push(ring(i / rows, 0, (far * i) / rows));
  for (let i = rows; i >= 0; i--) rings.push(ring((i / rows) * 0.985, thick, far * 2 + thick - (far * i) / rows));
  addSheet(skin, rings);
}
