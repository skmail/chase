import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import type { Runner } from "./grow.ts";
import { clamp, mix, type Site } from "./place.ts";

const V = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);

/** The broken upper edge of an old wall: courses of stones, as high as the plant needs them. */
function brokenEdge(site: Site, runners: readonly Runner[], left: number, right: number, rng: Rng): [number, number][] {
  if (site.over > 0) return [[left, site.height], [mix(left, right, rng.range(0.4, 0.6)), site.height - 0.004], [right, site.height]];
  const count = Math.max(Math.round((right - left) / 0.36), 3);
  const levels = Array.from({ length: count }, (_, i) => {
    const middle = mix(left, right, (i + 0.5) / count);
    let high = site.height * 0.3;
    for (const { points } of runners) for (const { s, h } of points) if (Math.abs(s - middle) < 0.36) high = Math.max(high, h);
    return Math.max(high, site.opening ? (Math.abs(middle) < site.opening.half + 0.3 ? site.opening.high + 0.1 : 0) : 0) + rng.range(0.08, 0.26);
  });
  const joints = Array.from({ length: count + 1 }, (_, i) => mix(left, right, (i + (i % count === 0 ? 0 : rng.range(-0.3, 0.3))) / count));
  return levels.flatMap((level, i): [number, number][] => {
    const [a, b] = [joints[i]!, joints[i + 1]!];
    return [[a + (i === 0 ? 0 : 0.012), level + rng.range(-0.012, 0.012)], [b - (i === count - 1 ? 0 : 0.012), level + rng.range(-0.012, 0.012)]];
  });
}

/** A plain piece of old wall to show the plant on. It has the same opening, corner and upper edge. */
export function addWall(site: Site, runners: readonly Runner[], rng: Rng, skin: Skin): void {
  const thick = Math.max(site.corner > 0 ? site.corner + 0.2 : 0, site.over > 0 ? site.over + 0.12 : 0, 0.26);
  const left = -site.width / 2 - 0.2;
  const right = site.corner > 0 ? site.width / 2 : site.width / 2 + 0.2;
  const cut = 0.022;
  let line = brokenEdge(site, runners, left, right, rng);
  const heightAt = (x: number) => {
    const k = clamp(line.findIndex(([at]) => at >= x), 1, line.length - 1);
    const [[a, low], [b, high]] = [line[k - 1]!, line[k]!];
    return mix(low, high, clamp((x - a) / (b - a), 0, 1));
  };
  const hole = site.opening && { half: Math.min(site.opening.half, -left - 0.08, right - 0.08), low: Math.max(site.opening.low, 0.03), high: Math.min(site.opening.high, site.height - 0.08) };
  const open = hole && hole.high > hole.low + 0.02 ? hole : null;
  if (open) {
    const sides = [-open.half, open.half].map((x): [number, number] => [x, heightAt(x)]);
    line = [...line.filter(([x]) => Math.abs(Math.abs(x) - open.half) > 0.03), ...sides].sort((a, b) => a[0] - b[0]).map(([x, y]) => [x, Math.max(y, Math.abs(x) <= open.half + 0.001 ? open.high + 0.06 : 0)]);
  }
  const quad = (a: MATHS.Vector3, b: MATHS.Vector3, c: MATHS.Vector3, d: MATHS.Vector3, tone = 1) => {
    const facing = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const uv = ({ x, y, z }: MATHS.Vector3) => (Math.abs(facing.y) > 0.7 ? [x, z] : Math.abs(facing.x) > 0.7 ? [z, y] : [x, y]) as [number, number];
    const tints = [a, b, c, d].map(({ y }) => { const t = tone * (0.8 + 0.2 * clamp(y / 0.45, 0, 1)); return [t, t, t] as const; });
    skin.triangle([a, b, c], [uv(a), uv(b), uv(c)], { tints: [tints[0]!, tints[1]!, tints[2]!] });
    skin.triangle([a, c, d], [uv(a), uv(c), uv(d)], { tints: [tints[0]!, tints[2]!, tints[3]!] });
  };
  const last = line.length - 1;
  const inner = line.map(([x, y], i): [number, number] => [x + (i === 0 ? cut : i === last ? -cut : 0), y - cut]);
  for (const [z, back] of [[0, false], [-thick, true]] as const) {
    for (let i = 0; i < last; i++) {
      const [[x0, y0], [x1, y1]] = [inner[i]!, inner[i + 1]!];
      const inHole = open !== null && x0 >= -open.half - 1e-6 && x1 <= open.half + 1e-6;
      const low = Math.min(0.45, y0 * 0.5, y1 * 0.5);
      const spans = inHole ? [[0, 0, open.low, open.low], [open.high, open.high, y0, y1]] : [[0, 0, low, low], [low, low, y0, y1]];
      for (const [a0, a1, b0, b1] of spans as [number, number, number, number][]) {
        const [a, b, c, d] = [V(x0, a0, z), V(x1, a1, z), V(x1, b1, z), V(x0, b0, z)];
        if (back) quad(b, a, d, c); else quad(a, b, c, d);
      }
    }
  }
  // The outline from the lower left over the top to the lower right, with cut edges.
  const ring = (z: number, edge: [number, number][]) => [V(edge[0]![0], 0, z), ...edge.map(([x, y]) => V(x, y, z)), V(edge[last]![0], 0, z)];
  const rings = [ring(0, inner), ring(-cut, line), ring(-thick + cut, line), ring(-thick, inner)];
  for (let r = 0; r < 3; r++) for (let k = 0; k < last + 2; k++) quad(rings[r]![k]!, rings[r]![k + 1]!, rings[r + 1]![k + 1]!, rings[r + 1]![k]!);
  if (!open) return;
  const { half, low, high } = open;
  const frame = (z: number) => [V(-half, low, z), V(half, low, z), V(half, high, z), V(-half, high, z)];
  const [near, far] = [frame(0), frame(-thick)];
  for (let k = 0; k < 4; k++) quad(near[k]!, near[(k + 1) % 4]!, far[(k + 1) % 4]!, far[k]!, 0.8);
}

/** Strings from a peg in the ground to a rail under the top. */
export function addStrings(site: Site, places: readonly number[], fat: number, rng: Rng, skin: Skin): void {
  const top = site.height * 0.985;
  const [left, right] = [places[0]! - 0.09, places.at(-1)! + 0.09];
  skin.bar([V(left, top, 0.05), V((left + right) / 2, top - 0.012, 0.052), V(right, top + 0.004, 0.05)], { width: 0.045, height: 0.03 * (1 + fat * 0.5), bevel: 0.004, tint: () => [1.5, 1.4, 1.25] });
  for (const x of [left + 0.05, right - 0.05]) skin.bar([V(x, top + 0.01, -0.03), V(x + 0.002, top + 0.012, 0.035)], { width: 0.03, height: 0.05, bevel: 0.003, up: V(0, 1, 0), tint: () => [1.4, 1.3, 1.15] });
  for (const x of places) {
    const slack = rng.range(-0.012, 0.012);
    const blocked = site.opening && Math.abs(x) < site.opening.half + 0.02;
    const start = blocked ? Math.min(site.opening!.high + 0.02, top - 0.05) : 0.02;
    if (!blocked) skin.tube([V(x + 0.01, -0.06, 0.05), V(x, 0.035, 0.05), V(x - 0.008, 0.11, 0.052)], (t) => (0.009 - 0.002 * t) * (1 + fat), { sides: 5, tint: () => [1.4, 1.3, 1.15] });
    skin.tube([V(x, start, 0.05), V(x + slack, (start + top) / 2, 0.05), V(x, top, 0.05)], 0.0022 * (1 + fat), { sides: 3, tint: () => [1.9, 1.8, 1.55] });
  }
}

/** A trellis of round rods that stands on the ground close to the wall and leaves the opening free. */
export function addTrellis(site: Site, amount: number, fat: number, fine: boolean, skin: Skin): void {
  const half = site.width * 0.44;
  const top = site.height * (0.62 + amount * 0.3);
  const uprights = fine ? 5 : 3;
  const radius = 0.006 * (1 + fat * 0.8);
  const hole = site.opening;
  const free = (x: number, y: number) => !hole || Math.abs(x) > hole.half + 0.03 || y < hole.low - 0.03 || y > hole.high + 0.03;
  const [up, across] = [0.018, 0.018 + radius * 1.1];
  const xs = Array.from({ length: uprights }, (_, i) => half * ((i / (uprights - 1)) * 2 - 1));
  for (const x of xs) {
    const end = free(x, hole ? (hole.low + hole.high) / 2 : 0) ? top : Math.min(hole!.low - 0.05, top);
    if (end < 0.1) continue;
    skin.tube([V(x, -0.04, up), V(x + 0.004, end / 2, up + 0.002), V(x, end, up)], radius, { sides: 5 });
    if (fine) skin.lathe(V(x, end - 0.005, up), V(0, 1, 0), [[radius, 0], [radius * 2.2, 0.012], [radius * 1.8, 0.026], [0.001, 0.05]], { sides: 6 });
  }
  const rungs = fine ? 5 : 2;
  for (let j = 0; j < rungs; j++) {
    const y = top * (0.12 + (0.8 * j) / Math.max(rungs - 1, 1));
    const spans = free(0, y) ? [[-half - 0.03, half + 0.03]] : [[-half - 0.03, -hole!.half - 0.04], [hole!.half + 0.04, half + 0.03]];
    for (const [a, b] of spans) if (b! - a! > 0.08) skin.tube([V(a!, y, across), V((a! + b!) / 2, y - 0.004, across + 0.002), V(b!, y, across)], radius * 0.8, { sides: 5 });
  }
}

/** A drip hose with a valve box at the foot of the wall. */
export function addWatering(site: Site, amount: number, fat: number, fine: boolean, metal: Skin): void {
  const x = -site.width * 0.46;
  const size = (0.09 + amount * 0.05) * clamp(site.height / 1.5, 0.5, 1) * (1 + fat * 0.3);
  // Its back is let into the wall a little.
  const deep = size * 0.35 - 0.008;
  const high = Math.min(site.height * (0.3 + amount * 0.45), site.height - 0.05);
  metal.bar([V(x, -0.03, deep), V(x, size * 0.8, deep), V(x, size * 1.6, deep - 0.002)], { width: size, height: size * 0.7, bevel: 0.008, up: V(0, 0, 1), tint: () => [0.9, 0.9, 0.9] });
  metal.lathe(V(x, size, deep + size * 0.33), V(0, 0, 1), [[size * 0.3, 0], [size * 0.3, 0.018], [size * 0.2, 0.026], [size * 0.06, 0.027]], { sides: fine ? 14 : 6, tint: () => [1.35, 1.3, 1.2] });
  const hose = 0.009 * (1 + fat);
  metal.tube([V(x, size, deep), V(x + 0.01, size * 1.6 + 0.07, 0.05), V(x - 0.004, high * 0.6 + 0.12, 0.022 + hose), V(x + 0.006, Math.max(high, size * 1.6 + 0.3), 0.02 + hose)], hose, { sides: fine ? 7 : 4, tint: () => [0.55, 0.55, 0.55] });
  for (let i = 0; i < (fine ? 3 : 1); i++) {
    const y = size * 1.6 + 0.16 + (Math.max(high - size * 1.6 - 0.2, 0.05) * i) / 3;
    metal.tube([V(x - 0.002, y, 0.03 + hose), V(x + 0.05, y + 0.012, 0.045 + hose), V(x + 0.09, y - 0.02, 0.055 + hose)], (t) => hose * (0.6 + (t > 0.9 ? 0.5 : 0)), { sides: 4 });
  }
}
