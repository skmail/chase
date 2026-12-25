import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";
import type { Height, Sheet } from "./ground.ts";
import { mix, type Flat, type Plan, type Strip } from "./plan-kit.ts";
import { pavementHeight, spotAt, type SideLook } from "./strips.ts";

/** What every fitting needs to know about the road. */
export interface Site {
  sheet: Sheet;
  plan: Plan;
  height: Height;
  look: SideLook;
  /** 0 for real sizes, 1 for thick and simple forms. */
  fat: number;
}

const ringOf = (sides: number, reach: (angle: number) => number, [u, v]: Flat) =>
  Array.from({ length: sides }, (_, i): Flat => [u + Math.cos((i / sides) * Math.PI * 2) * reach((i / sides) * Math.PI * 2), v + Math.sin((i / sides) * Math.PI * 2) * reach((i / sides) * Math.PI * 2)]);

/** Joins rings of points into a dish. The first ring is the outer one. */
function dish(skin: Skin, rings: readonly (readonly MATHS.Vector3[])[], tints: readonly Tint[], smooth: boolean): void {
  const sides = rings[0]!.length;
  const at = (row: number, k: number) => rings[Math.min(Math.max(row, 0), rings.length - 1)]![(k + sides) % sides]!;
  const up = (r: number, i: number) => {
    const normal = at(r, i + 1).clone().sub(at(r, i - 1)).cross(at(r + 1, i).clone().sub(at(r - 1, i)));
    return normal.y < 0 ? normal.negate().normalize() : normal.normalize();
  };
  for (let r = 1; r < rings.length; r++) {
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      const four = ([[r - 1, i], [r - 1, k], [r, k], [r, i]] as const).map(([row, side]) => ({ at: rings[row]![side]!, normal: up(row, side), tint: tints[row]! }));
      for (const [a, b, c] of [[0, 2, 1], [0, 3, 2]] as const) {
        const three = [four[a]!, four[b]!, four[c]!] as const;
        const normals = smooth ? { normals: three.map(({ normal }) => normal) } : {};
        skin.triangle([three[0].at, three[1].at, three[2].at], three.map(({ at }): Flat => [at.x + at.y * 0.7, at.z + at.y * 0.7]), { ...normals, tints: three.map(({ tint }) => tint) });
      }
    }
  }
}

/** A hole in the road with a broken rim, down to the brown layer of stones below it. */
export function addHole({ sheet, height, look }: Site, skin: Skin, at: Flat, { size, depth, wet }: { size: number; depth: number; wet: boolean }, rng: Rng): void {
  const { fine } = look;
  const sides = fine ? 40 : 7;
  const waves = [2, 3, 5, 9].map((count) => ({ count, turn: rng.range(0, 6.28), size: rng.range(0.4, 1) * (0.2 / count ** 0.75) }));
  const reach = (angle: number) => size * (0.86 + waves.reduce((sum, wave) => sum + Math.sin(angle * wave.count + wave.turn) * wave.size, 0));
  const rim = ringOf(sides, reach, at);
  sheet.hole(at, rim);
  const rough = rim.map(() => rng.range(-1, 1));
  const level = height(...at) - depth;
  const ring = (share: number, low: number) =>
    rim.map(([u, v], i) => {
      const own = share * (1 + rough[(i * 7) % sides]! * 0.02 * (share < 1 ? 1 : 0));
      const [x, y] = [mix(at[0], u, own), mix(at[1], v, own)];
      return sheet.place(x, y, share === 1 ? height(x, y) : height(x, y) - depth * low * (1 + rough[i]! * 0.14 * Math.min(share * 2, 1)));
    });
  const wall = [ring(1, 0), ring(0.95, 0.16), ring(0.9, 0.5), ring(0.82, 0.72)];
  dish(skin, wall, [[0.92, 0.9, 0.88], [0.8, 0.78, 0.76], [0.62, 0.6, 0.57], [0.6, 0.56, 0.5]], true);
  const water: Tint = [0.42, 0.42, 0.42];
  const floor = wet
    ? [wall[3]!, ...[0.78, 0.4, 0.02].map((share) => rim.map(([u, v]) => sheet.place(mix(at[0], u, share), mix(at[1], v, share), level + depth * 0.32)))]
    : [wall[3]!, ring(0.6, 0.92), ring(0.32, 1), ring(0.02, 0.96)];
  dish(skin, floor, wet ? [[0.6, 0.56, 0.5], water, water, water] : [[0.6, 0.56, 0.5], [1.15, 1.04, 0.86], [1.3, 1.17, 0.95], [1.25, 1.12, 0.92]], true);
}

/** Cast iron cover in its frame. */
export function addCover({ sheet, plan, height, look }: Site, metal: Skin, at: Flat, size: number): void {
  const { fine } = look;
  const sides = fine ? 64 : 8;
  sheet.hole(at, ringOf(sides, () => size, at));
  const middle = height(...at);
  const slope = (u: number, v: number) => height(u, v) - middle;
  const ring = (reach: number, low: number) => ringOf(sides, () => reach, at).map(([u, v]) => plan.place(u, v, middle + slope(u, v) + low));
  const [rim, dark, plain]: [Tint, Tint, Tint] = [[0.92, 0.9, 0.88], [0.45, 0.43, 0.41], [1, 1, 1]];
  dish(metal, [ring(size + 0.012, -0.012), ring(size + 0.008, 0.004), ring(size - 0.036, 0.004), ring(size - 0.042, 0.001), ring(size - 0.044, -0.016)], [dark, rim, rim, rim, dark], false);
  dish(metal, [ring(size - 0.05, -0.018), ring(size - 0.05, -0.002), ring(size - 0.056, 0.002), ring(size * 0.45, 0.003), ring(0.004, 0.003)], [dark, rim, plain, plain, plain], false);
}

/** Grate of a drain in the gutter: a frame, bars across it, and the dark shaft under them. */
function addDrain({ plan, height, look, fat }: Site, metal: Skin, strip: Strip, index: number): void {
  const { gutter, fine } = look;
  const station = strip.stations[index]!;
  const deep = Math.max(gutter - 0.03, 0.26);
  const centre: Flat = [station.at[0] - station.n[0] * (deep / 2 + 0.012), station.at[1] - station.n[1] * (deep / 2 + 0.012)];
  const side: Flat = [-station.n[1], station.n[0]];
  const base = Math.max(height(...centre), height(...station.at)) + 0.004;
  const long = 0.46;
  const spot = (a: number, b: number, y: number) => plan.place(centre[0] + side[0] * a + station.n[0] * b, centre[1] + side[1] * a + station.n[1] * b, base + y);
  const thick = 0.02 * (1 + fat * 0.4);
  const high = 0.016 * (1 + fat * 0.4);
  const line = (a: Flat, b: Flat, width: number, top: number, tint: Tint) => metal.bar([spot(a[0], a[1], top - 0.02), spot(b[0], b[1], top - 0.02)], { width, height: 0.04, bevel: 0.004, tint: () => tint, shift: [a[0], b[1]] });
  if (!fine) return line([-long / 2, 0], [long / 2, 0], deep, high, [0.7, 0.7, 0.7]);
  line([-long / 2 + 0.01, 0], [long / 2 - 0.01, 0], deep - 0.02, 0.005, [0.2, 0.19, 0.18]);
  for (const end of [-1, 1]) {
    line([-long / 2, end * (deep / 2 - thick * 0.6)], [long / 2, end * (deep / 2 - thick * 0.6)], thick * 1.2, high, [1, 1, 1]);
    line([end * (long / 2 - thick * 0.6), -deep / 2 + thick], [end * (long / 2 - thick * 0.6), deep / 2 - thick], thick * 1.2, high - 0.003, [1, 1, 1]);
  }
  for (let i = 1; i < 8; i++) line([mix(-long / 2, long / 2, i / 8), -deep / 2 + thick], [mix(-long / 2, long / 2, i / 8), deep / 2 - thick], 0.024, high - 0.005, [0.94, 0.93, 0.92]);
}

/** Turned posts along the kerb. */
export function addPosts({ plan, height, look, fat }: Site, skin: Skin, strip: Strip, amount: number, standing: MATHS.Vector3[]): void {
  const { fine, kerbWidth } = look;
  const d = strip.paved ? kerbWidth + 0.16 : Math.min(strip.width * 0.6, 0.6);
  let next = 0.8;
  for (const station of strip.stations) {
    if (station.s < next || station.calm < 0.9 || station.drop > 0) continue;
    next = station.s + mix(3.4, 2, amount) * (fine ? 1 : 2.5);
    const [u, v] = spotAt(strip, station, d, strip.paved ? kerbWidth : 0.03);
    const base = plan.place(u, v, height(...station.at) - 0.03);
    const r = 0.062 * (1 + fat * 0.5);
    // On the inside of a bend, posts of the same strip or of its neighbour can come too near to each other.
    if (standing.some((other) => Math.hypot(other.x - base.x, other.z - base.z) < r * 6)) continue;
    standing.push(base);
    const tall = 0.62 + amount * 0.3;
    const profile: [number, number][] = !fine ? [[r * 1.5, 0], [r * 1.2, 0.24], [r, tall * 0.85]] : [[r * 1.5, 0], [r * 1.5, 0.2], [r * 1.38, 0.22], [r * 1.1, 0.25], [r, 0.29], [r * 0.86, tall * 0.8], [r * 1.12, tall * 0.82], [r * 1.18, tall * 0.84], [r * 1.12, tall * 0.86], [r * 0.8, tall * 0.88]];
    for (let i = 0; i <= (fine ? 7 : 1); i++) {
      const a = mix(-0.6, Math.PI / 2, i / (fine ? 7 : 1));
      profile.push([Math.max(r * 1.08 * Math.cos(a), 0.002), tall * 0.96 + r * 1.05 * Math.sin(a)]);
    }
    skin.lathe(base, new MATHS.Vector3(0, 1, 0), profile, { sides: fine ? 24 : 5, crease: 35, tint: () => [0.9, 0.88, 0.86] });
  }
}

/** A pipe on low feet along the outer edge, from one end of the piece to the other. */
export function addPipe({ plan, height, look, fat }: Site, metal: Skin, strip: Strip, amount: number): void {
  const radius = Math.min((0.035 + amount * 0.035) * (1 + fat * 0.4), strip.width * 0.17);
  const inset = Math.min(radius * 2.4, strip.width * 0.5);
  const kerb = strip.paved ? look.kerbWidth : 0.03;
  const path = strip.stations.map((station) => {
    const [u, v] = spotAt(strip, station, strip.width - inset, kerb);
    const top = strip.paved ? pavementHeight(look, { ...station, drop: 0 }, strip.width) : look.bank + 0.03;
    return plan.place(u, v, height(...station.at) + top + radius * 1.5);
  });
  const free = path.filter((point, i) => i === 0 || point.distanceTo(path[i - 1]!) > 0.02);
  metal.tube(free, radius, { sides: look.fine ? 20 : 6 });
  const feet = look.fine ? 1.4 : 5;
  let last = -1;
  for (let i = 1; i < free.length - 1; i++) {
    const [a, b] = [free[i]!, free[i + 1]!];
    if (last >= 0 && a.distanceTo(free[last]!) < feet) continue;
    last = i;
    const along = b.clone().sub(a).normalize();
    if (look.fine) metal.tube([a.clone().addScaledVector(along, -0.045), a.clone().addScaledVector(along, 0.045)], radius * 1.3, { sides: look.fine ? 20 : 6, crease: 40 });
    metal.bar([a.clone().setY(a.y - radius * 2.2 - 0.05), a.clone().setY(a.y - radius * 0.6)], { width: radius * 1.5, height: 0.05, bevel: 0.006, up: along });
  }
}

/** Broken lumps of the road surface. They lie where the wheels throw them, near the edge. */
export function addRubble({ plan, height, look }: Site, skin: Skin, strip: Strip, count: number, rng: Rng): void {
  const { fine } = look;
  const gutter = strip.paved ? look.gutter : 0;
  for (let i = 0; i < count; i++) {
    const station = rng.pick(strip.stations);
    if (station.calm < 0.9) continue;
    const d = -gutter - rng.range(0.12, 0.7);
    const [u, v]: Flat = [station.at[0] + station.n[0] * d, station.at[1] + station.n[1] * d];
    const size = rng.range(0.03, 0.085);
    const sides = fine ? 9 : 5;
    const bumps = Array.from({ length: sides }, () => rng.range(0.78, 1.15));
    const tall = size * rng.range(0.6, 1);
    const base = plan.place(u, v, height(u, v) - size * 0.3);
    const lean = new MATHS.Vector3(rng.range(-0.25, 0.25), 1, rng.range(-0.25, 0.25)).normalize();
    skin.lathe(base, lean, [[size * 0.8, 0], [size, tall * 0.35], [size * 0.9, tall * 0.8], [size * 0.62, tall], [size * 0.1, tall * 1.08]], {
      sides, crease: 28, shape: (t, angle) => bumps[Math.round((angle / (Math.PI * 2)) * sides) % sides]! * (1 + 0.1 * Math.sin(angle * 2 + t * 4)), tint: () => [0.95, 0.94, 0.92], shift: [rng.range(0, 2), rng.range(0, 2)],
    });
  }
}


/** Grates along the kerbs, shared out over all sides that have a pavement. */
export function addDrains(site: Site, metal: Skin, count: number, rng: Rng): void {
  const paved = site.plan.strips.filter((strip) => strip.paved);
  if (paved.length === 0) return;
  const turns = Math.ceil(count / paved.length);
  const taken: { strip: Strip; s: number }[] = [];
  for (let i = 0; i < count; i++) {
    const strip = paved[i % paved.length]!;
    const { stations } = strip;
    const wanted = stations.at(-1)!.s * ((Math.floor(i / paved.length) + rng.range(0.3, 0.7)) / turns);
    // Beside a lowered kerb people walk, so the drain moves on.
    // A grate is straight, so beside a bent kerb it would cut into the stones.
    const isStraight = (i: number) => stations.every(({ s, n }) => Math.abs(s - stations[i]!.s) > 0.45 || n[0] * stations[i]!.n[0] + n[1] * stations[i]!.n[1] > 0.995);
    const index = stations.findIndex(({ s, calm, drop }, i) => s >= wanted && calm > 0.95 && drop === 0 && isStraight(i));
    const s = stations[index]?.s;
    if (s === undefined || index === 0 || taken.some((other) => other.strip === strip && Math.abs(other.s - s) < 0.8)) continue;
    taken.push({ strip, s });
    addDrain(site, metal, strip, index);
  }
}
