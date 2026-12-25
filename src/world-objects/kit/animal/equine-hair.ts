/** The hair of zebra and donkey: a short stiff mane that stands on the crest, and a thin tail with a tuft at its end. */
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { lit } from "./face.ts";
import { tress } from "./fur.ts";
import { tilt } from "./hair.ts";
import { clamp, mix, smooth, type V3, vec } from "./skin.ts";
import type { Animal } from "./species.ts";

export interface HairDraw {
  detail: number;
  exaggeration: number;
  strands: boolean;
  rng: Rng;
}
export interface Brush {
  /** In parts of the height of the withers. */
  length: number;
  /** 0 stands straight up, 1 falls over to one side. */
  falls: number;
  /** 0 is a closed brush with an even edge, 1 is loose hair of uneven length that shows single ends against the sky. */
  loose?: number;
  /** So many sections in front of the withers it begins, 0.75 for a zebra. */
  starts?: number;
  /** The colour of the skin under a hair, on the crest, and how far its end goes to `tip`. */
  root: (key: number, side: number) => Tint;
  tip: Tint;
  tipped: number;
  /** The coat of the animal: a solid ridge of hair stands under the loose ones, so the mane is even and closed. */
  ridge: Skin;
  /** The bones at a place of the crest. */
  hold: (key: number) => Hold;
}

const toward = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** How long the mane is on its way from the withers to the forehead, and how far it leans to the front. */
const growth = (t: number) => mix(0.35, 1, smooth(0, 0.22, t)) * mix(1, 0.86, smooth(0.9, 1, t));
/** Uneven growth: tufts of a few centimetres that are longer or shorter, about -1 to 1. */
const waveAt = (t: number) => 0.6 * Math.sin(t * 41 + 1.7 * Math.sin(t * 23)) + 0.4 * Math.sin(t * 97 + 2.1 * Math.sin(t * 31));
const forward = (t: number) => mix(0.12, 0.62, smooth(0.8, 1, t));

function addRidge(ridge: Skin, { spine, scale }: Pick<Animal, "spine" | "scale">, { from, to, length, falls, loose = 0, root, tip, tipped, hold }: Omit<Brush, "ridge"> & { from: number; to: number }, detail: number): void {
  const columns = detail < 0.5 ? 6 : Math.round(80 * detail);
  const levels = detail > 0.5 ? [0, 0.3, 0.55, 0.68, 0.78, 0.9, 1] : [0, 0.6, 1];
  const tints = new Map<V3, Tint>();
  const rings = Array.from({ length: columns + 1 }, (_, i) => {
    const t = i / columns;
    const key = mix(from, to, t);
    const up = spine.normal(key, Math.PI);
    const ahead = spine.at(key + 0.05, Math.PI).sub(spine.at(key - 0.05, Math.PI)).normalize();
    const side = spine.section(key).side.clone().normalize();
    const long = length * scale * growth(t) * 0.93 * Math.min(1, 0.3 + 9 * (1 - t)) * (1 - loose * (0.62 - 0.08 * waveAt(t)));
    const point = (k: number, across: number) => {
      const drop = falls * k * k;
      const half = 0.0135 * scale * (1 - 0.62 * k ** 1.6) * Math.min(1, 0.4 + 6 * Math.min(t, 1 - t));
      const p = spine.at(key, Math.PI, -0.006 * scale).addScaledVector(up, long * k * (1 - 0.75 * drop)).addScaledVector(ahead, long * forward(t) * k * (0.4 + 0.6 * k)).addScaledVector(side, across * half + long * 0.8 * drop);
      const own = root(key, across);
      tints.set(p, toward(own, tip, tipped * (1 - loose) * smooth(0.5, 0.8, k)));
      return p;
    };
    return [...levels.map((k) => point(k, 1)), ...[...levels].reverse().map((k) => point(k, -1))];
  });
  const before = ridge.follow;
  ridge.follow = (p) => hold(spine.keyOf(p as V3));
  ridge.loft(rings, { crease: 60, tint: (p) => tints.get(p as V3) ?? tip });
  ridge.follow = before;
}

/** Hairs in close rows along the crest, from the withers over the poll to a tuft that leans over the forehead. */
export function addBrush(hair: Skin, { spine, scale, keys: { withers, poll } }: Animal, { length, falls, loose = 0, starts = 0.75, root, tip, tipped, hold, ridge }: Brush, { detail, exaggeration, strands, rng }: HairDraw): void {
  if (length < 0.02) return;
  const [from, to] = [withers + starts, poll + 1.1];
  const crest = spine.at(from, Math.PI).distanceTo(spine.at(poll, Math.PI));
  const wide = Math.max((strands ? 0.04 : 0.026) * scale, strands ? 0.03 : 0) * (1 + exaggeration * 0.3);
  addRidge(ridge, { spine, scale }, { from, to, length, falls, loose, root, tip, tipped, hold }, detail);
  const rows = strands ? 6 : detail > 0.5 ? 3 : 2;
  const count = Math.max(Math.round((crest / wide) * (strands ? 4.2 : detail < 0.5 ? 1.1 : 1.5) * clamp(detail, 0.35, 1.2) * (1 + loose * 0.35)), 6);
  const steps = strands ? 4 : detail > 0.5 ? 6 : 2;
  for (let row = 0; row < rows; row++) {
    const across = (row / (rows - 1)) * 2 - 1;
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`brush ${row} ${i}`);
      const t = (i + own.range(0, 1)) / count;
      const key = mix(from, to, t);
      const up = spine.normal(key, Math.PI);
      const ahead = spine.at(key + 0.05, Math.PI).sub(spine.at(key - 0.05, Math.PI)).normalize();
      const side = spine.section(key).side.clone().normalize();
      // It grows out of the withers, and is longest over the middle of the neck.
      // Shorter than this, the drawing would be pressed together.
      const free = own.fork("loose");
      const uneven = 1 + loose * (0.14 * waveAt(t) + free.range(-0.3, 0.14));
      const long = Math.max(0.026, length * scale * growth(t) * own.range(0.97, 1.03) * (1 - 0.14 * across * across) * uneven);
      const lean = forward(t) + own.range(-0.05, 0.05) + loose * (0.16 * waveAt(t * 0.7 + 0.2) + free.range(-0.2, 0.2));
      const aside = across * 0.12 + own.range(-0.03, 0.03) + loose * (across * 0.1 + free.range(-0.13, 0.13));
      const start = spine.at(key, Math.PI - across * 0.13, -0.006 * scale);
      const path = Array.from({ length: steps + 1 }, (_, s) => {
        const k = s / steps;
        const drop = falls * k * k;
        return start.clone()
          .addScaledVector(up, long * k * (1 - 0.75 * drop))
          .addScaledVector(ahead, long * lean * k * (0.4 + 0.6 * k))
          .addScaledVector(side, long * (aside * k + 0.8 * drop));
      });
      const out = side.clone().multiplyScalar(across >= 0 ? 1 : -1).addScaledVector(up, 0.35).normalize();
      const under = root(key, across);
      const held = hold(key);
      hair.follow = () => held;
      tress(hair, path, path.map(() => out), { width: wide * own.range(0.85, 1.2), thick: 0.012 * scale, roll: tilt(i + row * 3) + loose * free.range(-0.5, 0.5), tint: lit(toward(under, tip, tipped), 1 + loose * free.range(-0.18, 0.18)), strands, sparse: { point: 0.12, root: under, ...(loose > 0 && { begins: 0.2 * loose }) } }, own);
    }
  }
}

/** A thin tail, round and short haired, and long hair from `bare` (a part of its length) on. */
export function addTuftTail({ coat, hair }: { coat: Skin; hair: Skin }, { scale }: Animal, middle: (t: number) => V3, { full, bare, skin, tuft }: { full: number; bare: number; skin: (t: number) => Tint; tuft: Tint }, { detail, exaggeration, strands, rng }: HairDraw): void {
  const thick = scale * (1 + exaggeration * 0.4);
  const steps = Math.max(Math.round(46 * detail), 7);
  const ends = Math.min(bare + 0.3, 0.95);
  coat.tube(Array.from({ length: steps + 1 }, (_, i) => middle((i / steps) * ends)), (t) => thick * (0.0135 + 0.021 * (1 - smooth(0, 0.3, t)) - 0.006 * t), { sides: Math.max(Math.round(18 * detail), 6), up: vec(1, 0, 0), tint: (_, t) => skin(t * ends) });
  const count = Math.max(Math.round((strands ? 60 + 60 * full : 16 + 12 * full) * Math.min(detail, 1.2)), 7);
  const rows = Math.max(Math.round(8 * detail), 3);
  const longest = 0.25 / middle(1).distanceTo(middle(0));
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`tuft ${i}`);
    const angle = i * 2.399;
    // The drawing of one tress is good for 25 cm. A longer tuft has more of them, one under the other.
    const reach = Math.min(own.range(0.3, 0.5), longest);
    const begin = mix(bare, Math.max(1.02 - reach, bare), (((i * 7) % count) / count) ** 1.25);
    const wave = own.range(-0.5, 0.5);
    const loose = own.range(0.5, 1);
    const outAt = (t: number) => vec(Math.cos(angle + wave * t), 0.05, Math.sin(angle + wave * t));
    const path = Array.from({ length: rows + 1 }, (_, s) => {
      const t = s / rows;
      const down = begin + reach * t;
      const puff = Math.sin(Math.PI * clamp((down - bare) / (1.03 - bare)) ** 0.75) * loose;
      return middle(Math.min(down, 1)).addScaledVector(outAt(t), thick * (s === 0 ? 0.008 : 0.011 + (0.014 + 0.02 * full) * puff));
    });
    const under = skin(begin);
    tress(hair, path, path.map((_, s) => outAt(s / rows)), { width: Math.min((strands ? 0.04 : 0.028) * thick, 0.05) * own.range(0.85, 1.2), thick: 0.01 * thick, roll: tilt(i), tint: lit(tuft, own.range(0.85, 1.12)), strands, sparse: { point: 0.45, root: begin < bare + 0.08 ? toward(under, tuft, 0.6) : tuft } }, own);
  }
}
