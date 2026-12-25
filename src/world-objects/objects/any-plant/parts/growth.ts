import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Genes } from "./genes.ts";

export type V = MATHS.Vector3;
export interface Shoot {
  path: V[];
  /** Radius at the foot, and at the tip as a part of it. */
  radius: number;
  taper: number;
}
export interface Leaf {
  stalk: V[];
  blade: V[];
  /** Level direction the leaf points to. */
  out: V;
  roll: number;
  /** 0 young, 1 old. */
  years: number;
  number: number;
}
export interface Skeleton {
  shoots: Shoot[];
  leaves: Leaf[];
  scapes: Shoot[];
  /** Stalks of the fruit: the fruit hangs at the end. */
  hangers: V[][];
}

const RAD = Math.PI / 180;
export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sizeOf = (g: Genes) => Math.sqrt(g.height * g.spread);
const heading = (azimuth: number, rise: number) => new MATHS.Vector3(Math.cos(azimuth) * Math.cos(rise), Math.sin(rise), Math.sin(azimuth) * Math.cos(rise));

export function pointAt(path: readonly V[], t: number): V {
  const place = clamp(t, 0, 1) * (path.length - 1);
  const i = Math.min(Math.floor(place), path.length - 2);
  return path[i]!.clone().lerp(path[i + 1]!, place - i);
}
export function wayAt(path: readonly V[], t: number): V {
  const i = Math.min(Math.floor(clamp(t, 0, 1) * (path.length - 1)), path.length - 2);
  return path[i + 1]!.clone().sub(path[i]!).normalize();
}

/** A stem that starts at `rise` degrees and slowly tips over. */
function growPath(from: V, { azimuth, rise, length, steps }: { azimuth: number; rise: number; length: number; steps: number }, g: Genes, rng: Rng): V[] {
  const path = [from.clone()];
  const at = from.clone();
  const fall = g.weep * 150 + g.thirst * 55;
  const [phase, wave] = [rng.range(0, 6.3), rng.range(4, 7)];
  const floor = from.y + (length * rng.range(0.005, 0.05));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const bend = Math.sin(phase + t * wave) * g.crook;
    const angle = clamp(rise - fall * t ** 1.2 + bend * 16, -86, 90);
    at.addScaledVector(heading(azimuth + bend * 0.45, angle * RAD), length / steps);
    if (g.weep > 0) at.y = Math.max(at.y, Math.max(floor, 0));
    path.push(at.clone());
  }
  return path;
}

function growShoots(g: Genes, fine: boolean, rng: Rng): Shoot[] {
  const size = sizeOf(g);
  const shoots: Shoot[] = [];
  const steps = g.climb > 0.05 ? (fine ? 12 : 5) : fine ? 8 : 4;
  for (let i = 0; i < g.stems; i++) {
    const own = rng.fork(`stem ${i}`);
    const azimuth = i * 2.4 + rng.range(-0.3, 0.3);
    const ring = g.stems === 1 ? 0.35 : Math.sqrt((i + 0.4) / g.stems);
    const base = heading(azimuth, 0).multiplyScalar(g.stems === 1 ? 0 : ring * size * (0.03 + g.girth * Math.sqrt(g.stems) + (1 - g.stem) * 0.05));
    base.y = -0.02 * size;
    const length = g.height * Math.max(g.stem, 0.04) * own.range(0.8, 1) * (1 + g.weep * 1.2) + 0.02 * size;
    const path = growPath(base, { azimuth, rise: 90 - g.lean * 62 * ring, length, steps }, g, own);
    if (g.climb > 0) {
      path.forEach((p, k) => {
        const t = k / steps;
        const turn = azimuth + t * 11;
        const reach = size * (0.02 + g.girth * 0.8);
        p.lerp(new MATHS.Vector3(Math.cos(turn) * reach, base.y + length * t, Math.sin(turn) * reach), g.climb * Math.min(t * 6, 1));
      });
    }
    const radius = Math.min(size * g.girth, (g.spread * 0.24) / Math.sqrt(g.stems)) * own.range(0.85, 1.1);
    shoots.push({ path, radius, taper: 0.45 });
    for (let k = 0; k < g.forks; k++) {
      const side = own.fork(`fork ${k}`);
      const t = lerp(Math.max(g.clear, 0.12), 0.82, (k + side.range(0.3, 0.7)) / g.forks);
      const from = pointAt(path, t);
      const way = growPath(from, { azimuth: azimuth + 1 + k * 2.4, rise: side.range(38, 58) * (1 - g.weep * 0.6), length: length * 0.48 * (1.15 - t * 0.6), steps: fine ? 5 : 2 }, g, side);
      shoots.push({ path: way, radius: radius * (0.72 - t * 0.2), taper: 0.5 });
    }
  }
  return shoots;
}

interface Bud {
  /** Place on the shoot, and 0 for the lowest to 1 for the youngest leaf. */
  t: number;
  order: number;
  turn: number;
  length: number;
}

function growLeaf(g: Genes, shoot: Shoot, { t, order, turn, length }: Bud, fine: boolean, rng: Rng): Omit<Leaf, "number"> {
  const way = wayAt(shoot.path, t);
  const outward = heading(turn, 0);
  outward.addScaledVector(way, -outward.dot(way));
  if (outward.lengthSq() < 1e-4) outward.set(1, 0, 0);
  outward.normalize();
  // Young leaves in the middle stand up, old ones spread. On a tall stem the difference is smaller.
  const angle = g.angle * (1 - 0.72 * order ** 1.4 * (1 - g.stem * 0.6)) * rng.range(0.88, 1.12) * RAD;
  const start = way.multiplyScalar(Math.cos(angle)).addScaledVector(outward, Math.sin(angle)).normalize();
  const flat = new MATHS.Vector3(start.x, 0, start.z);
  const out = flat.lengthSq() > 1e-3 ? flat.normalize() : heading(turn, 0);
  const rise = clamp(Math.asin(clamp(start.y, -1, 1)) / RAD, -70, 87);
  const years = clamp((1 - order) * 0.7 + rng.range(-0.15, 0.3), 0, 1);
  const thirst = clamp(g.thirst * rng.range(0.75, 1.2), 0, 1.1);
  const bend = g.curve * 105 * rng.range(0.8, 1.2) - thirst * 105 - years * 12;
  const drop = g.tilt * rng.range(0.75, 1.2) + thirst * 35;
  const at = pointAt(shoot.path, t);
  const share = g.stalk / (1 + g.stalk);
  const total = length * (1 + g.stalk);
  const walk = (from: number, to: number, steps: number, hang: (q: number) => number) => {
    const path = [at.clone()];
    for (let i = 1; i <= steps; i++) {
      const q = lerp(from, to, (i - 0.5) / steps);
      const angleHere = clamp(rise + bend * q ** 1.25 - hang((i - 0.5) / steps), -88, 125) * RAD;
      const step = (total * (to - from)) / steps;
      const rises = Math.sin(angleHere) * step;
      // A leaf that reaches the ground goes on along it.
      const lies = at.y + rises < 0;
      at.addScaledVector(out, lies ? step * 0.97 : Math.cos(angleHere) * step);
      at.y = lies ? Math.max(at.y * 0.5, 0) : at.y + rises;
      path.push(at.clone());
    }
    return path;
  };
  const stalk = g.stalk > 0.01 ? walk(0, share, fine ? 4 : 2, () => 0) : [];
  const blade = walk(share, 1, 8, (q) => drop * Math.min(0.55 + q * 1.5, 1));
  return { stalk, blade, out, roll: rng.range(-0.28, 0.28), years };
}

/** A flower stalk goes on from the tip of a shoot, or starts beside it. */
function growScapes(g: Genes, shoots: Shoot[], fine: boolean, rng: Rng): Shoot[] {
  return Array.from({ length: g.bloom }, (_, i) => {
    const own = rng.fork(`scape ${i}`);
    const shoot = shoots[i % shoots.length]!;
    const round = Math.floor(i / shoots.length);
    const t = round === 0 ? 1 : clamp(0.95 - round * 0.12, 0.3, 1);
    const way = wayAt(shoot.path, t);
    if (round > 0) way.addScaledVector(heading(i * 2.4, 0.2), 0.8).normalize();
    const length = g.height * Math.max(g.scape, 0.02) * own.range(0.82, 1.05) * (round > 0 ? 0.7 : 1) + sizeOf(g) * g.flowerSize * 0.2;
    const at = pointAt(shoot.path, t);
    const rise = Math.asin(clamp(way.y, -1, 1)) / RAD;
    const azimuth = Math.hypot(way.x, way.z) > 0.02 ? Math.atan2(way.z, way.x) : own.range(0, 6.3);
    const steps = fine ? 8 : 4;
    const path = [at.clone()];
    const sway = own.range(-1, 1) * g.crook * 14;
    for (let k = 1; k <= steps; k++) {
      const q = k / steps;
      const angle = clamp(lerp(rise, 84, g.scape * 0.5) - g.nod * 150 * clamp((q - 0.4) / 0.6, 0, 1) ** 1.3 + sway * Math.sin(q * 5), -88, 90) * RAD;
      at.addScaledVector(heading(azimuth, angle), length / steps);
      path.push(at.clone());
    }
    const thin = round === 0 ? shoot.radius * shoot.taper : shoot.radius * shoot.taper * 0.75;
    return { path, radius: Math.min(thin * (g.stem < 0.15 ? 1.1 : 0.98), length * 0.05), taper: 0.7 };
  });
}

function growHangers(g: Genes, shoots: Shoot[], rng: Rng): V[][] {
  const radius = sizeOf(g) * g.fruitSize * 0.5;
  return Array.from({ length: g.fruit }, (_, i) => {
    const shoot = shoots[i % shoots.length]!;
    const from = pointAt(shoot.path, clamp(lerp(Math.max(g.clear, 0.25), 0.88, ((i + 0.5) * 0.618) % 1) + rng.range(-0.05, 0.05), 0.1, 0.92));
    const out = heading(i * 2.4 + rng.range(-0.4, 0.4), 0);
    const reach = radius * rng.range(1.5, 2.3) + shoot.radius;
    const step = (x: number, y: number) => from.clone().addScaledVector(out, reach * x).add(new MATHS.Vector3(0, radius * y, 0));
    return [from.clone(), step(0.45, 0.45), step(0.85, 0.25), step(1, -0.35)];
  });
}

export function grow(g: Genes, fine: boolean, rng: Rng): Skeleton {
  const shoots = growShoots(g, fine, rng.fork("shoots"));
  const size = sizeOf(g);
  const leaves: Leaf[] = [];
  shoots.forEach((shoot, s) => {
    const own = rng.fork(`leaves ${s}`);
    const main = s % (1 + g.forks) === 0;
    const count = main ? g.leaves : Math.max(2, Math.round(g.leaves * 0.5));
    const clear = main ? clamp(g.clear + g.age * 0.12, 0, 0.9) : 0.2;
    for (let i = 0; i < count; i++) {
      const order = count === 1 ? 0.5 : i / (count - 1);
      const lost = own.chance(g.age * 0.45) && order < g.age * 0.8 && i > 0;
      const turn = s * 1.3 + (i * g.turn + own.range(-9, 9)) * RAD;
      const young = 1 - 0.45 * order ** 2.2;
      const length = size * g.leaf * young * own.range(0.85, 1.1) * (main ? 1 : 0.8);
      const leaf = growLeaf(g, shoot, { t: lerp(clear, 0.985, order), order, turn, length }, fine, own.fork(`leaf ${i}`));
      if (!lost) leaves.push({ ...leaf, number: leaves.length });
    }
  });
  return { shoots, leaves, scapes: growScapes(g, shoots, fine, rng.fork("scapes")), hangers: growHangers(g, shoots, rng.fork("fruit")) };
}

/** The same path with points at equal distances. */
function evenly(path: readonly V[]): V[] {
  const at = [0];
  for (let i = 1; i < path.length; i++) at.push(at[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  const last = path.length - 1;
  let k = 0;
  return path.map((_, i) => {
    const wanted = (at[last]! * i) / last;
    while (k < last - 1 && at[k + 1]! < wanted) k++;
    return path[k]!.clone().lerp(path[k + 1]!, clamp((wanted - at[k]!) / (at[k + 1]! - at[k]! || 1), 0, 1));
  });
}

/** Stretches the skeleton, not the skin, to the wanted size: so leaves get longer or steeper, but never look squashed. */
export function fit({ shoots, leaves, scapes, hangers }: Skeleton, g: Genes, head: number): { wide: number; foot: V } {
  let [radius, top] = [1e-3, 1e-3];
  const reach = (p: V, extra: number) => {
    radius = Math.max(radius, Math.hypot(p.x, p.z) + extra * 0.8);
    top = Math.max(top, p.y + extra * 0.5);
  };
  const pathsOf = () => [...shoots.map(({ path }) => path), ...scapes.map(({ path }) => path), ...hangers, ...leaves.flatMap(({ stalk, blade }) => [stalk, blade])];
  const paths = pathsOf();
  for (const path of paths) for (const p of path) reach(p, 0);
  for (const { path } of scapes) reach(path.at(-1)!, head);
  const [wide, tall] = [g.spread / 2 / radius, g.height / top];
  const middle = new MATHS.Box3();
  for (const path of paths) {
    for (const p of path) {
      p.set(p.x * wide, p.y > 0 ? p.y * tall : p.y, p.z * wide);
      middle.expandByPoint(p);
    }
  }
  // Leaves that reach the ground lie on it, each a little higher than the one before.
  const size = sizeOf(g);
  for (const { blade, number } of leaves) {
    const floor = size * (0.004 + ((number * 7) % 19) * 0.0022);
    blade.forEach((p, i) => i > 0 && (p.y = Math.max(p.y, floor + size * 0.006 * Math.sin(i * 1.3 + number))));
  }
  for (const leaf of leaves) leaf.blade = evenly(leaf.blade);
  const away = middle.getCenter(new MATHS.Vector3()).setY(0);
  const foot = new MATHS.Vector3();
  const allowed = Math.max(g.spread, g.height) * 0.14;
  if (away.length() > allowed) {
    const back = away.multiplyScalar(1 - allowed / away.length());
    for (const path of pathsOf()) for (const p of path) p.sub(back);
    foot.sub(back);
  }
  return { wide, foot };
}
