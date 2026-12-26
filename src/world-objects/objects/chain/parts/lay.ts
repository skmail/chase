import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { settle } from "./settle.ts";

export type Form = "between two points" | "straight down" | "on the ground" | "coil" | "around a post";

export interface Lie {
  form: Form;
  /** Pieces of the line and the length of each. */
  count: number;
  step: number;
  /** Half the thickness where it lies. */
  radius: number;
  /** Sharpest bend, in radians for each metre. */
  bend: number;
  stiff: number;
  slack: number;
  tilt: number;
  lies: number;
  heap: number;
  coilWide: number;
  coilHigh: number;
  post: number;
  turns: number;
  /** Heights of the first and the last point, when something there holds them up. */
  startAt?: number;
  endAt?: number;
}
export interface Laid {
  points: MATHS.Vector3[];
  /** It hangs free, and no part of it lies on the ground. */
  hangs: boolean;
  post?: { x: number; z: number; radius: number; height: number };
}

const vec = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Lays `count` more points on the ground, over all that lies there already. */
function pour(done: MATHS.Vector3[], heading: number, count: number, lie: Lie, rng: Rng, { fall = 0, bend = 0, heap = lie.heap }: { fall?: number; bend?: number; heap?: number }): void {
  const { step, radius } = lie;
  const long = count * step;
  const wide = mix(long * 0.42, Math.max(Math.sqrt(long * radius * 2) * 0.42, 1.25 / lie.bend), heap ** 0.45);
  const [one, two] = [rng.range(0, 7), rng.range(0, 7)];
  const wave = mix(Math.max(long * 0.17, 2 / lie.bend), 3.2 / lie.bend, heap);
  const start = done.at(-1)!;
  const middle = vec(start.x + Math.cos(heading) * wide * 0.8, 0, start.z + Math.sin(heading) * wide * 0.8);
  const first = done.length;
  let [x, z, now] = [start.x, start.z, bend];
  for (let i = 0; i < count; i++) {
    const s = (i + 1) * step;
    let wish = (0.6 * Math.sin(s / wave + one) + 0.4 * Math.sin((s / wave) * 1.73 + two)) * lie.bend * mix(0.3, 0.9, heap);
    const [dx, dz] = [middle.x - x, middle.z - z];
    if (Math.hypot(dx, dz) > wide) {
      const off = Math.atan2(Math.cos(heading) * dz - Math.sin(heading) * dx, Math.cos(heading) * dx + Math.sin(heading) * dz);
      wish = Math.min(Math.max((off * 1.4) / Math.max(wide, step), -lie.bend), lie.bend);
    }
    now += (wish - now) * Math.min(step * lie.bend * 0.8, 0.5);
    heading += now * step;
    x += Math.cos(heading) * step;
    z += Math.sin(heading) * step;
    let y = fall > 0 ? Math.max(fall * Math.max(1 - s / (fall * 2.2), 0) ** 2, radius) : radius;
    for (let k = 0; k < done.length - Math.ceil((radius * 2.6) / step) - 1; k++) {
      const under = done[k]!;
      const square = (under.x - x) ** 2 + (under.z - z) ** 2;
      if (square < radius * radius * 4) y = Math.max(y, under.y + Math.sqrt(radius * radius * 4 - square) * 0.96);
    }
    done.push(vec(x, y, z));
  }
  // It climbs before it crosses, and comes down after.
  for (let i = done.length - 2; i >= first; i--) done[i]!.y = Math.max(done[i]!.y, done[i + 1]!.y - step * 0.45);
  for (let i = first + 1; i < done.length; i++) done[i]!.y = Math.max(done[i]!.y, done[i - 1]!.y - step * 0.45);
}

/** The curve of a hanging line, with points at even distances along it. */
function catenary({ count, step, slack, tilt }: Lie): MATHS.Vector3[] {
  const long = count * step;
  const span = long * (1 - Math.max(slack, 0.004));
  const rise = tilt * Math.sqrt(long * long - span * span) * 0.92;
  const goal = Math.sqrt(long * long - rise * rise);
  let [low, high] = [span / 1400, span * 60];
  for (let i = 0; i < 80; i++) {
    const a = Math.sqrt(low * high);
    if (2 * a * Math.sinh(span / (2 * a)) > goal) low = a;
    else high = a;
  }
  const a = low;
  const lowest = span / 2 - a * Math.atanh(Math.min(rise / long, 0.9999));
  const from = a * Math.sinh(-lowest / a);
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = from + i * step;
    return vec(a * Math.asinh(s / a) + lowest - span / 2, a * (Math.sqrt(1 + (s / a) ** 2) - 1), 0);
  });
}

function coil(lie: Lie, rng: Rng): MATHS.Vector3[] {
  const { count, step, radius } = lie;
  const long = count * step;
  const wide = Math.max(Math.min(lie.coilWide, (long * 0.75) / (Math.PI * 3)), radius * 3.2, 0.8 / lie.bend);
  const turns = Math.max((long * 0.86) / (Math.PI * 2 * wide), 0.9);
  const inLayer = Math.max(Math.min(Math.round(mix(turns, 2, lie.coilHigh ** 0.6)), Math.floor((wide * 0.72) / (radius * 2))), 1);
  const slot = (turn: number) => {
    const layer = Math.floor(turn / inLayer);
    const place = layer % 2 ? inLayer - 1 - (turn % inLayer) : turn % inLayer;
    const jitter = rng.fork(`turn ${turn}`);
    return { out: (place - (inLayer - 1) / 2 + (layer % 2) * 0.5) * radius * 2.04 + jitter.range(-0.35, 0.35) * radius, y: radius * (1 + layer * 1.76), swell: jitter.range(-1, 1) * radius * 0.9, way: jitter.range(0, 6.3) };
  };
  const slots = Array.from({ length: Math.ceil(turns) + 2 }, (_, i) => slot(i));
  const points: MATHS.Vector3[] = [];
  let [angle, r] = [0, wide];
  while (points.length <= count * 0.86) {
    const turn = angle / (Math.PI * 2);
    const [now, next] = [slots[Math.floor(turn)]!, slots[Math.floor(turn) + 1] ?? slots.at(-1)!];
    const t = MATHS.MathUtils.smoothstep(turn % 1, 0.72, 1);
    r = wide + mix(now.out + now.swell * Math.sin(angle * 2 + now.way) * Math.sin((turn % 1) * Math.PI), next.out, t);
    points.push(vec(Math.cos(angle) * r, mix(now.y, next.y, t), Math.sin(angle) * r));
    angle += step / Math.max(r, step);
  }
  pour(points, angle + Math.PI / 2, count + 1 - points.length, lie, rng.fork("tail"), { bend: 1 / Math.max(r, 0.01), heap: 0 });
  return points;
}

/** Places the whole line. It stands on y = 0, around the middle. */
export function layOut(lie: Lie, rng: Rng): Laid {
  const { form, count, step, radius } = lie;
  const long = count * step;
  if (form === "between two points") return { points: catenary(lie), hangs: true };
  let points: MATHS.Vector3[] = [];
  let pinned: boolean[] = [];
  let post: Laid["post"];
  if (form === "straight down") {
    const lies = lie.lies < 0.03 ? 0 : lie.lies;
    const hanging = count - Math.round(count * lies);
    const high = lies > 0 ? hanging * step * 0.985 + radius : long;
    // A line that is not under load keeps a little of its bends.
    const sway = Math.min(lie.stiff, 0.5) * radius * 1.6;
    points = Array.from({ length: hanging + 1 }, (_, i) => vec(Math.sin(i * step * lie.bend * 0.16 + 1) * sway * (i / count), high - i * step, Math.sin(i * step * lie.bend * 0.11) * sway * (i / count)));
    if (lies === 0) return { points, hangs: true };
    pinned = points.map((_, i) => i < hanging - Math.ceil((radius * 5) / step));
    pour(points, rng.range(0, 6), count - hanging, lie, rng.fork("pile"), {});
  } else if (form === "on the ground") {
    points = [vec(0, radius, 0)];
    pour(points, rng.range(-0.3, 0.3), count, lie, rng.fork("walk"), {});
  } else if (form === "coil") {
    points = coil(lie, rng);
  } else {
    const wide = Math.max(lie.post, step * 0.9);
    const round = wide + radius;
    const turns = Math.min(lie.turns, (long * 0.72) / (Math.PI * 2 * round));
    const rise = radius * 2.05;
    const height = Math.max(wide * 3, (turns * rise + radius * 2) / 0.6);
    const low = Math.max(radius * 1.1, (height * 0.72 - turns * rise) * 0.42);
    const around = Math.max(Math.round((turns * Math.PI * 2 * round) / step), 1);
    const wrap = Array.from({ length: around + 1 }, (_, i) => {
      const angle = (i / around) * turns * Math.PI * 2;
      return vec(Math.cos(angle) * round, low + (angle / (Math.PI * 2)) * rise, Math.sin(angle) * round);
    });
    const lead = Math.round((count - around) * 0.42);
    const front = [wrap[0]!.clone()];
    pour(front, -Math.PI / 2, lead, lie, rng.fork("lead"), { fall: low, heap: lie.heap * 0.5 });
    points = [...front.slice(1).reverse(), ...wrap];
    pinned = points.map((_, i) => i >= lead);
    pour(points, turns * Math.PI * 2 + Math.PI / 2, count - around - lead, lie, rng.fork("tail"), { fall: wrap.at(-1)!.y });
    post = { x: 0, z: 0, radius: wide, height };
  }
  const floor = points.map(() => radius);
  if (lie.startAt !== undefined) floor[0] = lie.startAt;
  if (lie.endAt !== undefined) for (let k = 0; k < 2; k++) floor[floor.length - 1 - k] = lie.endAt * (1 - k * 0.12);
  settle(points, { step, radius, floor, pinned: points.map((_, i) => pinned[i] ?? false), stiff: lie.stiff * 0.5, post, rounds: Math.round(mix(90, 45, Math.min(count / 700, 1))) });
  return { points, hangs: false, post };
}
