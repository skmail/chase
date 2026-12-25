import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Runner } from "./grow.ts";
import type { Mass } from "./mass.ts";
import { axesAt, clamp, isDoor, mix, place, type Site } from "./place.ts";

export interface StemOptions {
  mass: Mass;
  age: number;
  /** 1 in full leaf, 0 when all runners show. */
  leafy: number;
  fine: boolean;
  green: Tint;
}

/** Runners deep under the leaves are not built. */
export function addStems(site: Site, runners: readonly Runner[], { mass, age, leafy, fine, green }: StemOptions, rng: Rng, bark: Skin): void {
  for (const [i, { points, from, to, kind }] of runners.entries()) {
    const thick = kind === "trunk" || from > 0.012;
    const last = points.length - 1;
    const own = 1 + 0.035 * ((i * 7) % 5);
    const radiusAt = (t: number) => own * mix(from, to, t ** 0.75) * (kind === "trunk" ? 1 + 0.7 * Math.exp(-t * 22) : 1);
    // A thick stem still stands out of the leaves where its middle is already under them.
    const shown = points.map(({ s, h, out }, k) => leafy < 0.3 || kind === "free" || out + radiusAt(k / last) * 1.3 > mass.depth(s, h) * (thick ? 0.9 : 1.1) || mass.inside(s, h) < (thick ? 0.07 : 0.02));
    for (let k = 0; k < last; k++) {
      if (!shown[k] && !shown[k + 1]) continue;
      let end = k + 1;
      while (end < last && (shown[end] || shown[end + 1])) end++;
      const path = points.slice(k, end + 1).map((spot) => place(site, spot));
      const turn = rng.range(0, 6);
      const ribs = thick ? 0.05 + age * 0.17 : 0.09;
      const young = kind === "free" ? 1 : kind === "trunk" ? 0 : 0.25;
      const start = k;
      bark.tube(path, (t) => radiusAt((start + t * (end - start)) / last), {
        sides: fine ? (thick ? 6 : 3) : thick ? 4 : 3,
        ends: [false, true],
        up: new MATHS.Vector3(Math.cos(i * 1.37), 0.2, Math.sin(i * 1.37)),
        shape: (t, angle) => 1 + ribs * Math.sin(angle * 3 + t * 9 + turn) + ribs * 0.6 * Math.sin(angle * 2 - t * 5),
        tint: (_, t) => {
          const g = young * (0.5 + t * 0.5);
          return [mix(1, green[0], g), mix(1, green[1], g), mix(1, green[2], g)];
        },
        shift: [i * 0.13, i * 0.31],
      });
      k = end;
    }
    if (fine && age > 0.25 && thick && kind !== "hanging") addRoots(site, points, radiusAt, Math.round(age * 9), rng, bark);
  }
}

/** Short roots hold an old stem to the wall. */
function addRoots(site: Site, points: Runner["points"], radiusAt: (t: number) => number, count: number, rng: Rng, bark: Skin): void {
  for (let i = 0; i < count; i++) {
    const t = rng.range(0.04, 0.4);
    const spot = points[clamp(Math.round(t * (points.length - 1)), 0, points.length - 2)]!;
    const next = points[points.indexOf(spot) + 1]!;
    const k = rng.range(0, 1);
    const from = { s: mix(spot.s, next.s, k), h: mix(spot.h, next.h, k), out: mix(spot.out, next.out, k) };
    if (from.h < 0.03) continue;
    const { at, side, up, away } = axesAt(site, from);
    const turn = rng.chance(0.5) ? 1 : -1;
    const reach = radiusAt(t) + rng.range(0.012, 0.04);
    const foot = place(site, { ...from, out: -0.004 }).addScaledVector(side, turn * reach).addScaledVector(up, rng.range(-0.03, 0.015));
    // Two faces with a ridge between them: the side at the wall is never seen, and an old plant has hundreds of roots.
    const along = foot.clone().sub(at).normalize();
    const across = along.clone().cross(away).normalize();
    const ridge = at.clone().addScaledVector(away, 0.0045);
    const tone: Tint = [0.86, 0.8, 0.74];
    const long = at.distanceTo(foot);
    for (const s of [-1, 1]) {
      const edge = at.clone().addScaledVector(across, s * 0.0045);
      const [b, c] = s > 0 ? [foot, edge] : [edge, foot];
      const [v, w] = s > 0 ? [long, 0] : [0, long];
      const lit = away.clone().addScaledVector(across, s);
      bark.triangle([ridge, b, c], [[0, 0], [0.004, v], [0.004, w]], { normals: [away, lit, lit].map((n) => n.clone().normalize()), tints: [tone, tone, tone] });
    }
  }
}

/** Dead twigs stick out where the plant has died back. */
export function addDeadTwigs(site: Site, runners: readonly Runner[], { mass, count, fat }: { mass: Mass; count: number; fat: number }, rng: Rng, bark: Skin): void {
  const homes = runners.filter(({ kind }) => kind !== "free");
  for (let i = 0; i < count && homes.length > 0; i++) {
    const { points } = rng.pick(homes);
    const spot = points[rng.int(Math.min(1, points.length - 1), points.length - 1)]!;
    if (spot.h < 0.15 || spot.h > site.height) continue;
    const { at, side, up, away } = axesAt(site, spot);
    const length = mass.depth(spot.s, spot.h) + rng.range(0.12, 0.3) * clamp(site.height / 1.8, 0.25, 1);
    const [a, b] = [rng.range(-0.8, 0.8), rng.range(-0.5, 0.7)];
    const point = (t: number, bend: number) => at.clone().addScaledVector(away, length * t).addScaledVector(side, length * t * (a + bend)).addScaledVector(up, length * t * b);
    const tone: Tint = [1.15, 1.1, 1.05];
    bark.tube([at, point(0.55, 0.15), point(1, -0.1)], (t) => (0.005 - 0.0035 * t) * (1 + fat), { sides: 3, ends: [false, true], tint: () => tone });
    bark.tube([point(0.55, 0.15), point(0.72, 0.42), point(0.85, 0.7)], (t) => (0.003 - 0.0018 * t) * (1 + fat), { sides: 3, ends: [false, true], tint: () => tone });
  }
}

const uv = ({ x, z }: MATHS.Vector3) => [x, -z] as const;

export interface Litter {
  /** Height of the leaves at a place on the ground. */
  heightAt(x: number, z: number): number;
  /** From where to where they lie, along the wall. */
  spans: (readonly [number, number])[];
  deep: number;
}

/** A line of old leaves gathers where the wall meets the ground, highest at the foot of the plant. People sweep it away from a door. */
export function addLitter(site: Site, amount: number, fine: boolean, tint: Tint, rng: Rng, skin: Skin): Litter {
  const most = site.width / 2 - 0.02;
  const reach = Math.min(site.width * mix(0.22, 0.46, amount), most);
  const door = isDoor(site) ? site.opening!.half + 0.06 : 0;
  const end = door > 0 ? Math.min(Math.max(reach, door + 0.3), most) : reach;
  const spans: Litter["spans"] = door === 0 ? [[-end, end]] : end - door > 0.08 ? [[-end, -door], [door, end]] : [];
  const narrow = spans.length > 1 ? Math.min(1, (end - door) / 0.6) : 1;
  const deep = mix(0.12, 0.42, amount) * clamp(site.width / 2, 0.25, 1) * narrow;
  const waves = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)] as const;
  const rimAt = (x: number) => {
    const span = spans.find(([from, to]) => x >= from && x <= to);
    if (!span) return 0;
    const across = (2 * x - span[0] - span[1]) / (span[1] - span[0]);
    return deep * Math.sqrt(Math.max(1 - across ** 2, 0)) * (0.78 + 0.16 * Math.sin((x / end) * 5 + waves[0]) + 0.08 * Math.sin((x / end) * 13 + waves[1]));
  };
  const heightAt = (x: number, z: number) => {
    const edge = Math.max(rimAt(x), 0.01);
    return mix(0.02, 0.075, amount) * clamp(1 - z / edge, 0, 1) ** 0.7 * (0.75 + 0.25 * Math.sin((x / end) * 9 + waves[2])) - 0.004;
  };
  const [columns, rows] = fine ? [Math.ceil(18 / Math.max(spans.length, 1)), 4] : [Math.ceil(7 / Math.max(spans.length, 1)), 2];
  for (const [from, to] of spans) {
    const at = (c: number, r: number) => {
      const x = (from + to) / 2 + ((to - from) / 2) * Math.sin(((c / columns) * 2 - 1) * Math.PI * 0.5) * 0.995;
      const z = 0.004 + rimAt(x) * (r / rows);
      return new MATHS.Vector3(x, r === rows ? -0.006 : heightAt(x, z), z);
    };
    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        const [a, b, d, e] = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)];
        const tone = (p: MATHS.Vector3): Tint => { const k = 0.75 + 0.2 * Math.sin(p.x * 23 + p.z * 31); return [tint[0] * k, tint[1] * k, tint[2] * k]; };
        const up = new MATHS.Vector3(0, 0.95, 0.3).normalize();
        skin.triangle([e, d, b], [uv(e), uv(d), uv(b)], { normals: [up, up, up], tints: [tone(e), tone(d), tone(b)] });
        skin.triangle([e, b, a], [uv(e), uv(b), uv(a)], { normals: [up, up, up], tints: [tone(e), tone(b), tone(a)] });
      }
    }
  }
  return { heightAt, spans, deep };
}
