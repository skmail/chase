import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { clamp, lerp, type Form, type V } from "./form.ts";

export interface Branch {
  path: V[];
  from: number;
  to: number;
  /** 0 is a stem from the ground. */
  level: number;
  /** The last piece, which carries leaves. */
  twig: boolean;
}
export interface GrowOptions {
  stems: number;
  forks: number;
  /** Places on the outline that a twig reaches. */
  twigs: number;
  /** How deep the stems go into the ground. */
  root: number;
  /** Radius of a stem at the ground. */
  girth: number;
  /** Radius of the end of a twig. */
  thin: number;
  crook: number;
  droop: number;
  /** Side shoots on each twig. */
  sides: number;
  /** Free shoots out of the outline and how long they are, in metres. */
  shoots: number;
  shootLength: number;
  fine: boolean;
  /** Pieces of a twig. Among leaves two are enough. */
  steps: number;
}

/** Sorts places into groups that lie together. */
function split(points: readonly V[], groups: number, rng: Rng): V[][] {
  if (points.length <= groups) return points.map((p) => [p]);
  const centres = [rng.pick(points).clone()];
  while (centres.length < groups) {
    const far = points.reduce((best, p) => {
      const near = Math.min(...centres.map((c) => c.distanceToSquared(p)));
      return near > best.near ? { p, near } : best;
    }, { p: points[0]!, near: -1 });
    centres.push(far.p.clone());
  }
  let sorted: V[][] = [];
  for (let round = 0; round < 3; round++) {
    sorted = centres.map(() => []);
    for (const p of points) {
      let best = 0;
      for (let i = 1; i < centres.length; i++) if (centres[i]!.distanceToSquared(p) < centres[best]!.distanceToSquared(p)) best = i;
      sorted[best]!.push(p);
    }
    sorted.forEach((group, i) => group.length && centres[i]!.copy(middleOf(group)));
  }
  return sorted.filter((group) => group.length > 0);
}

const middleOf = (points: readonly V[]) => points.reduce((sum, p) => sum.add(p), new MATHS.Vector3()).divideScalar(points.length);

/** A bend that leaves in one direction and arrives at a place. */
function bend(from: V, way: V, to: V, { steps, crook, sag = 0 }: { steps: number; crook: number; sag?: number }, rng: Rng): V[] {
  const length = from.distanceTo(to);
  const control = from.clone().addScaledVector(way, length * 0.45);
  const wild = new MATHS.Vector3(rng.range(-1, 1), rng.range(-0.7, 0.7), rng.range(-1, 1)).multiplyScalar(length * crook * 0.16);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const p = from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(control, 2 * t * (1 - t)).addScaledVector(to, t * t);
    p.addScaledVector(wild, Math.sin(t * Math.PI * 1.7) * Math.sin(t * Math.PI));
    p.y -= sag * length * t * t;
    // What would hang into the ground lies on it.
    if (i > 0 && p.y < 0.03) p.y = 0.03 * Math.exp(Math.max(p.y / 0.03 - 1, -3));
    return p;
  });
}
const endWay = (path: readonly V[]) => path.at(-1)!.clone().sub(path.at(-2)!).normalize();

/** Stems from one root that fork towards places on the outline. So the branches fill any form, round or clipped. */
export function growBranches(form: Form, o: GrowOptions, rng: Rng): Branch[] {
  const branches: Branch[] = [];
  const goals = form.spots(o.twigs, rng.fork("goals"), { under: 0.12, end: 0.8 }).map(({ at, normal }, i) => {
    const own = rng.fork(`goal ${i}`);
    return at.addScaledVector(normal, -own.range(0.0, 0.12) * Math.min(form.half.x, form.half.y, form.half.z));
  });
  const thickness = (count: number) => Math.max(o.girth * Math.sqrt(count / Math.max(goals.length / o.stems, 1)), o.thin);
  const least = Math.min(form.half.x, form.half.z);
  const spread = Math.max(form.half.x - least * 1.1, 0);

  const sideShoots = (path: readonly V[], radius: number, level: number, own: Rng) => {
    for (let k = 0; k < o.sides; k++) {
      const place = lerp(0.3, 0.9, (k + own.range(0.2, 0.8)) / o.sides) * (path.length - 1);
      const low = Math.min(Math.floor(place), path.length - 2);
      const from = path[low]!.clone().lerp(path[low + 1]!, place - low);
      const way = path[low + 1]!.clone().sub(path[low]!).normalize();
      const turn = new MATHS.Vector3(own.range(-1, 1), own.range(-0.4, 0.9), own.range(-1, 1)).normalize();
      const heading = way.clone().addScaledVector(turn, 0.9).normalize();
      const length = Math.min(form.half.y, least) * own.range(0.12, 0.3);
      branches.push({ path: bend(from, way, from.clone().addScaledVector(heading, length), { steps: 2, crook: o.crook, sag: o.droop * 0.5 }, own), from: radius * 0.75, to: o.thin * 0.7, level: level + 1, twig: true });
    }
  };

  const fork = (parent: readonly V[], points: V[], level: number, radius: number, own: Rng) => {
    const way = endWay(parent);
    const last = level >= o.forks || points.length < 3;
    const groups = last ? points.map((p) => [p]) : split(points, points.length > 8 && own.chance(0.45) ? 3 : 2, own);
    groups.forEach((group, i) => {
      const mine = own.fork(`${level} ${i}`);
      const goal = middleOf(group);
      // Many twigs of one branch leave it one after the other, not all at its end.
      const place = last && i > 2 ? lerp(0.3, 1, mine.range(0, 1)) * (parent.length - 1) : parent.length - 1;
      const low = Math.min(Math.floor(place), parent.length - 2);
      const from = parent[low]!.clone().lerp(parent[low + 1]!, place - low);
      const single = group.length === 1;
      const share = single ? 1 : lerp(0.42, 0.66, (level + 1) / (o.forks + 1)) * mine.range(0.85, 1.12);
      const end = from.clone().lerp(goal, share);
      if (!single) end.y += from.distanceTo(end) * o.droop * 0.35;
      // No two branches start with the same skin in the same place.
      const thick = Math.min(thickness(group.length), radius * 0.92) * (1 - i * 0.09 / Math.max(groups.length - 1, 1)) * mine.range(0.95, 1);
      const start = from.clone().add(new MATHS.Vector3(mine.range(-1, 1), 0, mine.range(-1, 1)).multiplyScalar((radius - thick) * 0.7 + thick * 0.12));
      const steps = single ? o.steps : o.fine ? 4 : 2;
      const path = bend(start, way.clone().add(new MATHS.Vector3(mine.range(-0.12, 0.12), 0, mine.range(-0.12, 0.12))).normalize(), end, { steps, crook: o.crook, sag: single ? o.droop * 0.75 : 0 }, mine);
      const to = single ? o.thin : Math.max(thick * 0.8, o.thin);
      branches.push({ path, from: thick, to, level, twig: single });
      if (single) sideShoots(path, (thick + to) / 2, level, mine.fork("side"));
      else fork(path, group, level + 1, to, mine);
    });
  };

  const sorted = split(goals, o.stems, rng.fork("stems"));
  sorted.forEach((points, i) => {
    const own = rng.fork(`stem ${i}`);
    const goal = middleOf(points);
    const angle = Math.atan2(goal.z, goal.x) + own.range(-0.3, 0.3);
    const ring = Math.min(least * 0.22, 0.17) * own.range(0.45, 1.1);
    const root = new MATHS.Vector3(clamp(goal.x, -spread, spread) + Math.cos(angle) * ring, -o.root, Math.sin(angle) * ring);
    const way = new MATHS.Vector3((goal.x - root.x) * 0.35, Math.max(goal.y, 0.05), goal.z * 0.35).normalize();
    const end = root.clone().lerp(goal, own.range(0.36, 0.5));
    end.y += root.distanceTo(end) * o.droop * 0.4;
    const path = bend(root, way, end, { steps: o.fine ? 6 : 2, crook: o.crook }, own);
    const thick = o.girth * own.range(0.8, 1.15);
    branches.push({ path, from: thick, to: thick * 0.72, level: 0, twig: false });
    fork(path, points, 1, thick * 0.72, own);
  });

  const starts = form.spots(o.shoots * 2, rng.fork("shoots"), { under: 0, end: 0 }).filter(({ normal }, i) => normal.y > lerp(-0.25, 0.1, o.droop) && i % 2 === 0);
  const tips = branches.filter(({ twig }) => twig).map(({ path }) => path.at(-2)!);
  starts.forEach(({ at, normal }, i) => {
    const own = rng.fork(`shoot ${i}`);
    const way = normal.clone().add(new MATHS.Vector3(own.range(-0.4, 0.4), own.range(0.35, 0.9) + o.droop * 0.7, own.range(-0.4, 0.4))).normalize();
    const length = o.shootLength * own.range(0.45, 1.2);
    // It grows out of the nearest twig.
    const from = tips.reduce((best, p) => (p.distanceToSquared(at) < best.distanceToSquared(at) ? p : best)).clone();
    branches.push({ path: bend(from, way, at.clone().addScaledVector(way, length * 0.75), { steps: o.fine ? (o.droop > 0.4 ? 6 : 3) : 2, crook: o.crook * 0.6, sag: o.droop ** 2 * 1.7 }, own), from: o.thin * 1.7, to: o.thin * 0.8, level: 9, twig: true });
  });
  return branches;
}
