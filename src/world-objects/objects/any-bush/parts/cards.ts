import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Sprays } from "../../../kit/spray.ts";
import type { Tint } from "../../../kit/shape.ts";
import { twigVars, type TwigVars } from "../../../kit/twig.ts";
import { clamp, lerp, type Form, type Spot, type V } from "./form.ts";
import type { Branch } from "./grow.ts";
import type { Tone } from "./leaves.ts";

const UP = new MATHS.Vector3(0, 1, 0);
/** Close bushes share one picture. */
const stepped = (value: number, step: number) => Number((step ** Math.round(Math.log(value) / Math.log(step))).toPrecision(3));
const lengthOf = (path: readonly V[]) => path.reduce((sum, p, i) => sum + (i ? p.distanceTo(path[i - 1]!) : 0), 0);
function pointAt(path: readonly V[], t: number): V {
  const place = clamp(t) * (path.length - 1);
  const low = Math.min(Math.floor(place), path.length - 2);
  return path[low]!.clone().lerp(path[low + 1]!, place - low);
}

export interface CardLook {
  leaf: number;
  leafWidth: number;
  tip: number;
  spread: number;
  season: number;
  cover: number;
  droop: number;
  thin: number;
  bark: string;
  flower: string;
  flowers: number;
  petals: number;
  head: number;
  berry: string;
  berries: number;
  bunch: number;
}

/** The picture of this bush: its twigs, one head of its flowers and one bunch of its berries. */
export function cardVars(look: CardLook, twigs: readonly Branch[]): TwigVars {
  const lengths = twigs.map(({ path }) => lengthOf(path)).sort((a, b) => a - b);
  const [head, bunch] = [look.flowers > 0.005 ? look.head : 0, look.berries > 0.005 ? look.bunch : 0];
  const rows = 3 + Math.round(look.droop * 2) + (head > 0 ? 1 : 0) + (bunch > 0 ? 1 : 0);
  const leaf = stepped(look.leaf, 1.12);
  const metres = stepped(Math.max(leaf * 3 * rows, (lengths[Math.floor(lengths.length * 0.95)] ?? 0) / 1.4), 1.12);
  return twigVars({
    metres, rows, leaf: Math.max(leaf, metres / 45), wide: look.leafWidth, tip: Math.round(look.tip * 4) / 4, mixed: Math.round((look.spread * 0.6 + clamp((look.season - 0.6) * 3) * 1.4) * 4) / 4,
    cover: look.cover < 0.02 ? 0 : clamp(Math.round(look.cover * 11) / 10, 0.2, 1), weep: Math.round(look.droop * 3) / 5, thick: clamp(look.thin * 2, metres * 0.003, metres * 0.009),
    bark: look.bark, other: look.flower, berry: look.berry, petals: look.petals, head, bunch,
  });
}

export interface CardOptions {
  cover: number;
  clip: number;
  ends: number;
  droop: number;
  /** Metres from the outline to the dark core, or null without one. */
  gap: number | null;
  box: MATHS.Box3 | null;
  /** Triangles for all of them. */
  budget: number;
  /** Autumn: whole twigs turn. */
  late: boolean;
  vars: TwigVars;
  tone: Tone;
}

/** Any direction that stands straight on the twig, near to the wanted one. */
function sideOf(way: V, wanted: V): V {
  const side = wanted.clone().cross(way);
  if (side.lengthSq() < 0.02) side.set(way.y, way.z, way.x).cross(way);
  return side.normalize();
}

/** The twigs of the bush, and more of them over the core until the outline is closed, each as one bent card. */
export function addTwigCards(form: Form, twigs: readonly Branch[], o: CardOptions, rng: Rng, sprays: Sprays): void {
  const { vars, tone } = o;
  const { metres, leaf } = vars;
  const plain = vars.cover === 0;
  const roundAt = (p: V) => form.normalAt(p).lerp(UP, 0.25);
  const tintAt = (p: V, normal: V, own: Rng): Tint => {
    if (plain) return [1.3, 1.3, 1.3];
    // Before autumn one brown leaf is no reason for a brown twig.
    const [red, green, blue] = tone.at(p, normal, o.late ? own : null);
    const light = own.range(0.84, 1.14);
    return [red * light * own.range(0.95, 1.06), green * light, blue * light];
  };
  const place = (path: V[], own: Rng, { row, sheets, face, light = 1 }: { row: number; sheets: number; face: V; light?: number }) => {
    for (const p of path) p.y = Math.max(p.y, 0.004 + own.range(0, 0.01));
    const long = lengthOf(path);
    if (long < metres * 0.02) return;
    const tip = path.at(-1)!;
    const [r, g, b] = tintAt(tip, roundAt(tip), own);
    const tint: Tint = [r * light, g * light, b * light];
    sprays.add({
      path, across: sideOf(tip.clone().sub(path[0]!).normalize(), face), row, sheets, open: 1.35, tint, foot: plain ? tint : [tint[0] * 0.6, tint[1] * 0.6, tint[2] * 0.6],
      scale: clamp(long / metres, 0.8, 1.45), normal: roundAt,
    });
  };
  const each = plain || o.droop > 0.6 ? 1 : clamp(Math.floor((o.budget * (o.gap === null ? o.cover : 0.6)) / Math.max(twigs.length, 1) / 4), 1, 6);
  twigs.forEach(({ path, level }, i) => {
    const own = rng.fork(`twig ${i}`);
    const tip = path.at(-1)!;
    const dead = tone.deadAt(tip);
    if (sprays.triangles > o.budget - 8 || (!plain && own.chance(dead * 0.75))) return;
    const isShoot = level === 9;
    const line = [0, 0.5, 1].map((t) => pointAt(path, t));
    const way = line[2]!.clone().sub(line[1]!).normalize();
    // A clipped bush ends where the shears went.
    line[2]!.addScaledVector(way, leaf * lerp(0.6, -0.2, o.clip));
    const face = roundAt(tip).add(new MATHS.Vector3(own.range(-0.6, 0.6), own.range(-0.2, 0.6), own.range(-0.6, 0.6)));
    place(line, own, { row: isShoot ? 2 : i % 2, sheets: 2, face });
    if (isShoot) return;
    // More twigs that leave this one on its way.
    for (let k = 1; k < Math.floor(each / 2); k++) {
      const start = pointAt(path, own.range(0.15, 0.7));
      const turned = way.clone().addScaledVector(new MATHS.Vector3(own.range(-1, 1), own.range(-0.5, 0.9) - o.droop, own.range(-1, 1)), 0.9).normalize();
      const long = Math.min(metres * own.range(0.4, 0.8), Math.max(lengthOf(path), leaf * 3) * 0.9);
      // It stays in the outline of the bush.
      const reach = form.depthAt(start.clone().addScaledVector(turned, long)) > 1.08 ? long * 0.55 : long;
      place([0, 0.55, 1].map((t) => start.clone().addScaledVector(turned, reach * t).add(new MATHS.Vector3(0, -o.droop * reach * 0.5 * t * t, 0))), own, { row: o.gap === null ? 2 : k % 3, sheets: 2, face });
    }
  });
  if (o.gap === null || plain) return;
  const rest = Math.floor((o.budget - sprays.triangles) / 4);
  // Enough to close the outline three times is enough.
  const size = Math.min(o.gap * 1.6 + leaf * 1.6, metres);
  const count = Math.min(rest, Math.ceil((form.area * 3.2 * o.cover) / (size * (metres / vars.rows) * 0.8)));
  if (count < 1) return;
  form.spots(count, rng.fork("cover"), { under: 0.12, end: 0.7 }).forEach(({ at, normal }, i) => {
    const own = rng.fork(`cover ${i}`);
    if (own.chance(tone.deadAt(at) * 0.85)) return;
    const cut = o.ends * clamp((Math.abs(normal.x) - 0.75) * 5);
    const gap = o.gap! * (1 - cut);
    const drift = new MATHS.Vector3(own.range(-1, 1), own.range(-0.45, 1), own.range(-1, 1));
    drift.addScaledVector(normal, -drift.dot(normal)).normalize();
    const base = at.clone().addScaledVector(normal, -gap - leaf * 0.25 * (1 - cut)).addScaledVector(drift, -size * 0.4);
    o.box?.clampPoint(base, base);
    const lift = gap + leaf * lerp(own.range(0, 0.55), own.range(-0.3, 0.05), o.clip);
    const end = base.clone().addScaledVector(drift, size * own.range(0.7, 0.95)).addScaledVector(normal, lift);
    end.y -= o.droop * size * 0.5;
    const middle = base.clone().lerp(end, 0.5).addScaledVector(normal, size * 0.1);
    const face = normal.clone().add(new MATHS.Vector3(own.range(-0.45, 0.45), own.range(-0.1, 0.5), own.range(-0.45, 0.45)));
    place([base, middle, end], own, { row: i % 2, sheets: 1, face });
  });
}

/** Flower heads or bunches of berries: each is a small dome with the picture of the real one. */
export function addDomes(spots: readonly Spot[], { row, size, hang, vars }: { row: number; size: number; hang: number; vars: TwigVars }, rng: Rng, sprays: Sprays): void {
  const { metres, rows } = vars;
  const scale = size / (metres / rows);
  spots.forEach(({ at, normal }, i) => {
    const own = rng.fork(`dome ${i}`);
    const way = normal.clone().add(new MATHS.Vector3(own.range(-0.35, 0.35), own.range(0.1, 0.6) * (1 - hang), own.range(-0.35, 0.35))).normalize();
    const side = sideOf(way, new MATHS.Vector3(own.range(-1, 1), own.range(-1, 1), own.range(-1, 1)));
    const along = side.clone().cross(way).normalize();
    const grown = own.range(0.8, 1.12);
    const half = (size / 2) * grown;
    const centre = at.clone().addScaledVector(way, half * lerp(0.2, 0.45, hang) + vars.leaf * lerp(-0.1, 0.3, hang));
    centre.y = Math.max(centre.y - half * hang * 0.8, half * 0.7);
    const path = [-1, 0, 1].map((t) => centre.clone().addScaledVector(along, t * half * 0.92).addScaledVector(way, t === 0 ? half * 0.5 : -half * 0.3));
    const shade = own.range(0.88, 1.08);
    sprays.add({ path, across: side, row, sheets: 1, fold: way.y >= 0 ? -0.6 : 0.6, tint: [shade, shade, shade], scale: scale * grown, normal: (p) => p.clone().sub(centre).addScaledVector(way, half * 0.9) });
  });
}
