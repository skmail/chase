/** Limbs, sticks and twigs as meshes: bark with knots, bare wood where the bark is gone, broken ends, moss, and small shelf fungi. */
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { cloudAt } from "../../../kit/soil.ts";
import type { Limb } from "./branch.ts";
import { clamp, closeWithTip, coverForm, ease, Form, LIP, mix, scaled, tubeOf, type Tube, type V3, v3 } from "./form.ts";
import { bladeOf } from "./leaves.ts";
import { addBreak, addShards, deepOf, raggedBark, type Break } from "./snap.ts";
import { steps, type Spec } from "./spec.ts";

export interface Skins {
  bark: Skin;
  wood: Skin;
  moss: Skin;
  /** Leaves, and thin things that are cut from the same picture: needles and shoots of moss. */
  leaf: Skin;
  /** Cones, and thin twigs. */
  cone: Skin;
}
/** Thinner wood than this has no moss, no shards and no bark that comes off, in metres. */
const THIN = 0.0055;
/** Up to this radius bark and torn wood are one piece. */
const JOINED = 0.02;

interface Knot {
  t: number;
  angle: number;
  size: number;
}
/** Lumps of the wood, swollen nodes and knots with a hollow in their middle. */
function shapeOf(limb: Limb, s: Spec, knots: readonly Knot[], rng: Rng): (t: number, angle: number) => number {
  const [a, b, c, d] = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6), rng.range(5, 9)];
  const rough = limb.level === 0 ? 1 : 0.6;
  return (t, angle) => {
    let reach = 1 + rough * (0.045 * Math.sin(angle * 2 + a + t * d) + 0.03 * Math.sin(angle * 3 + b - t * d * 2.3) + 0.035 * Math.sin(t * 31 + c));
    // The broken ends stay round, for the torn wood is fitted into them.
    if (s.rot > 0) reach -= rough * s.rot * 0.17 * clamp(Math.min(t, 1 - t) * 9 - 0.4) * ease(0.35, 0.95, Math.sin(angle * 1 + c + t * 11) * Math.sin(t * 17 + a));
    for (const knot of knots) {
      const away = Math.hypot((t - knot.t) * 26, Math.sin((angle - knot.angle) / 2) * 3.4) / knot.size;
      if (away < 2.4 && Math.cos(angle - knot.angle) > -0.4) reach += knot.size * (0.34 * Math.exp(-away * away * 1.4) - 0.2 * Math.exp(-away * away * 9));
    }
    return reach;
  };
}

export const sidesFor = (radius: number, detail: number): number => {
  const most = radius > 0.02 ? 26 : radius > 0.012 ? 18 : radius > 0.006 ? 12 : radius > 0.0028 ? 8 : 5;
  return Math.max(Math.round(mix(0.35, 1, clamp((detail - 0.2) / 0.8)) * most), radius > 0.006 ? 5 : 3);
};

/** The same patches of moss on everything: thick on what looks up, and never everywhere. */
export function mossAt(s: Spec): (at: V3, normal: V3) => number {
  return (at, normal) => {
    const patch = cloudAt(at.x * 17 + 50, at.y * 17, at.z * 17 + 50) * 0.6 + cloudAt(at.x * 47 + 9, at.y * 47, at.z * 47) * 0.4;
    return s.moss * 1.6 - 1.06 + normal.y * 0.72 + (patch - 0.5) * 1.6;
  };
}
/** Small cushions that grew together, 0 to 1. */
const lump = ({ x, y, z }: V3) => cloudAt(x * 38 + 7, y * 38, z * 38) * 0.68 + cloudAt(x * 84, y * 84 + 3, z * 84) * 0.32;

/** Single shoots that stand out of the moss, so its outline is soft and not cut. They are cards, and a light mesh keeps fewer and larger ones. */
export function addShoots(skin: Skin, moss: Form, s: Spec, rng: Rng): void {
  if (s.shoots <= 0) return;
  const { points, triangles, tints } = moss;
  const normals = moss.normals();
  let owed = rng.range(0, 1);
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
    const [p, q, r] = [points[a]!, points[b]!, points[c]!];
    owed += (q.clone().sub(p).cross(r.clone().sub(p)).length() / 2) * s.shoots;
    for (; owed >= 1; owed--) {
      const [u, v] = [rng.range(0, 1), rng.range(0, 1)];
      const [w1, w2] = u + v > 1 ? [1 - u, 1 - v] : [u, v];
      const root = p.clone().multiplyScalar(1 - w1 - w2).addScaledVector(q, w1).addScaledVector(r, w2);
      const way = normals[a]!.clone().add(v3(rng.range(-0.7, 0.7), rng.range(-0.1, 0.8), rng.range(-0.7, 0.7))).normalize();
      addShoot(skin, { root, way, long: s.size * rng.range(0.0024, 0.0066), wide: s.size * rng.range(0.0005, 0.0009), tint: scaled(tints[a]!, rng.range(0.85, 1.35)), turn: rng.range(0, 6) }, s);
    }
  }
}
interface Shoot {
  root: V3;
  way: V3;
  long: number;
  wide: number;
  tint: Tint;
  turn: number;
}
function addShoot(skin: Skin, { root, way, long, wide, tint, turn }: Shoot, s: Spec): void {
  const side = way.clone().cross(v3(0.31, 0.2, 0.93)).normalize().applyAxisAngle(way, turn);
  const foot = root.clone().addScaledVector(way, -0.3 * long);
  const tip = root.clone().addScaledVector(way, long).addScaledVector(side, long * 0.15);
  // They take a part of their light from the cushion.
  const light = side.clone().cross(way).multiplyScalar(turn > 3 ? 0.5 : -0.5).add(way).normalize();
  const picture = bladeOf(s, turn);
  const [low, high] = [scaled(tint, 0.62), scaled(tint, 1.3)].map((one): Tint => [one[0] * s.shoot[0], one[1] * s.shoot[1], one[2] * s.shoot[2]]) as [Tint, Tint];
  skin.triangle([foot.clone().addScaledVector(side, -wide), foot.clone().addScaledVector(side, wide), tip], [picture(-wide, 0), picture(wide, 0), picture(0, long * 1.3)], { normals: [light, light, light], tints: [low, low, high] });
}

/** Moss on a form. `most` keeps it thin on thin things. */
export function growMoss(skins: Pick<Skins, "moss" | "leaf">, under: Form, { s, most, rng }: { s: Spec; most: number; rng: Rng }): Form | undefined {
  if (s.moss <= 0.01) return undefined;
  const thick = Math.min(s.mossThick, most);
  const cover = coverForm(under, under.normals(), {
    amount: mossAt(s),
    rise: (amount, at) => thick * ease(-0.05, 0.45, amount) * (0.2 + 1.5 * lump(at)),
    tint: (at, amount) => {
      // Dark in the hollows, yellow on the cushions, and browner at its edge. A light mesh keeps mostly the edge, so it differs only a little.
      const high = lump(at);
      const light = mix(0.66, 1.2, high) * mix(0.92, 1, ease(0, 0.4, amount));
      const old = 1 - ease(0, 0.3, amount);
      const warm = cloudAt(at.x * 9 + 31, at.y * 9, at.z * 9) - 0.4;
      return [light * (1.02 + warm * 0.3 + old * 0.14), light * (1 - old * 0.04), light * (0.92 - warm * 0.2)];
    },
    rim: Math.max(Math.min(0.0012, thick * 0.25), s.film * 1.05),
  });
  cover.addTo(skins.moss);
  if (most > 0.004 * s.size) addShoots(skins.leaf, cover, s, rng);
  return cover;
}

/** What is left of the bark, as a skin of its own on bare wood. */
function addPeeled(skins: Skins, tube: Tube, limb: Limb, s: Spec, tint: Tint): Form {
  const { form } = tube;
  const normals = form.normals();
  const radius = Math.max(...limb.radii);
  const bark = coverForm(form, normals, {
    amount: ({ x, y, z }) => cloudAt(x * 11 + 3, y * 30, z * 11 + 8) * 0.62 + cloudAt(x * 34, y * 60 + 4, z * 34) * 0.38 - mix(-0.05, 0.82, s.peeled),
    rise: () => Math.max(Math.min(radius * 0.17, 0.0045), s.film),
    isSteep: true,
    tint: (_, amount) => scaled(tint, mix(0.7, 1, ease(0, 0.08, amount))),
    rim: Math.min(radius * 0.12, 0.0016),
  });
  bark.spareEdges();
  form.addTo(skins.wood, bark);
  return bark;
}

function breaksOf(limb: Limb, tube: Tube, s: Spec, { wood, sides, turn }: EndLook): Break[] {
  const last = tube.frames.length - 1;
  const radius = Math.max(...limb.radii.slice(1));
  const both = limb.level === 0 ? ([[0, -1], [last, 1]] as const) : ([[last, 1]] as const);
  return both.map(([ring, out]) => ({
    frame: tube.frames[ring]!, out, reach: (angle: number) => tube.reach(ring, angle), sides,
    ...(turn === undefined ? { fit: LIP * 0.93 } : { fit: radius < THIN ? 0.94 : LIP, rim: { points: tube.rims[out === 1 ? 1 : 0], turn } }),
    inside: tube.inside[out === 1 ? 1 : 0], splinters: s.splinters, slant: s.snapSlant, rot: s.rot, tint: wood,
  }));
}

/** Young bark is smoother and more red, and light catches single twigs. */
function barkTint(isThin: boolean, rng: Rng): Tint {
  const tone = rng.range(0.86, 1.12);
  return isThin ? [tone * 0.9, tone * 0.8, tone * 0.74] : [tone, tone, tone];
}
const knotsOn = (limb: Limb, s: Spec, rng: Rng): Knot[] =>
  limb.level > 0 ? [] : Array.from({ length: Math.round(s.knots) }, () => ({ t: rng.range(0.08, 0.92), angle: rng.range(0, 6.3), size: rng.range(0.6, 1.25) }));

interface EndLook {
  wood: Tint;
  sides: number;
  /** The torn wood joins the bark, and its first point lies at this angle. */
  turn?: number;
  rng: Rng;
}
/** Splinters, shards and the torn bark of the broken ends. */
function addEnds(skin: Skin, limb: Limb, tube: Tube, s: Spec, look: EndLook): void {
  const shards = look.turn !== undefined || s.detail < 0.4 || s.rot > 0.75 ? 0 : Math.round(5 * s.splinters * (1 - s.rot));
  for (const end of breaksOf(limb, tube, s, look)) {
    const fork = look.rng.fork(`end ${end.out}`);
    addBreak(skin, end, fork);
    addShards(skin, end, shards, fork);
  }
}

/** A thin twig as a bent sheet that is open below. A light mesh drops whole ones and makes the others wider, and never breaks them into pieces. */
function addSheer(skin: Skin, { points, radii }: Limb, s: Spec, rng: Rng): void {
  const form = new Form();
  const tint = scaled(s.twigTint, rng.range(0.82, 1.16));
  const columns = Math.max(...radii) > 0.0028 * s.size ? steps(s.detail, 3, 2) : 2;
  const [u, last] = [rng.range(0, 1), points.length - 1];
  let along = rng.range(0, 1);
  const ends = points[last]!.clone().sub(points[last - 1]!).normalize();
  const rows = [...points, points[last]!.clone().addScaledVector(ends, radii[last]! * 2)];
  for (const [k, p] of rows.entries()) {
    const way = rows[Math.min(k + 1, last + 1)]!.clone().sub(rows[Math.max(k - 1, 0)]!).normalize();
    const side = Math.abs(way.y) > 0.98 ? v3(1, 0, 0) : v3(-way.z, 0, way.x).normalize();
    const up = side.clone().cross(way);
    if (up.y < 0) up.negate();
    if (k > 0) along += p.distanceTo(rows[k - 1]!);
    const r = k > last ? radii[last]! * 0.2 : radii[k]! * (1 + 0.12 * Math.sin(k * 2.4 + u * 9));
    for (let c = 0; c <= columns; c++) {
      const angle = mix(-0.35, Math.PI + 0.35, c / columns);
      form.point(p.clone().addScaledVector(side, Math.cos(angle) * r).addScaledVector(up, Math.sin(angle) * r), u + angle * r, along, tint);
    }
  }
  for (let k = 0; k <= last; k++) for (let c = 0; c < columns; c++) form.quad(k * (columns + 1) + c, (k + 1) * (columns + 1) + c, (k + 1) * (columns + 1) + c + 1, k * (columns + 1) + c + 1);
  form.addTo(skin);
}

/** One limb, stick or twig. Nothing comes back for a thin twig. */
export function addLimb(skins: Skins, limb: Limb, s: Spec, rng: Rng): Tube | undefined {
  const radius = Math.max(...limb.radii.slice(1));
  if (s.strands && radius < THIN && limb.end === "tip") return void addSheer(skins.cone, limb, s, rng);
  return addRound(skins, limb, s, rng);
}
/** Neither moss nor loose bark grows where a limb still is inside the one that it comes from. */
function hideRoot({ root }: Limb, { form }: Tube): void {
  if (!root) return;
  const { points, radii } = root.limb;
  const from = points[root.at]!;
  const way = points[Math.min(root.at + 1, points.length - 1)]!.clone().sub(points[Math.max(root.at - 1, 0)]!).normalize();
  for (const [i, p] of form.points.entries()) {
    const out = p.clone().sub(from);
    if (out.addScaledVector(way, -out.dot(way)).length() < radii[root.at]! * 0.95) form.bare.add(i);
  }
}
/** The bark or the bare wood of a limb, open at its broken ends. */
function tubeFor(limb: Limb, s: Spec, { radius, isThin, tint }: { radius: number; isThin: boolean; tint: Tint }, rng: Rng): { tube: Tube; sides: number; turn?: number } {
  // Cushions of moss need more corners than bark.
  const sides = Math.round(sidesFor(radius, s.detail) * (limb.level > 0 ? 1 : 1 + Math.min(radius / 0.04, 1) * s.moss * 0.35 * s.detail));
  const knots = knotsOn(limb, s, rng);
  const ragged = raggedBark(radius, { splinters: s.splinters, room: limb.points[0]!.distanceTo(limb.points[1]!) }, rng);
  const isSnapped = limb.end === "snapped";
  const lip = isThin || !isSnapped ? 0 : deepOf(radius, s.snapSlant, s.rot);
  const roll = isThin ? rng.range(0, 6) : rng.range(-0.35, 0.35);
  // Only on a thick branch one looks between the bark and the torn wood.
  const isJoined = radius < JOINED || limb.level > 0;
  const tube = tubeOf(limb.points, limb.radii, {
    sides, roll, isJoined, lips: [limb.level === 0 ? lip : 0, lip], shift: [rng.range(0, 1), rng.range(0, 1)], shape: shapeOf(limb, s, knots, rng), tint: () => tint,
    ...(isSnapped && { ragged: (angle: number, end: 0 | 1) => (end === 1 || limb.level === 0 ? ragged(angle + end) : 0) }),
  });
  if (!isSnapped) closeWithTip(tube, limb.radii.at(-1)!, sides);
  if (limb.isLoose) closeWithTip(tube, limb.radii[0]!, sides, -1);
  hideRoot(limb, tube);
  return { tube, sides, ...(isJoined && { turn: Math.PI / 2 + roll }) };
}
function addRound(skins: Skins, limb: Limb, s: Spec, rng: Rng): Tube {
  const radius = Math.max(...limb.radii.slice(1));
  const isThin = radius < THIN;
  const tint = barkTint(isThin, rng);
  const wood: Tint = scaled([1, 0.97, 0.92], rng.range(0.86, 1.08));
  const peeled = isThin ? 0 : s.peeled;
  // Of all the bark nothing is left, not even crumbs.
  const isBare = peeled > 0.97;
  const isPeeled = peeled > 0.02;
  const { tube, ...ends } = tubeFor(limb, s, { radius, isThin, tint: isPeeled ? wood : tint }, rng);
  const under = isPeeled && !isBare ? addPeeled(skins, tube, limb, s, tint) : tube.form;
  const moss = isThin ? undefined : growMoss(skins, under, { s, most: radius * 0.6, rng: rng.fork("moss") });
  under.addTo(isBare ? skins.wood : skins.bark, moss);
  if (limb.end === "snapped") addEnds(skins.wood, limb, tube, s, { wood, ...ends, rng });
  return tube;
}

/** Shelf fungi in small tiers on the sides of a limb: half round plates with zones, one above the other. */
export function addBrackets(skin: Skin, tube: Tube, count: number, s: Spec, rng: Rng): void {
  const last = tube.frames.length - 1;
  const around = steps(s.detail, 18, 5);
  for (let i = 0; i < count; i += 4) {
    const ring = rng.int(Math.ceil(last * 0.12), Math.floor(last * 0.8));
    const { at, side, up, along } = tube.frames[ring]!;
    const isLeft = rng.chance(0.5);
    const foot = rng.range(-0.3, 0.05);
    // Each plate stands clear above the one below it.
    const step = Math.max(0.3, 0.52 * Math.min(1, 0.034 / tube.reach(ring, 0)));
    for (let k = 0; k < Math.min(4, count - i); k++) {
      const angle = foot + k * step;
      const own = isLeft ? Math.PI - angle : angle;
      const reach = tube.reach(ring, own);
      // In a tube the first direction looks to one side, and the second one down or up.
      const outward = side.clone().multiplyScalar(Math.cos(own)).addScaledVector(up, Math.sin(own) * Math.sign(up.y || 1));
      const size = Math.min(reach * rng.range(0.8, 1.25), 0.034) * mix(1.1, 0.7, k / 4);
      const root = at.clone().addScaledVector(outward, reach * 0.8).addScaledVector(along, (k % 2 === 0 ? 0.4 : -0.4) * size + rng.range(-0.25, 0.25) * size);
      const out = outward.clone().setY(rng.range(-0.3, -0.12)).normalize();
      const level = along.clone().cross(out).normalize();
      if (level.y < 0) level.negate();
      addPlate(skin, { root, out, along: level.clone().cross(out), level, size: size + reach * 0.2, around, tone: rng.range(0.85, 1.1), waves: rng.range(0, 6) });
    }
  }
}
interface Plate {
  root: V3;
  out: V3;
  along: V3;
  level: V3;
  size: number;
  around: number;
  tone: number;
  waves: number;
}
/** A plate from its lower side over the rim to its upper side: how far out, how high, and how light, in parts of its size. */
const PLATE = [[0, -0.3, 1.5], [0.5, -0.17, 1.7], [0.92, -0.05, 2], [1, 0.01, 2.4], [0.98, 0.06, 2.2], [0.86, 0.1, 1.2], [0.8, 0.105, 0.75], [0.69, 0.15, 1.15], [0.6, 0.155, 0.6], [0.47, 0.21, 0.95], [0.38, 0.215, 0.5], [0, 0.32, 0.45]] as const;
function addPlate(skin: Skin, { root, out, along, level, size, around, tone, waves }: Plate): void {
  const wave = (turn: number) => 1 + 0.07 * Math.sin(turn * 5 + waves) + 0.04 * Math.sin(turn * 9 + waves * 2);
  const rings = Array.from({ length: around + 1 }, (_, i) => {
    const turn = mix(-1.5, 1.5, i / around);
    const far = size * wave(turn);
    return PLATE.map(([reach, high]) =>
      root.clone().addScaledVector(out, Math.cos(turn) * reach * far).addScaledVector(along, Math.sin(turn) * reach * far * 1.1).addScaledVector(level, high * size + reach * size * 0.05 * Math.sin(turn * 5 + waves)));
  });
  const rows = new Map(rings.flatMap((ring) => ring.map((p, k) => [`${p.x} ${p.y} ${p.z}`, k] as const)));
  skin.loft(rings, { crease: 75, shift: [root.x * 7, root.z * 7], tint: ({ x, y, z }) => {
    const light = PLATE[rows.get(`${x} ${y} ${z}`) ?? 0]![2] * tone;
    // Pale parts are more grey than the brown zones.
    return [light * 0.82, light * mix(0.86, 1, clamp(light - 0.6)), light * mix(0.95, 1.35, clamp(light - 0.6))];
  } });
}
