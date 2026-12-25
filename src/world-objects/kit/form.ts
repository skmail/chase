/** What a style does with the areas of an object before it becomes simpler: small details go or grow, and marks have their word. See areas.ts. */
import { bodiesOf, type Body } from "./areas.ts";
import type { Part } from "./mesh.ts";
import { HOLDS } from "./rig.ts";
import type { Style } from "./styles.ts";

type Three = [number, number, number];
/** A thousand leaves are no details. */
const CROWD = 600;

export function sizeOf(parts: readonly Pick<Part, "position">[]): number {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const { position } of parts) for (let i = 0; i < position.length; i++) {
    const k = i % 3;
    if (position[i]! < low[k]!) low[k] = position[i]!;
    if (position[i]! > high[k]!) high[k] = position[i]!;
  }
  return Math.max(...high.map((x, k) => x - low[k]!), 1e-6);
}

/** How far a body reaches in each direction at each step along it, and its mean tint. */
function reachOf({ position, color }: Part, { faces, middle }: Body, [main, first, second]: [Three, Three, Three], { long, sides, steps }: { long: number; sides: number; steps: number }) {
  const reach = Array.from({ length: steps + 1 }, () => new Float32Array(sides));
  const tone = [0, 0, 0];
  const stretch = (row: number, x: number, y: number) => {
    const ring = reach[Math.min(Math.max(row, 0), steps)]!;
    for (let s = 0; s < sides; s++) ring[s] = Math.max(ring[s]!, x * Math.cos((s / sides) * 6.2832) + y * Math.sin((s / sides) * 6.2832));
  };
  for (const face of faces) for (let i = face; i < face + 9; i += 3) {
    const p = [0, 1, 2].map((k) => position[i + k]! - middle[k]!) as Three;
    const on = (axis: Three) => p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2];
    const t = ((on(main) / long + 1) / 2) * steps;
    for (let k = 0; k < 3; k++) tone[k]! += color[i + k]! / faces.length / 3;
    for (const row of new Set([Math.floor(t), Math.ceil(t)])) if (Math.abs(row - t) < 0.6) stretch(row, on(first), on(second));
  }
  return { reach, tone };
}

/** A body as a plain form with so many sides: each corner lies as far out as the body reaches in its direction. */
function planned(part: Part, body: Body, sides: number, steps: number): Partial<Part> & { position: Float32Array } {
  const { bones, weights } = part;
  const { faces, axes, half, middle, isRing } = body;
  const [main, first, second] = isRing ? [axes[2], axes[0], axes[1]] : axes;
  const long = isRing ? half[2] : half[0];
  const { reach, tone } = reachOf(part, body, [main, first, second], { long, sides, steps });
  const point = (row: number, s: number, r = 1): number[] => {
    const [far, turn, up] = [reach[row]![s % sides]! * r, ((s % sides) / sides) * Math.PI * 2, (row / steps) * 2 * long - long];
    return [0, 1, 2].map((k) => middle[k]! + main[k]! * up + (first[k]! * Math.cos(turn) + second[k]! * Math.sin(turn)) * far);
  };
  const out: number[] = [];
  for (let s = 0; s < sides; s++) {
    for (let row = 0; row < steps; row++) out.push(...point(row, s), ...point(row, s + 1), ...point(row + 1, s + 1), ...point(row, s), ...point(row + 1, s + 1), ...point(row + 1, s));
    out.push(...point(0, s, 0), ...point(0, s + 1), ...point(0, s), ...point(steps, s, 0), ...point(steps, s), ...point(steps, s + 1));
  }
  const turned = (first[1] * second[2] - first[2] * second[1]) * main[0] + (first[2] * second[0] - first[0] * second[2]) * main[1] + (first[0] * second[1] - first[1] * second[0]) * main[2] < 0;
  if (turned) for (let i = 0; i < out.length; i += 9) for (let k = 0; k < 3; k++) [out[i + 3 + k], out[i + 6 + k]] = [out[i + 6 + k]!, out[i + 3 + k]!];
  const [at, count] = [(faces[0]! / 3) * HOLDS, out.length / 3];
  const hold = <T extends Uint16Array | Float32Array>(list: T) => Array.from({ length: count }, () => [...list.subarray(at, at + HOLDS)]).flat();
  return {
    position: new Float32Array(out), normal: flatNormals(out), uv: new Float32Array(count * 2), color: Float32Array.from({ length: count * 3 }, (_, i) => tone[i % 3]!),
    ...(bones && weights && { bones: new Uint16Array(hold(bones)), weights: new Float32Array(hold(weights)) }),
  };
}

export function flatNormals(p: ArrayLike<number>): Float32Array {
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 9) {
    const [ux, uy, uz, vx, vy, vz] = [p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!, p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const long = Math.hypot(...n) || 1;
    for (let k = 0; k < 9; k++) out[i + k] = n[k % 3]! / long;
  }
  return out;
}

const placeOf = (p: Float32Array, i: number, size: number) => `${Math.round((p[i]! / size) * 2e4)},${Math.round((p[i + 1]! / size) * 2e4)},${Math.round((p[i + 2]! / size) * 2e4)}`;
/** Moves the surface of a body outwards, so a bent handle gets thicker and stays where it is. A rod has the radius 2 V / A. */
function thicken({ position: p }: Part, { faces, middle }: Body, { thick, least }: { thick: number; least: number }, size: number): void {
  const ways = new Map<string, Three>();
  const moved: number[] = [];
  let [volume, area] = [0, 1e-12];
  for (const i of faces) {
    const [a, b, c] = [0, 3, 6].map((k) => [0, 1, 2].map((d) => p[i + k + d]! - middle[d]!)) as [Three, Three, Three];
    const [u, v] = [b.map((x, k) => x - a[k]!), c.map((x, k) => x - a[k]!)] as [Three, Three];
    const n: Three = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    area += Math.hypot(...n) / 2;
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
    for (const k of [0, 3, 6]) {
      const key = placeOf(p, i + k, size);
      const way = ways.get(key) ?? [0, 0, 0];
      ways.set(key, way.map((x, d) => x + n[d]!) as Three);
    }
  }
  const radius = Math.max((2 * volume) / area, 0);
  // Not more than three times as thick, or a chain becomes a sausage.
  const out = Math.max(radius * thick, Math.min(least, radius * 3)) - radius;
  if (out <= 0) return;
  for (const i of faces) for (const k of [0, 3, 6]) {
    const way = ways.get(placeOf(p, i + k, size))!;
    const long = Math.hypot(...way) || 1;
    for (let d = 0; d < 3; d++) moved.push(p[i + k + d]! + (way[d]! / long) * out);
  }
  faces.forEach((face, f) => p.set(moved.slice(f * 9, f * 9 + 9), face));
}

/** Twenty rivets in a row would grow into a string of pearls. */
const ROW = 20;
const calmed = (bodies: readonly Body[], rules: Rules): Rules =>
  rules.few && bodies.filter(({ mark }) => mark.role === "detail").length > ROW ? { ...rules, few: { ...rules.few, grow: Math.min(rules.few.grow, 1.1) } } : rules;
/** How a body grows about its middle, or null when it goes. */
type Rules = Pick<Style, "few" | "asks" | "cord"> & { form?: number };
function growthOf({ mark, half, axes, isRing }: Body, size: number, { few, asks, form = 0 }: Rules): Three | null {
  const change = asks && mark[asks];
  if (change?.out) return null;
  const long = Math.max(...half) * 2;
  if (mark.role === "detail" && few) {
    if (long < few.under * size && !mark.keep) return null;
    return [few.grow, few.grow, few.grow];
  }
  // What a ring holds gets thicker, so the ring grows with it and stays in front.
  if (isRing && form > 0) return [0, 1, 2].map((k) => 1 + form * (Math.abs(axes[2][k]!) > 0.7 ? -0.3 : (0.022 * size) / half[0])) as Three;
  return [1, 1, 1];
}

function keepOnly(part: Part, faces: readonly number[]): Part {
  const pick = <T extends Float32Array | Uint16Array>(list: T, each: number): T => {
    const out = new (list.constructor as new (n: number) => T)(faces.length * 3 * each);
    faces.forEach((face, i) => out.set(list.subarray((face / 3) * each, (face / 3 + 3) * each), i * 3 * each));
    return out;
  };
  const { bones, weights, run, place } = part;
  return {
    ...part, position: pick(part.position, 3), normal: pick(part.normal, 3), uv: pick(part.uv, 2), color: pick(part.color, 3),
    ...(bones && weights && { bones: pick(bones, HOLDS), weights: pick(weights, HOLDS) }), ...(run && place && { run: pick(run, 4), place: pick(place, 4) }),
  };
}
function joined(part: Part, more: readonly (Partial<Part> & { position: Float32Array })[]): Part {
  if (more.length === 0) return part;
  const out = { ...part };
  for (const name of ["position", "normal", "uv", "color", "bones", "weights"] as const) {
    const lists = [part[name], ...more.map((one) => one[name])].filter((list) => list !== undefined);
    if (lists.length === 0) continue;
    const all = new (lists[0]!.constructor as new (n: number) => Float32Array)(lists.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const list of lists) {
      all.set(list, at);
      at += list.length;
    }
    Object.assign(out, { [name]: all });
  }
  return out;
}

function grow({ position }: Part, { faces, middle }: Body, by: Three): void {
  if (by.every((x) => x === 1)) return;
  for (const face of faces) for (let i = face; i < face + 9; i++) position[i] = middle[i % 3]! + (position[i]! - middle[i % 3]!) * by[i % 3]!;
}

/** A lattice of short sticks would become one lump of cords, so it goes. */
function withoutTwigs(bodies: Body[], size: number, { cord }: Rules): Body[] {
  if (!cord || bodies.length > CROWD) return bodies;
  const isTwig = ({ mark, half, isRing }: Body) => mark.role === "thin" && !mark.keep && !isRing && Math.max(...half) < size * 0.09;
  return bodies.filter(isTwig).length < 8 ? bodies : bodies.filter((body) => !isTwig(body));
}

/** One part with its details gone or grown. null when nothing stays. */
function formPart(part: Part, size: number, rules: Rules): Part | null {
  const bodies = withoutTwigs(bodiesOf(part, size), size, rules);
  if (bodies.length > CROWD) return part;
  const [stay, plain]: [number[], (Partial<Part> & { position: Float32Array })[]] = [[], []];
  const own = calmed(bodies, rules);
  for (const body of bodies) {
    const growth = growthOf(body, size, own);
    if (!growth) continue;
    const change = rules.asks && body.mark[rules.asks];
    const least = body.mark.role === "thin" ? ((rules.cord ?? 0) * size) / 2 : 0;
    const { thick = 1 } = change ?? {};
    if (thick !== 1 || least > 0) thicken(part, body, { thick, least }, size);
    if (change?.sides && !part.run) plain.push(planned(part, body, change.sides, change.steps ?? 1));
    else stay.push(...body.faces);
    grow(part, body, growth);
  }
  return finished(part, stay, plain);
}
function finished(part: Part, stay: number[], plain: (Partial<Part> & { position: Float32Array })[]): Part | null {
  if (stay.length === 0 && plain.length === 0) return null;
  return joined(stay.length === part.position.length / 9 ? part : keepOnly(part, stay.toSorted((a, b) => a - b)), plain);
}

/** `isBody` is false for leaves, hair and other cards. */
export function formAreas(parts: readonly Part[], { few, asks, cord, form = 0 }: Rules, isBody: (part: Part) => boolean): Part[] {
  if (!few && !asks && !cord) return [...parts];
  const size = sizeOf(parts);
  return parts.flatMap((part) => (isBody(part) ? formPart(part, size, { few, asks, cord, form }) ?? (parts.length === 1 ? [part] : []) : [part]));
}
