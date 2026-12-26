/** The trunk of the kit in any pose: it hangs, its tip curls, or it is raised over the head. */
import * as MATHS from "../../../maths/index.ts";
import { clamp, mix, smooth, type V3 } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import { type HeadFrame, type Trunk, trunkOf } from "../../../kit/creature.ts";
import type { HeadLines } from "../../../kit/species.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { CaughtClay } from "./caught.ts";
import type { Grid } from "./head.ts";

export interface TrunkForm {
  /** 1 reaches the ground. */
  length: number;
  thickness: number;
  /** Its end: -1 rolls in to the mouth, 1 turns up ahead. */
  curl: number;
  /** 0 hangs and 1 is held up over the head. */
  raise: number;
  aside: number;
}
export interface PosedTrunk extends Omit<Trunk, "add"> {
  /** Without its tip it ends round. `least` is the smallest half width. */
  add: (clay: Clay, least?: number, hasTip?: boolean) => number;
  /** The same trunk when it hangs. */
  hanging: Trunk;
  /** How it is turned at a place against the one that hangs. */
  turnAt: (t: number) => MATHS.Quaternion;
  /** Around this way it bends ahead and back. */
  side: V3;
}

/** Up in the bow of an S, as an elephant smells the wind: how far each part is turned ahead from hanging down, in even steps from the head to the tip. */
const RAISED = [0, 0.42, 1, 1.6, 2.05, 2.35, 2.5, 2.42, 2.1] as const;
const raisedAt = (t: number) => {
  const at = clamp(t) * (RAISED.length - 1);
  const i = Math.min(Math.floor(at), RAISED.length - 2);
  return mix(RAISED[i]!, RAISED[i + 1]!, at - i);
};
const STEPS = 64;
/** So many units before its end the clay of the trunk stops. */
const TIP = 34;

/** What the trunk hangs between: the ground, and the front legs and the lower lip as balls. */
export interface Around {
  floor: number;
  /** `after` is the part of the trunk that may lie against it. */
  balls: readonly { at: V3; radius: number; after?: number }[];
}
interface Ring {
  t: number;
  radius: number;
}
/** The least angle of swinging ahead with which the trunk is clear of legs and lip. */
function clearSwing(balls: Around["balls"], middleAt: (ahead: number) => (t: number) => V3, rings: readonly Ring[]): number {
  const isClear = (ahead: number) => {
    const middle = middleAt(ahead);
    return rings.every((ring) => { const place = middle(ring.t); return balls.every(({ at, radius, after = 0 }) => ring.t < after || at.distanceTo(place) > radius + ring.radius); });
  };
  if (isClear(0)) return 0;
  let [low, high] = [0, 0.1];
  while (high < 1 && !isClear(high)) [low, high] = [high, high + 0.1];
  for (let i = 0; i < 6; i++) { const middle = (low + high) / 2; if (isClear(middle)) high = middle; else low = middle; }
  return high;
}

export function trunkIn(frame: HeadFrame, lines: HeadLines, grid: Grid, form: TrunkForm, around: Around): PosedTrunk {
  const hanging = trunkOf(frame, lines, form.length, around.floor);
  const caught = new CaughtClay();
  hanging.add(caught);
  const rings = caught.runs.flatMap((run) => run.slices).filter((_, i) => i % 4 === 0).map(({ at, half }) => ({ t: hanging.along(at), radius: half * form.thickness }));
  const swing = clearSwing(around.balls, (ahead) => posedTrunk(hanging, grid, form, ahead).middle, rings);
  return posedTrunk(hanging, grid, form, swing);
}

function posedTrunk(hanging: Trunk, { axes: [fore, , side], unit }: Grid, { thickness, curl, raise, aside }: TrunkForm, swing: number): PosedTrunk {
  const turnAt = (t: number) => {
    // Before it rolls in to the mouth it swings ahead, clear of the legs.
    const ahead = (0.55 * Math.max(-curl, 0) + swing) * smooth(0.02, 0.4, t);
    const angle = raise * raisedAt(t) + ahead * (1 - raise) + curl * (1.9 + 0.8 * Math.max(-curl, 0)) * smooth(0.55, 1.06, t) * (1 - 0.4 * raise);
    return new MATHS.Quaternion().setFromAxisAngle(fore, -aside * 0.75 * smooth(0.05, 0.9, t)).multiply(new MATHS.Quaternion().setFromAxisAngle(side, angle));
  };
  const points = [hanging.middle(0)];
  for (let i = 0; i < STEPS; i++) points.push(hanging.middle((i + 1) / STEPS).sub(hanging.middle(i / STEPS)).applyQuaternion(turnAt((i + 0.5) / STEPS)).add(points[i]!));
  const middle = (t: number) => {
    const at = clamp(t) * STEPS;
    const i = Math.min(Math.floor(at), STEPS - 1);
    return points[i]!.clone().lerp(points[i + 1]!, at - i);
  };
  return {
    hanging, middle, turnAt, side, long: hanging.long,
    along(place) {
      let [best, nearest] = [0, Infinity];
      for (let i = 0; i < STEPS; i++) {
        const [a, step] = [points[i]!, points[i + 1]!.clone().sub(points[i]!)];
        const t = clamp(place.clone().sub(a).dot(step) / step.lengthSq());
        const far = step.multiplyScalar(t).add(a).distanceToSquared(place);
        if (far < nearest) [best, nearest] = [(i + t) / STEPS, far];
      }
      return best;
    },
    add(clay: Clay, least = 0, hasTip = true) {
      const caught = new CaughtClay();
      hanging.add(caught);
      const part = clay.part(caught.melt * 1.8);
      // The tip is a form of its own, and the clay ends inside of it.
      clay.run(caught.runs.flatMap(({ slices }) => slices).filter(({ at }, i) => i % 2 === 0 && (!hasTip || hanging.along(at) < 1 - TIP / hanging.long * unit)).map((slice) => {
        const t = hanging.along(slice.at);
        const turn = turnAt(t);
        const to = (way: V3) => way.clone().applyQuaternion(turn);
        return { ...slice, at: middle(t), up: to(slice.up), side: to(slice.side), over: Math.max(slice.over * thickness, least), under: Math.max(slice.under * thickness, least), half: Math.max(slice.half * thickness, least) };
      }));
      return part;
    },
  };
}

/** From inside the trunk over a last fold to the lip and down into the nostrils: how far ahead of the end, and how wide. */
const RINGS = [[-36, 1.04], [-29, 1.19], [-24, 1.205], [-18, 1.17], [-12, 1.13], [-7, 1.1], [-2, 1.075], [2.5, 1.05], [5.5, 1], [8, 0.92], [8.8, 0.82], [8, 0.72], [6, 0.62], [3.5, 0.5], [1, 0.38], [0, 0.25], [0, 0.1]] as const;
export interface TipLook {
  isAsian: number;
  thickness: number;
  detail: number;
  tint: (at: V3, normal: V3, shade: number) => Tint;
}
/** The tip: a thick lip around two nostrils, with a finger above, and in an African elephant a second one below. */
export function addTip(skin: Skin, { middle, turnAt, long }: PosedTrunk, { axes: [fore, , side], unit }: Grid, { isAsian, thickness, detail, tint }: TipLook): void {
  const count = Math.max(Math.round(28 * detail), 8);
  const size = unit * thickness;
  const shades = new Map<V3, readonly [out: V3, shade: number]>();
  const rings = RINGS.map(([far, wide], row) => {
    const t = 1 + (far * unit) / long;
    const at = middle(t);
    const way = middle(Math.min(t, 1)).sub(middle(Math.min(t, 1) - 0.03)).normalize();
    if (far > 0) at.addScaledVector(way, far * unit);
    const turned = side.clone().applyQuaternion(turnAt(t));
    const across = turned.addScaledVector(way, -turned.dot(way)).normalize();
    const up = across.clone().cross(way).normalize();
    if (up.dot(fore.clone().applyQuaternion(turnAt(t))) < 0) up.negate();
    // 1 on the lip, less on both sides of it.
    const onLip = smooth(-8, 7, far) * (row > 10 ? smooth(0.3, 0.75, wide) : 1);
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const [y, z] = [Math.cos(angle) * wide, Math.sin(angle) * wide];
      const [above, below] = [Math.exp(-((angle > Math.PI ? angle - Math.PI * 2 : angle) ** 2) / 0.2), Math.exp(-((angle - Math.PI) ** 2) / 0.22) * mix(1, 0.15, isAsian)];
      const pit = row > 10 ? Math.exp(-(((Math.abs(z) - 0.36) / 0.21) ** 2) - (y / 0.34) ** 2) : 0;
      const place = at.clone().addScaledVector(up, y * 16 * size).addScaledVector(across, z * 17.5 * size)
        .addScaledVector(way, (onLip * (above * 15 + below * 9) - pit * 13) * size).addScaledVector(up, -onLip * (above * 4 - below * 3) * size);
      const out = up.clone().multiplyScalar(y).addScaledVector(across, z).normalize();
      shades.set(place, [out, pit * 0.9 + (row > 11 ? 0.25 : 0) + (row < 2 ? 0.3 : 0)]);
      return place;
    });
  });
  skin.loft(rings, { crease: 180, ends: [false, true], tint: (at) => { const [out, shade] = shades.get(at as V3) ?? [fore, 0.3]; return tint(at as V3, out, shade); } });
}

/** A bundle of fresh grass that the tip is wrapped around. */
export function addGrass(skin: Skin, { middle }: PosedTrunk, { axes: [fore, over, side], unit }: Grid, { amount, detail }: { amount: number; detail: number }, rng: Rng): void {
  const count = Math.round(46 * amount * mix(0.4, 1, detail));
  if (count < 1) return;
  const grip = middle(0.965);
  const lie = side.clone().multiplyScalar(0.9).addScaledVector(fore, 0.45).normalize();
  for (let i = 0; i < count; i++) {
    const [a, b] = [rng.range(-1, 1), rng.range(-1, 1)];
    const at = grip.clone().addScaledVector(fore, a * 9 * unit).addScaledVector(over, (b * 7 - 15) * unit);
    const long = rng.range(26, 52) * unit * mix(0.7, 1, amount);
    const [fan, sink] = [rng.range(-0.34, 0.34), rng.range(0.14, 0.42)];
    const path = [-0.5, -0.2, 0.15, 0.5, 0.8, 1].map((t) => at.clone().addScaledVector(lie, t * long).addScaledVector(fore, fan * t * long).addScaledVector(over, -sink * t * t * long));
    const green = rng.range(0.75, 1.15);
    skin.tube(path, (t) => 1.15 * unit * (1 - 0.8 * t), { sides: 3, tint: (_, t) => [mix(0.33, 0.2, t) * green, mix(0.36, 0.27, t) * green, 0.09 * green] });
  }
}
