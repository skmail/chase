import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { framesOf, type Skin, type Tint } from "../../../kit/shape.ts";
import { mix, scaleTint, type Corner, type Sheet } from "./sheet.ts";

export const HEAD_KINDS = ["spike", "panicle", "barley"] as const;
export type HeadKind = (typeof HEAD_KINDS)[number];
export interface HeadOptions {
  kind: HeadKind;
  /** Largest number of husks on this head. */
  husks: number;
  /** Factor on the size of every husk. */
  size: number;
  detail: number;
  /** 0 = all seeds are there, 1 = nearly all have fallen. */
  spent: number;
  wind: MATHS.Vector3;
}

const DOWN = new MATHS.Vector3(0, -1, 0);
/** Half width and place along a husk: narrow foot, full belly, long point. */
const FULL = [[0.35, 0], [1, 0.28], [0.8, 0.62], [0.02, 1]] as const;
const PLAIN = [[0.4, 0], [1, 0.4], [0.03, 1]] as const;

interface Husk {
  at: MATHS.Vector3;
  direction: MATHS.Vector3;
  /** Where its wide side looks. */
  face: MATHS.Vector3;
  length: number;
  width: number;
  awn: number;
  tint: Tint;
  simple: boolean;
}

/** One closed husk, a little flat, with an awn at its tip. */
function addHusk(sheet: Sheet, { at, direction, face, length, width, awn, tint, simple }: Husk): void {
  const profile = simple ? PLAIN : FULL;
  const sides = simple ? 3 : 5;
  const along = direction.clone().normalize();
  // Awns that reach the ground bend along it.
  const lowest = (0.003 + width - at.y) / (length + awn * 1.1);
  if (along.y < lowest) along.setY(Math.min(lowest, 0.6)).normalize();
  const up = face.clone().addScaledVector(along, -face.dot(along));
  if (up.lengthSq() < 1e-6) up.set(along.y, along.z, along.x).addScaledVector(along, -(along.y * along.x + along.z * along.y + along.x * along.z));
  up.normalize();
  const side = up.clone().cross(along);
  const rows = profile.map(([reach, place], r) =>
    Array.from({ length: sides + 1 }, (_, c): Corner => {
      const angle = (c / sides) * Math.PI * 2;
      const [x, y] = [Math.cos(angle), Math.sin(angle) * 0.68];
      const out = side.clone().multiplyScalar(x).addScaledVector(up, y);
      return {
        p: at.clone().addScaledVector(along, place * length).addScaledVector(out, (reach * width) / 2),
        n: out.clone().addScaledVector(along, r === 0 ? -0.5 : (r / profile.length) * 0.5).normalize(),
        uv: [(c / sides) * width * 2.2, place * length],
        tint: scaleTint(tint, 0.72 + 0.34 * place),
      };
    })
  );
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c < sides; c++) {
      const [a, b, d, e] = [rows[r]![c]!, rows[r]![c + 1]!, rows[r + 1]![c + 1]!, rows[r + 1]![c]!];
      sheet.triangle(a, b, d);
      if (r + 2 < rows.length) sheet.triangle(a, d, e);
    }
  }
  if (awn <= 0) return;
  const foot = at.clone().addScaledVector(along, length * 0.8);
  const thin = Math.max(width * 0.09, 0.00025);
  const point = (p: MATHS.Vector3, v: number, x: number): Corner => ({ p, n: up, uv: [x, v], tint: scaleTint(tint, 1.15) });
  sheet.triangle(
    point(foot.clone().addScaledVector(side, -thin), 0, -thin),
    point(foot.clone().addScaledVector(side, thin), 0, thin),
    point(foot.clone().addScaledVector(along, awn).addScaledVector(DOWN, awn * 0.08), awn, 0)
  );
}

interface Place {
  at: MATHS.Vector3;
  along: MATHS.Vector3;
  side: MATHS.Vector3;
  up: MATHS.Vector3;
}
function placeOn(frames: readonly Place[], t: number): Place {
  const x = Math.min(Math.max(t, 0), 0.9999) * (frames.length - 1);
  const [a, b] = [frames[Math.floor(x)]!, frames[Math.floor(x) + 1]!];
  return { ...a, at: a.at.clone().lerp(b.at, x - Math.floor(x)), along: a.along.clone().lerp(b.along, x - Math.floor(x)).normalize() };
}
const around = ({ side, up }: Place, angle: number) => side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));

/** The flower part of a stem, along the last points of the stem. */
export function addHead(sheet: Sheet, stems: Skin, axis: readonly MATHS.Vector3[], rng: Rng, options: HeadOptions): void {
  const { kind, husks, size, detail, spent, wind } = options;
  const frames = framesOf(axis);
  const length = axis.reduce((sum, p, i) => (i === 0 ? 0 : sum + p.distanceTo(axis[i - 1]!)), 0);
  const simple = detail < 0.5;
  const tone = rng.range(0.88, 1.12);
  const colour = (): Tint => {
    const light = tone * rng.range(0.82, 1.15);
    return [light * rng.range(0.97, 1.05), light, light * rng.range(0.9, 1.02)];
  };
  const fallen = (t: number) => rng.chance(spent * mix(0.45, 0.95, t));

  if (kind === "spike") {
    // Husks sit in a tight spiral, like timothy grass and foxtail.
    const count = Math.max(8, Math.min(husks, Math.round((length / (0.00045 * size)) * (simple ? 0.3 : 1))));
    const grain = Math.min(Math.sqrt(110 / count), simple ? 2.6 : 1.7) * size;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      if (fallen(t)) continue;
      const place = placeOn(frames, t);
      const out = around(place, i * 2.39996 + rng.range(-0.2, 0.2));
      const body = Math.pow(Math.sin(Math.PI * Math.min(0.12 + t * 0.86, 1)), 0.5);
      const direction = out.clone().multiplyScalar(mix(1, 0.35, t)).addScaledVector(place.along, 0.95).addScaledVector(wind, 0.12);
      addHusk(sheet, { at: place.at.clone().addScaledVector(out, 0.0004), direction, face: out, length: 0.0062 * grain * mix(0.7, 1, body), width: 0.0024 * grain, awn: simple ? 0 : 0.0095 * size * rng.range(0.6, 1.3), tint: colour(), simple });
    }
    return;
  }

  if (kind === "barley") {
    // Two ranks of long husks with awns, one above the other.
    const count = Math.max(6, Math.min(Math.floor(husks / 2) * 2, Math.round(length / (0.0034 * size * (simple ? 2 : 1))) * 2));
    const grain = Math.min(Math.max(length / (count * 0.0017), size), size * 2.4);
    for (let i = 0; i < count; i++) {
      const t = (Math.floor(i / 2) + 0.5) / (count / 2);
      if (fallen(t)) continue;
      const place = placeOn(frames, t);
      const out = around(place, (i % 2) * Math.PI + rng.range(-0.45, 0.45));
      const direction = out.clone().multiplyScalar(mix(0.5, 0.25, t) + ((i * 0.618) % 1) * 0.24 - 0.12).add(place.along).addScaledVector(wind, 0.15);
      // Neighbours never lie at the same angle, so their sides do not share a plane.
      const roll = (((Math.floor(i / 2) * 0.382) % 1) - 0.5) * 1.0;
      const face = around(place, Math.PI / 2 + roll + (i % 2) * 0.23);
      const long = 0.011 * grain * mix(1, 0.75, t);
      addHusk(sheet, { at: place.at.clone().addScaledVector(out, 0.0004), direction, face, length: long, width: 0.0036 * grain, awn: simple ? 0 : 0.034 * size * rng.range(0.8, 1.2), tint: colour(), simple });
    }
    return;
  }

  // Open branches in whorls that get shorter to the top. The husks hang at their ends.
  const whorls = simple ? 4 : 8;
  const branches = Math.max(5, Math.min(Math.round(husks / (simple ? 2 : 5)), simple ? 8 : 24));
  const perBranch = Math.max(1, Math.floor(husks / branches));
  const each = Math.min(perBranch, simple ? 2 : 6);
  const grain = size * Math.min(Math.sqrt(110 / (each * branches)), simple ? 2.6 : 1.6);
  for (let b = 0; b < branches; b++) {
    const t = Math.pow(((b % whorls) + rng.range(0, 0.35)) / whorls, 0.9);
    const place = placeOn(frames, t);
    const out = around(place, (b % whorls) * 2.4 + Math.floor(b / whorls) * 2.1 + rng.range(-0.35, 0.35));
    const reach = length * mix(0.42, 0.1, t) * rng.range(0.75, 1.15);
    const line = [place.at.clone()];
    const heading = out.clone().multiplyScalar(0.8).add(place.along).normalize();
    for (let i = 1; i <= 3; i++) {
      heading.addScaledVector(DOWN, 0.22).addScaledVector(wind, 0.18).normalize();
      line.push(line[i - 1]!.clone().addScaledVector(heading, reach / 3));
    }
    stems.tube(line, (s) => (simple ? 0.0013 : 0.0006) * size * (1 - 0.4 * s), { sides: 3, crease: 180, ends: [false, true] });
    const twig = framesOf(line);
    for (let k = 0; k < each; k++) {
      const s = each === 1 ? 1 : 0.35 + (0.65 * k) / (each - 1);
      if (fallen(s)) continue;
      const spot = placeOn(twig, s);
      const away = around(spot, k * 2.6 + b).multiplyScalar(0.55).add(spot.along).addScaledVector(DOWN, 0.45);
      addHusk(sheet, { at: spot.at, direction: away, face: spot.up, length: 0.0078 * grain * rng.range(0.85, 1.15), width: 0.0026 * grain, awn: simple ? 0 : 0.007 * size, tint: colour(), simple });
    }
  }
}
