/** The living curve of a cap: from its top to its edge, and how the edge waves, tears and is eaten. */
import * as MATHS from "../../../maths/index.ts";
import type { Tint } from "../../../kit/shape.ts";
import type { Rng } from "../../../kit/rng.ts";

export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const mixTint = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const shade = ([r, g, b]: Tint, by: number): Tint => [r * by, g * by, b * by];
export const tintOf = (hex: string): Tint => {
  const { r, g, b } = new MATHS.Color(hex);
  return [r, g, b];
};

export interface CapSettings {
  opening: number;
  capTall: number;
  peak: number;
  roll: number;
  waves: number;
  pleats: number;
  flesh: number;
  tears: number;
  bites: number;
  /** A bracket on wood: it grows only to one side. */
  shelf: boolean;
}

/** How steep the skin falls on its way from the top (0) to the edge (1), in degrees, at five ages. */
const AGES: readonly ((s: number) => number)[] = [
  (s) => 162 * s ** 0.92,
  (s) => 97 * ((1 - Math.exp(-3 * s)) / (1 - Math.exp(-3))),
  (s) => 82 * s ** 0.95,
  (s) => 5 * smooth(0, 0.2, s) + 38 * s ** 2.4,
  (s) => -46 * smooth(0, 0.26, s) + 56 * smooth(0.22, 1, s),
];

const STEPS = 120;

export interface Cap {
  /** Largest radius in metres. */
  radius: number;
  /** Point of the body: `s` along the skin from 0 to 1, the angle, and metres below the skin. */
  at(s: number, angle: number, depth: number, out?: number): MATHS.Vector3;
  /** Radius of the plain curve, before waves. */
  reachAt(s: number, depth: number): number;
  heightAt(s: number, depth: number): number;
  /** Slope of the outward normal to the side. */
  sideways(s: number): number;
  /** Metres along the skin. */
  length: number;
  /** Distance from the middle in the drawing. It keeps the area, so nothing is stretched, not even in a closed cap. */
  flat(s: number): number;
  thick(s: number): number;
  /** Where the edge is at this angle, on the way `sigma` from the top to the edge. */
  along(sigma: number, angle: number): number;
  /** How far the edge is torn or eaten here, 0 to 1. */
  wound(angle: number): number;
  top: number;
  bottom: number;
}

/** A value around the cap, worked out once for every quarter of a degree. */
function tabled(of: (angle: number) => number): (angle: number) => number {
  const size = 1440;
  const values = Float64Array.from({ length: size }, (_, i) => of((i / size) * Math.PI * 2));
  return (angle) => {
    const x = (angle / (Math.PI * 2) - Math.floor(angle / (Math.PI * 2))) * size;
    const i = Math.floor(x);
    return mix(values[i % size]!, values[(i + 1) % size]!, x - i);
  };
}

const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function capOf(radius: number, c: CapSettings, rng: Rng): Cap {
  const place = clamp(c.opening) * (AGES.length - 1);
  const first = Math.min(Math.floor(place), AGES.length - 2);
  const share = place - first;
  const angleAt = (s: number) => {
    const plain = mix(AGES[first]!(s), AGES[first + 1]!(s), share);
    return ((plain + c.roll * 125 * clamp((s - 0.72) / 0.28) ** 1.5) * Math.PI) / 180;
  };
  const [r, y] = [[0], [0]];
  for (let i = 1; i <= STEPS; i++) {
    const angle = angleAt((i - 0.5) / STEPS);
    r.push(Math.max(r[i - 1]! + Math.cos(angle) / STEPS, 0.02));
    y.push(y[i - 1]! - Math.sin(angle) / STEPS);
  }
  const widest = Math.max(...r);
  const scale = radius / widest;
  for (let i = 0; i <= STEPS; i++) {
    r[i] = r[i]! * scale;
    const near = r[i]! / radius;
    y[i] = y[i]! * scale * c.capTall + c.peak * radius * 0.34 * Math.exp(-((near / (c.peak > 0 ? 0.24 : 0.34)) ** 2));
  }
  const read = (list: readonly number[], s: number) => {
    const x = clamp(s) * STEPS;
    const i = Math.min(Math.floor(x), STEPS - 1);
    return mix(list[i]!, list[i + 1]!, x - i);
  };
  const flat = [0];
  let area = 0;
  for (let i = 1; i <= STEPS; i++) {
    area += (r[i]! + r[i - 1]!) * Math.hypot(r[i]! - r[i - 1]!, y[i]! - y[i - 1]!);
    flat.push(Math.sqrt(area));
  }
  const nr: number[] = [];
  const ny: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const [a, b] = [Math.max(i - 2, 0), Math.min(i + 2, STEPS)];
    const [dr, dy] = [r[b]! - r[a]!, y[b]! - y[a]!];
    const size = Math.hypot(dr, dy) || 1;
    nr.push(i === 0 ? 0 : -dy / size);
    ny.push(i === 0 ? 1 : dr / size);
  }

  const waveRng = rng.fork("waves");
  const waves = [2, 3, 5, 7].map((count, i) => ({ count, turn: waveRng.range(0, 6.28), size: waveRng.range(0.6, 1) / (1 + i * 0.75) }));
  const lobes = [2, 3, 4].map((count) => ({ count, turn: waveRng.range(0, 6.28), size: waveRng.range(0.4, 1) / count }));
  const sum = (list: typeof lobes, angle: number) => list.reduce((all, { count, turn, size }) => all + Math.sin(angle * count + turn) * size, 0);
  const wound = rng.fork("wounds");
  const cuts = Array.from({ length: 9 }, (_, i) => ({ at: i * 2.399 + wound.range(-0.5, 0.5), wide: wound.range(0.07, 0.14), deep: wound.range(0.5, 1) }));
  const holes = Array.from({ length: 5 }, (_, i) => ({ at: 0.9 + i * 2.1 + wound.range(-0.5, 0.5), wide: wound.range(0.2, 0.42), deep: wound.range(0.6, 1) }));
  const [tears, bites] = [c.tears * cuts.length, c.bites * holes.length];
  const [lobe, wave] = [tabled((angle) => sum(lobes, angle)), tabled((angle) => sum(waves, angle))];
  const woundAt = tabled((angle) => {
    let gone = 0;
    cuts.forEach(({ at, wide, deep }, i) => {
      const near = Math.abs(around(angle - at)) / wide;
      if (near < 1) gone = Math.max(gone, clamp(tears - i) * deep * (1 - near) ** 1.3);
    });
    holes.forEach(({ at, wide, deep }, i) => {
      const near = Math.abs(around(angle - at)) / wide;
      if (near < 1) gone = Math.max(gone, clamp(bites - i) * deep * Math.sqrt(1 - near * near) * (0.94 + 0.06 * Math.cos(near * 11)));
    });
    return gone;
  });

  const [thin, full] = [0.022 + c.flesh * 0.03, (c.shelf ? 0.2 : 0.09) + c.flesh * 0.16];
  const reach = (s: number, depth: number) => read(r, s) - read(nr, s) * depth;
  const height = (s: number, depth: number) => read(y, s) - read(ny, s) * depth;
  const lift = (near: number) => c.waves * radius * near ** 2.6;
  return {
    radius,
    length: scale,
    flat: (s) => read(flat, s) + Math.max(s - 1, 0) * scale,
    reachAt: reach,
    heightAt: height,
    sideways: (s) => read(nr, s),
    thick: (s) => radius * mix(thin, full, (1 - clamp(s)) ** 1.15),
    wound: woundAt,
    along(sigma, angle) {
      // A bracket has almost nothing behind the place where it holds on.
      const side = c.shelf ? mix(1, 0.24, smooth(1.35, 2.35, Math.abs(around(angle)))) : 1;
      return sigma * side * (1 - 0.33 * woundAt(angle) * sigma * sigma);
    },
    at(s, angle, depth, out = 0) {
      const [n, m] = [read(nr, s), read(ny, s)];
      const plain = Math.max(read(r, s) - n * depth + m * out, 0);
      const near = plain / radius;
      const wide = plain * (1 + lobe(angle) * c.waves * 0.22 * near * near);
      const up = read(y, s) - m * depth - n * out + wave(angle) * 0.18 * lift(near);
      return new MATHS.Vector3(Math.cos(angle) * wide, up, Math.sin(angle) * wide);
    },
    top: Math.max(...y),
    bottom: Math.min(...y),
  };
}
