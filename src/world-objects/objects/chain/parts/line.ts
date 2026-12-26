import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import { addClamp, addEnd, addPlate, addPost, type End, reachOf } from "./fittings.ts";
import { type Form, layOut, type Laid, type Lie } from "./lay.ts";
import { addLinks, type LinkForm } from "./links.ts";
import { addFray, addRope, addWhipping, eyeSplice, tied } from "./rope.ts";

type V = MATHS.Vector3;
export interface Skins {
  metal: Skin;
  dark: Skin;
  rope: Skin;
  twine: Skin;
}
export interface Plan extends Omit<Lie, "count" | "step" | "radius" | "bend" | "stiff" | "startAt" | "endAt"> {
  length: number;
  start: "nothing" | "ring" | "wall plate";
  end: End;
  fitting: number;
  detail: number;
  /** Triangles for the whole line. */
  budget: number;
}
export interface ChainPlan extends Omit<LinkForm, "budget"> {
  kind: "chain";
}
export interface RopePlan {
  kind: "rope";
  radius: number;
  lay: number;
  knots: number;
  whipping: boolean;
  fray: number;
}
interface Job {
  skins: Skins;
  plan: Plan;
  extras: Extras;
  rng: Rng;
}
export interface Extras {
  machinery: number;
  ornament: number;
  decay: number;
}
/** Where a load hangs or stands. */
export interface Spot {
  at: V;
  hangs: boolean;
}

const UP = new MATHS.Vector3(0, 1, 0);
const vec = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);
const level = (way: V) => (Math.hypot(way.x, way.z) < 1e-4 ? vec(1, 0, 0) : way.clone().setY(0).normalize());
/** The way into the line at its start, or back into it from its end, over a few points. */
const wayFrom = (points: readonly V[], isEnd: boolean, steps: number) => {
  const all = isEnd ? points.toReversed() : points;
  return all[Math.min(steps, all.length - 1)]!.clone().sub(all[0]!).normalize();
};
const lineOf = (plan: Plan, count: number, step: number, radius: number, bend: number, stiff: number): Lie => ({ ...plan, count, step, radius, bend, stiff });

/** The end fitting on the ground: it slopes down from the line until its far end lies there. */
function slope(way: V, height: number, end: End, bar: number): { along: V; side: V } {
  const flat = level(way);
  const down = Math.asin(Math.min(Math.max((height - bar * 1.9) / Math.max(reachOf(end, bar), bar), 0), 0.7));
  return { along: flat.clone().multiplyScalar(Math.cos(down)).addScaledVector(UP, -Math.sin(down)), side: UP.clone().cross(flat) };
}

/** What a theme adds around the line. */
function addAround({ skins, plan: { detail, form }, extras: { machinery, ornament, decay }, rng }: Job, points: readonly V[], radius: number): void {
  const spot = (share: number) => {
    const i = Math.min(Math.max(Math.round((points.length - 1) * share), 1), points.length - 2);
    return { at: points[i]!, along: points[i + 1]!.clone().sub(points[i - 1]!).normalize() };
  };
  const place = spot(form === "straight down" ? 0.3 : 0.9);
  if (machinery > 0.3) addClamp(skins.dark, place.at, place.along, radius * 1.02, { housing: true, beads: false, detail });
  if (ornament > 0.05) for (const share of ornament > 0.5 ? [0.2, 0.62] : [0.2]) addClamp(skins.dark, spot(share).at, spot(share).along, radius * 1.02, { housing: false, beads: true, detail });
  if (decay > 0.1) {
    const { at, along } = spot(0.46);
    addWhipping(skins.twine, at, along, { radius: radius * 0.92, long: radius * 3, twine: radius * 0.16, sides: detail > 0.5 ? 20 : 6 });
    addFray(skins.twine, at.clone().addScaledVector(along, radius * 1.7), along, { radius: radius * 0.3, amount: decay * 0.9, fine: detail > 0.5, lowest: 0 }, rng.fork("binding"));
  }
}

const hasTop = (form: Form) => form === "straight down" || form === "between two points";
const hangsFree = ({ form, lies }: Plan) => form === "between two points" || (form === "straight down" && lies < 0.03);
/** Away from the wall, the ceiling or the ground that holds the plate at the start. */
const wallOf = (form: Form) => (form === "straight down" ? vec(0, -1, 0) : form === "between two points" ? vec(0, 0, 1) : UP);

/** The plate or the ring at one end of the line, and the bar that the line holds. `into` leads into the line. */
function addStart({ skins, plan: { start, form, detail } }: Job, at: V, into: V, free: V, bar: number): void {
  if (start === "wall plate") addPlate(skins.dark, skins.metal, at, wallOf(form), hasTop(form) ? into : level(into), { bar, detail });
  else if (start === "ring") {
    const { along, side } = hasTop(form) ? { along: into.clone().negate(), side: free } : slope(into.clone().negate(), at.y, "ring", bar);
    addEnd(skins.metal, "ring", at, along, side, { bar, detail });
  }
}

function layChain({ plan, rng }: Job, link: ChainPlan, step: number, bar: number): Laid {
  let count = Math.max(Math.round(plan.length / step), 5);
  if (plan.form === "between two points") count += 1 - (count % 2);
  const upright = link.reach + link.wire;
  return layOut({
    ...lineOf(plan, count, step, link.reach * Math.SQRT1_2 + link.wire, 0.42 / step, 0),
    startAt: plan.start === "wall plate" && !hasTop(plan.form) ? bar * 5.3 : undefined,
    endAt: plan.end !== "nothing" && !hangsFree(plan) ? upright : undefined,
  }, rng.fork("lay"));
}

export function addChainLine(given: ChainPlan, job: Job): Spot {
  const { skins, plan, rng } = job;
  const { detail, form, end } = plan;
  // Too many links for the style become fewer and larger ones. The outline stays.
  const pitchOf = ({ long, wire }: ChainPlan) => long - wire * 4;
  const larger = Math.max((plan.length / pitchOf(given) / plan.budget) * (detail > 0.9 ? 80 : 72), 1);
  const link = { ...given, long: given.long * larger, wire: given.wire * larger, reach: given.reach * larger };
  const { wire, reach } = link;
  const bar = Math.min(wire * 1.12 * plan.fitting, (reach - wire) * 0.86);
  const laid = layChain(job, link, pitchOf(link), bar);
  const { points, hangs, post } = laid;
  const first = plan.start === "wall plate" ? (form === "straight down" ? 0 : Math.PI / 2) : null;
  const pose = { hangs, leans: !hasTop(form), ends: [first, end === "nothing" || hangs ? null : 0], up: hasTop(form) ? vec(0, 0, 1) : UP } as const;
  const links = addLinks(skins.metal, points, { ...link, budget: Math.min(plan.budget / (points.length - 1), 300 + (link.long * 60) ** 2) }, pose, rng.fork("links"));
  const [into, back] = [wayFrom(points, false, 1), wayFrom(points, true, 1)];
  const [start, last] = [points[0]!.clone().addScaledVector(into, bar), points.at(-1)!.clone().addScaledVector(back, bar)];
  addStart(job, start, into, links[0]!.across, bar);
  addAround(job, points, reach + wire);
  if (post) addPost(skins.dark, post, detail);
  const fit = { bar, detail };
  if (form === "between two points") {
    addStart(job, last, back, links.at(-1)!.across, bar);
    const low = links.filter((_, i) => i % 2 === 0).reduce((best, one) => (one.middle.y < best.middle.y ? one : best));
    const at = low.middle.clone().add(vec(0, -(reach - wire - bar) / Math.max(Math.abs(low.along.x), 0.5), 0));
    return { at: end === "nothing" ? at.add(vec(0, -wire * 2, 0)) : addEnd(skins.metal, end, at, vec(0, -1, 0), vec(0, 0, 1), fit), hangs };
  }
  if (end === "nothing") return { at: points.at(-1)!.clone(), hangs };
  const { along, side } = hangs ? { along: back.clone().negate(), side: links.at(-1)!.across } : slope(back.clone().negate(), last.y, end, bar);
  return { at: addEnd(skins.metal, end, last, along, side, fit), hangs };
}

/** Binds the rope around a bar at one of its ends, and gives the new line. */
function bound({ skins, plan: { detail } }: Job, points: readonly V[], isEnd: boolean, axis: V, { bar, radius }: { bar: number; radius: number }): V[] {
  const all = isEnd ? points.toReversed() : [...points];
  const at = all[0]!;
  const along = wayFrom(points, isEnd, Math.ceil((bar + radius * 8) / Math.max(points[1]!.distanceTo(points[0]!), 1e-4)));
  const side = axis.clone().cross(along).normalize();
  if (side.y < -0.3) side.negate();
  const { path, bind, second } = eyeSplice(at, along, side, bar, radius);
  addWhipping(skins.twine, bind, along, { radius, long: radius * 3.4, twine: radius * 0.12, second, sides: detail > 0.5 ? 28 : 8 });
  const from = path.at(-1)!.distanceTo(at) + radius * 1.5;
  const cut = all.findIndex((point, i) => i > 0 && point.distanceTo(at) > from);
  const line = [...path, ...(cut < 0 ? [] : all.slice(cut))];
  return isEnd ? line.reverse() : line;
}

/** Where knots sit, as distances from the start. */
function knotsAt(count: number, { form }: Plan, radius: number, from: number, to: number): number[] {
  if (count === 0 || to - from < radius * 10) return [];
  if (!hasTop(form)) return [to];
  const real = Math.min(count, Math.floor((to - from) / (radius * 21)) + 1);
  return Array.from({ length: real }, (_, i) => (form === "straight down" ? to - (i * (to - from)) / real : from + ((i + 0.5) * (to - from)) / real));
}

/** A rope end that nothing holds: bound with twine, and open behind it. */
function addLooseEnd({ skins, plan: { detail }, rng }: Job, line: readonly V[], isEnd: boolean, rope: RopePlan, lowest: number): void {
  const { radius } = rope;
  const way = wayFrom(line, isEnd, 3);
  const end = line.at(isEnd ? -1 : 0)!;
  if (rope.whipping) addWhipping(skins.twine, end.clone().addScaledVector(way, radius * 2.4), way, { radius: radius * 0.93, long: radius * 2.2, twine: radius * 0.1, sides: detail > 0.5 ? 26 : 7 });
  if (rope.fray > 0.02) addFray(skins.rope, end, way.negate(), { radius, amount: rope.fray, fine: detail > 0.5, lowest }, rng.fork(`fray ${isEnd}`));
}

function layRope({ plan, rng }: Job, radius: number, bar: number): Laid & { step: number } {
  const long = Math.max(plan.length, radius * 34);
  const count = Math.round(long / Math.max(radius * 1.2, long / 620));
  const held = bar + radius * 2;
  const startAt = plan.start === "nothing" || hasTop(plan.form) ? undefined : plan.start === "wall plate" ? Math.max(bar * 5.3, held) : held;
  const endAt = plan.end === "nothing" || hangsFree(plan) ? undefined : held;
  const step = long / count;
  return { step, ...layOut({ ...lineOf(plan, count, step, radius * 0.95, 0.19 / radius, 0.75), startAt, endAt }, rng.fork("lay")) };
}

/** What hangs at the lowest place of a rope between two points. It goes over the rope. */
function addMiddle({ skins, plan: { end, detail } }: Job, line: readonly V[], radius: number, bar: number): Spot {
  const low = line.reduce((best, point) => (point.y < best.y ? point : best));
  if (end === "nothing") return { at: low.clone().add(vec(0, -radius, 0)), hangs: true };
  return { at: addEnd(skins.metal, end, low.clone().add(vec(0, radius + bar, 0)), vec(0, -1, 0), vec(0, 0, 1), { bar, detail }), hangs: true };
}

export function addRopeLine(rope: RopePlan, job: Job): Spot {
  const { skins, plan, rng } = job;
  const { detail, form, start, end } = plan;
  const { radius } = rope;
  const bar = radius * 0.62 * plan.fitting;
  const { points, hangs, post, step } = layRope(job, radius, bar);
  const isBetween = form === "between two points";
  const margin = (what: string) => (what === "nothing" ? 0 : bar + radius * 10);
  const long = step * (points.length - 1);
  const hanging = form === "straight down" && !hangs;
  const places = knotsAt(rope.knots, plan, radius, margin(start) + radius * 10, hanging ? long * (1 - plan.lies) - radius * 15 : long - margin(isBetween ? start : end) - radius * 13);
  if (!hasTop(form) && places[0] !== undefined) {
    // A knot on the ground is thicker than the rope, so it lifts the rope beside it.
    points.forEach((point, i) => (point.y += radius * 1.9 * (1 - MATHS.MathUtils.smoothstep(Math.abs(i * step - places[0]!), radius * 3, radius * 13))));
  }
  const [into, back] = [wayFrom(points, false, 6), wayFrom(points, true, 6)];
  let line = tied(points, places, radius);
  const [first, last] = [line[0]!.clone(), line.at(-1)!.clone()];
  const size = { bar, radius };
  if (start !== "nothing") {
    const axis = start === "wall plate" ? (form === "straight down" ? vec(1, 0, 0) : wallOf(form)) : hasTop(form) ? vec(0, 0, 1) : slope(into.clone().negate(), first.y, "ring", bar).side;
    line = bound(job, line, false, axis, size);
    if (isBetween) line = bound(job, line, true, axis, size);
    addStart(job, first, into, axis, bar);
    if (isBetween) addStart(job, last, back, axis, bar);
  }
  let spot: Spot = { at: last, hangs };
  if (isBetween) spot = addMiddle(job, line, radius, bar);
  else if (end !== "nothing") {
    const { along, side } = hangs ? { along: back.clone().negate(), side: vec(0, 0, 1) } : slope(back.clone().negate(), last.y, end, bar);
    line = bound(job, line, true, side, size);
    spot = { at: addEnd(skins.metal, end, last, along, side, { bar, detail }), hangs };
  }
  addRope(skins.rope, line, { radius, turn: radius * rope.lay, budget: plan.budget, fine: detail > 0.5 }, rng.fork("strands"));
  const lowest = hangs ? -1e3 : 0;
  if (start === "nothing") addLooseEnd(job, line, false, rope, lowest);
  if ((isBetween ? start : end) === "nothing") addLooseEnd(job, line, true, rope, lowest);
  addAround(job, points, radius);
  if (post) addPost(skins.dark, post, detail);
  return spot;
}
