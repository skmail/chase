/** Loose sticks, small twigs with side shoots, and needles in pairs. */
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { growPath, type Limb } from "./branch.ts";
import { clamp, closeWithTip, Form, mix, tubeOf, type V3, v3 } from "./form.ts";
import { bladeOf } from "./leaves.ts";
import { type Pile, type Places, shareOf } from "./pile.ts";
import { steps, type Spec } from "./spec.ts";
import { addLimb, sidesFor, type Skins } from "./timber.ts";

/** How a long thing lies: along the scatter, or any way. */
export const headingOf = (s: Spec, rng: Rng): number => rng.range(-1, 1) * s.turned * (Math.PI / 2) + (rng.chance(0.5) ? Math.PI : 0);
const wayOf = (heading: number): V3 => v3(Math.cos(heading), 0, Math.sin(heading));

/** Moves a path so that its middle lies at this place. */
function centre(points: readonly V3[], { x, z }: { x: number; z: number }): void {
  const middle = points.reduce((sum, p) => sum.add(p), v3(0, 0, 0)).divideScalar(points.length);
  for (const p of points) p.set(p.x - middle.x + x, p.y - middle.y, p.z - middle.z + z);
}

export function addSticks(skins: Skins, s: Spec, places: Places, pile: Pile): void {
  for (let i = 0; i < s.sticks; i++) {
    const rng = s.rng.fork(`stick ${i}`);
    const size = mix(1, rng.range(0.4, 1.45), s.stickMixed);
    const length = s.stickLength * size;
    const radius = Math.min((s.stickThick / 2) * mix(1, size, 0.6) * rng.range(0.85, 1.12), length * 0.07);
    const heading = headingOf(s, rng);
    const segments = steps(s.detail, 14, 4);
    const bend = s.stickBend * rng.range(0.45, 1.25) * (rng.chance(0.5) ? 1 : -1);
    const points = growPath({ from: v3(0, 0, 0), heading: heading - bend / 2, rise: 0, length, segments, bend, crook: 0.2 + s.stickBend * 0.45 }, rng);
    const taper = rng.range(0.55, 0.9);
    const radii = points.map((_, k) => radius * mix(1, taper, k / segments));
    // It rolls off the others, to the lower one of two places.
    const share = shareOf(s.sticks) * 0.85;
    const rests = [places.any(rng, share), places.any(rng, share)].map((spot) => {
      centre(points, spot);
      return { spot, ...pile.rest(points, radii, wayOf(heading)) };
    });
    const { spot, settle } = rests.reduce((best, one) => (one.lift < best.lift ? one : best));
    centre(points, spot);
    for (const p of points) settle(p);
    // What falls on it lies on its moss.
    pile.addRound(points, radii.map((r) => r + s.moss * Math.min(s.mossThick, r * 0.6) * 0.6));
    const limb: Limb = { points, radii, level: 0, end: "snapped" };
    addLimb(skins, limb, { ...s, knots: Math.min(s.knots, 2), splinters: s.splinters * 0.8 }, rng.fork("mesh"));
    if (s.stubs > 0 && s.detail > 0.4) addStub(skins, limb, s, rng.fork("stub"));
  }
}

function addStub(skins: Skins, parent: Limb, s: Spec, rng: Rng): void {
  if (!rng.chance(clamp(s.stubs / 6, 0.15, 0.9))) return;
  const at = rng.int(2, parent.points.length - 3);
  const [from, next] = [parent.points[at]!, parent.points[at + 1]!];
  const radius = parent.radii[at]! * 0.42;
  const heading = Math.atan2(next.z - from.z, next.x - from.x) + (rng.chance(0.5) ? 1 : -1) * s.sideAngle;
  const points = growPath({ from, heading, rise: rng.range(0.1, 0.7), length: parent.radii[at]! * rng.range(2.6, 5), segments: 3, bend: 0.2, crook: 0.2 }, rng);
  addLimb(skins, { points, radii: points.map((_, k) => radius * mix(1.25, 0.8, k / 3)), level: 1, end: "snapped", root: { limb: parent, at } }, s, rng);
}

/** Thin twigs bend over what lies below them. */
export function addTwigs(skins: Skins, s: Spec, places: Places, pile: Pile): void {
  for (let i = 0; i < s.twigs; i++) {
    const rng = s.rng.fork(`twig ${i}`);
    const length = s.twigLength * rng.range(0.4, 1.35);
    const radius = Math.min((s.twigThick / 2) * rng.range(0.7, 1.2), length * 0.05);
    const segments = steps(s.detail, 8, 2);
    const twig = (from: V3, heading: number, long: number, thick: number, ends: number): Limb => {
      const points = growPath({ from, heading, rise: 0, length: long, segments: ends, bend: rng.range(-0.7, 0.7), crook: 0.55 }, rng);
      return { points, radii: points.map((_, k) => thick * mix(1, 0.42, k / ends)), level: 1, end: "tip" };
    };
    const heading = headingOf(s, rng);
    const main = twig(v3(0, 0, 0), heading, length, radius, segments);
    centre(main.points, places.any(rng, shareOf(s.twigs)));
    main.isLoose = true;
    const limbs = [main];
    // Each lies a little deeper or higher than the others.
    const low = rng.range(0, 0.3);
    pile.drape(main.points, main.radii);
    main.points.forEach((p, k) => (p.y -= main.radii[k]! * low));
    for (let k = 0; k < Math.round(s.twigForks * rng.range(0.4, 1.3) * mix(0.3, 1, s.detail)); k++) {
      const at = rng.int(1, segments - 1);
      const shoot = twig(main.points[at]!, heading + (rng.chance(0.5) ? 1 : -1) * rng.range(0.5, 1), length * rng.range(0.22, 0.5), main.radii[at]! * 0.7, Math.max(segments - 3, 2));
      pile.drape(shoot.points, shoot.radii, 1);
      limbs.push(shoot);
    }
    for (const [k, limb] of limbs.entries()) {
      // With three or four sides it is not so high as it is round.
      const flat = Math.cos(Math.PI / sidesFor(limb.radii[1]!, s.detail));
      pile.addRound(limb.points, limb.radii.map((r) => r * flat));
      addLimb(skins, limb, s, rng.fork(`mesh ${k}`));
    }
  }
}

/** A place where a stiff needle lies on something with its whole length. */
function flatFor(places: Places, pile: Pile, { heading, length, share }: { heading: number; length: number; share: number }, rng: Rng): { x: number; z: number } | undefined {
  const way = wayOf(heading);
  for (let i = 0; i < 8; i++) {
    const at = places.any(rng, share);
    const highs = [0, 0.25, 0.5, 0.75, 1].map((t) => pile.height(at.x + way.x * length * t, at.z + way.z * length * t));
    if (Math.max(...highs) - Math.min(...highs) < length * 0.16) return at;
  }
  return undefined;
}

/** A needle with a ridge above and open below, where it lies on the ground. */
function cardOf(points: readonly V3[], radii: readonly number[]): Form {
  const form = new Form();
  const way = points.at(-1)!.clone().sub(points[0]!).normalize();
  const side = v3(-way.z, 0, way.x).normalize();
  const plain: Tint = [1, 1, 1];
  let along = 0;
  for (const [k, p] of points.entries()) {
    if (k > 0) along += p.distanceTo(points[k - 1]!);
    const r = radii[k]! * (k === points.length - 1 ? 0.5 : 1);
    for (const [x, y] of [[1, -0.7], [0, 0.8], [-1, -0.7]] as const) form.point(p.clone().addScaledVector(side, x * r).add(v3(0, y * r, 0)), x * r * 1.4, along, plain);
  }
  for (let k = 0; k + 1 < points.length; k++) for (const c of [0, 1]) form.quad(k * 3 + c, k * 3 + c + 3, k * 3 + c + 4, k * 3 + c + 1);
  return form;
}
function solidOf(points: readonly V3[], radii: readonly number[], rng: Rng): Form {
  const tube = tubeOf(points, radii, { sides: 3, shift: [0, 0], roll: rng.range(0, 6), tint: () => [1, 1, 1] });
  closeWithTip(tube, radii[0]! * 0.6, 3);
  closeWithTip(tube, radii[0]! * 0.5, 3, -1);
  return tube.form;
}

/** Dry needles: of pines two from one short sheath, of spruces and firs single ones. */
export function addNeedles(skin: Skin, s: Spec, places: Places, pile: Pile): void {
  const radius = 0.00055 * s.fat * s.size;
  for (let i = 0; i < s.needles; i++) {
    const rng = s.rng.fork(`needle ${i}`);
    const heading = rng.range(0, Math.PI * 2);
    const length = s.needleLength * rng.range(0.7, 1.15);
    const tone = rng.range(0.75, 1.2);
    const tint: Tint = [tone * s.needle[0], tone * s.needle[1], tone * s.needle[2]];
    const at = flatFor(places, pile, { heading, length, share: shareOf(s.needles) }, rng);
    if (!at) continue;
    const open = rng.range(0.03, 0.34);
    for (const side of rng.chance(s.needlePairs) ? [1, -1] : [1]) {
      const own = heading + side * open * 0.5;
      const from = v3(at.x - Math.sin(heading) * side * radius * 0.9, 0, at.z + Math.cos(heading) * side * radius * 0.9);
      const points = growPath({ from, heading: own, rise: 0, length: length * rng.range(0.93, 1), segments: steps(s.detail, s.needleLength > 0.03 * s.size ? 4 : 2, 1), bend: rng.range(-0.3, 0.3), crook: 0 }, rng);
      const radii = points.map((_, k) => radius * (k === points.length - 1 ? 0.45 : 1));
      // A needle is stiff. None lies quite flat, and none quite as another one.
      const { settle } = pile.rest(points, radii.map((r) => r * 0.5), wayOf(own));
      const tilt = rng.range(-1.1, 0.2) * radius;
      points.forEach((p, k) => {
        settle(p);
        p.y += (tilt * k) / points.length;
      });
      const form = s.strands ? cardOf(points, radii) : solidOf(points, radii, rng);
      const picture = bladeOf(s, rng.range(0, 1), length * 1.1);
      for (const [k, uv] of form.uvs.entries()) {
        [uv[0], uv[1]] = picture(uv[0], uv[1]);
        form.tints[k] = tint;
      }
      form.addTo(skin);
      // One of them lies on the other.
      if (side === 1) pile.addRound(points, radii.map((r) => r * 0.6));
    }
  }
}
