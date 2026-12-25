/** What people and time add: rock bolts with cables and a monitor, a carved sign, and a dead tree that grips the rock. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { framesOf, Skin } from "../../../kit/shape.ts";
import type { Rock } from "./body.ts";
import { axesAt, bendAt } from "./cover.ts";
import { joined, type Triple } from "./mesh.ts";
import type { Spot } from "./surface.ts";

const TURN = Math.PI * 2;
const UP = new MATHS.Vector3(0, 1, 0);

/** A place on the rock that a part already uses. */
export interface Taken {
  at: MATHS.Vector3;
  radius: number;
}
const isFree = (at: MATHS.Vector3, radius: number, taken: readonly Taken[]) => taken.every((other) => other.at.distanceTo(at) > other.radius + radius);

/** The flattest place whose surface looks in a direction. */
function flatSpot(rock: Rock, towards: MATHS.Vector3, radius: number, low: number, rng: Rng, taken: readonly Taken[]): Spot {
  // A very low rock may have no such place. Then its highest point carries the part.
  let best = rock.spots.reduce((high, spot) => (spot.at.y > high.at.y ? spot : high));
  let least = Infinity;
  for (let i = 0; i < 60; i++) {
    const spot = rock.spots[rng.int(0, rock.spots.length - 1)]!;
    const facing = spot.normal.dot(towards);
    if (facing < 0.35 || spot.at.y < low || !isFree(spot.at, radius, taken)) continue;
    const cost = bendAt(rock, spot, radius) + (1 - facing) * 1.1;
    if (cost < least) [best, least] = [spot, cost];
  }
  return best;
}

interface LineSettings {
  steps: number;
  /** Height above the rock. */
  up: number;
  thick: number;
  /** Cables that are already there. */
  under?: readonly Taken[];
}

/** A tight line over the rock from one point to another. It lies on what stands out and bridges the hollows. */
function tightLine(rock: Rock, a: MATHS.Vector3, b: MATHS.Vector3, { steps, up, thick, under = [] }: LineSettings): MATHS.Vector3[] {
  const line = Array.from({ length: steps }, (_, i) => rock.onto(a.clone().lerp(b, i / (steps - 1)))).map(({ at, normal }) => ({ at: at.addScaledVector(normal, up), normal }));
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 1; i < steps - 1; i++) {
      const { at, normal } = line[i]!;
      const middle = line[i - 1]!.at.clone().lerp(line[i + 1]!.at, 0.5);
      if (middle.clone().sub(at).dot(normal) > 0) at.copy(middle);
    }
  }
  // Where it crosses a cable that is already there, it goes over it.
  const free = line.map(({ at }) => at.clone());
  line.forEach(({ at, normal }, i) => {
    const near = Math.max(free[i]!.distanceTo(free[Math.max(i - 1, 0)]!), free[i]!.distanceTo(free[Math.min(i + 1, steps - 1)]!)) + thick;
    let lift = 0;
    for (const other of under) {
      const away = other.at.clone().sub(free[i]!);
      const rise = away.dot(normal);
      if (away.addScaledVector(normal, -rise).length() < near + other.radius) lift = Math.max(lift, rise + (thick + other.radius) * 1.2);
    }
    at.addScaledVector(normal, lift);
  });
  const path = [line[0]!.at];
  for (const { at } of line) if (at.distanceTo(path.at(-1)!) > thick * 2.5) path.push(at);
  return path;
}

/** Points along a cable, closer together than it is thick. */
function alongCable(path: readonly MATHS.Vector3[], radius: number): Taken[] {
  return path.slice(1).flatMap((end, i) => {
    const count = Math.ceil(end.distanceTo(path[i]!) / radius);
    return Array.from({ length: count }, (_, k) => ({ at: path[i]!.clone().lerp(end, k / count), radius }));
  });
}

/** Two cables that leave a plate in nearly the same direction would lie in each other. */
function isApart(plate: MATHS.Vector3, to: MATHS.Vector3, laid: readonly (readonly [MATHS.Vector3, MATHS.Vector3])[]): boolean {
  return laid.every(([a, b]) => {
    const other = a === plate ? b : b === plate ? a : null;
    return !other || other.clone().sub(plate).angleTo(to.clone().sub(plate)) > 0.6;
  });
}

export interface AnchorSettings {
  amount: number;
  /** Shorter side of the boulder in metres. */
  size: number;
  height: number;
  detail: number;
  taken: Taken[];
}

/** Anchors of a loose boulder beside a road: dished plates on bolts, tied together with steel cable. */
export function anchors(rock: Rock, { amount, size, height, detail, taken }: AnchorSettings, rng: Rng): Skin {
  const skin = new Skin();
  const plate = Math.min(0.13, size * 0.075);
  const count = 3 + Math.round(amount * 4);
  const turn = rng.range(0, 0.8);
  const spots: Spot[] = [];
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * TURN;
    const towards = new MATHS.Vector3(Math.cos(angle), 0.45, Math.sin(angle)).normalize();
    const spot = flatSpot(rock, towards, plate * 1.2, height * 0.3, rng.fork(`bolt ${i}`), taken);
    // A small rock has no room for every bolt.
    if (!isFree(spot.at, plate * 1.2, taken)) continue;
    spots.push(spot);
    taken.push({ at: spot.at, radius: plate * 1.8 });
  }
  // In order around the rock, and never more than half way round, no cable crosses another one.
  const bearing = ({ at }: Spot) => Math.atan2(at.z - rock.centre.z, at.x - rock.centre.x);
  spots.sort((a, b) => bearing(a) - bearing(b));
  const laid: [MATHS.Vector3, MATHS.Vector3][] = [];
  const cables: Taken[] = [];
  spots.forEach((spot, i) => {
    const { at, normal } = spot;
    const [side] = axesAt(normal, rng.range(0, 1.5));
    const base = at.clone().addScaledVector(normal, -plate * 0.35);
    const p = plate;
    skin.lathe(base, normal, [[p, 0], [p, p * 0.44], [p * 0.95, p * 0.52], [p * 0.55, p * 0.6], [p * 0.4, p * 0.74], [p * 0.26, p * 0.74]], { sides: detail > 0.35 ? 8 : 4, up: side, crease: 30, shape: (_, angle) => 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)), 0.76) });
    skin.lathe(base, normal, [[p * 0.27, p * 0.6], [p * 0.3, p * 0.76], [p * 0.3, p * 1.05], [p * 0.24, p * 1.12]], { sides: 6, up: side, crease: 25 });
    if (detail > 0.35) skin.lathe(base, normal, [[p * 0.13, p], [p * 0.13, p * 1.5], [p * 0.09, p * 1.56]], { sides: 10, crease: 40 });
    // The cable runs from plate to plate over the rock.
    const next = spots[(i + 1) % spots.length]!;
    if (spots.length < 2 || (spots.length === 2 && i === 1)) return;
    const round = (bearing(next) - bearing(spot) + TURN) % TURN;
    if (spots.length > 2 && round > Math.PI * 0.95) return;
    if (!isApart(at, next.at, laid) || !isApart(next.at, at, laid)) return;
    const steps = Math.max(5, Math.round(26 * detail));
    const thick = plate * 0.13;
    // Both ends lie inside their plates, before the nut, so the ends of two cables do not meet there.
    const inside = (end: Spot, to: Spot) => {
      const way = to.at.clone().sub(end.at);
      return end.at.clone().addScaledVector(way.addScaledVector(end.normal, -way.dot(end.normal)).normalize(), plate * 0.38).addScaledVector(end.normal, thick * 0.8);
    };
    const between = tightLine(rock, at, next.at, { steps: steps + 1, up: thick * 0.8 + rock.spacing * 0.12, thick }).filter((point) => Math.min(point.distanceTo(at), point.distanceTo(next.at)) > plate * 0.9);
    const path = [inside(spot, next), ...between, inside(next, spot)];
    laid.push([at, next.at]);
    cables.push(...alongCable(path, thick));
    skin.tube(path, thick, { sides: detail > 0.35 ? 7 : 4, up: axesAt(normal, 0.3 + i * 0.55)[0] });
  });
  if (amount > 0.5) monitor(rock, skin, plate, { amount, size, height, detail, taken: [...taken, ...cables] }, cables, rng.fork("monitor"));
  return skin;
}

/** A box that watches the movement of the rock, with a mast and a line down to the ground. */
function monitor(rock: Rock, skin: Skin, plate: number, { height, detail, taken }: AnchorSettings, cables: readonly Taken[], rng: Rng): void {
  const { at, normal } = flatSpot(rock, new MATHS.Vector3(0.35, 0.5, 0.8).normalize(), plate * 1.5, height * 0.4, rng, taken);
  const up = UP.clone().addScaledVector(normal, -UP.dot(normal)).normalize();
  const side = up.clone().cross(normal);
  const from = at.clone().addScaledVector(normal, -plate * 0.4);
  const put = (x: number, y: number, z: number) => from.clone().addScaledVector(side, x * plate).addScaledVector(up, y * plate).addScaledVector(normal, z * plate);
  skin.bar([put(0, 0, 0), put(0, 0, 0.8), put(0.02, 0.02, 1.7)], { width: plate * 2.5, height: plate * 1.8, bevel: plate * 0.16, up });
  skin.bar([put(0, 0, 1.6), put(0, 0, 1.84)], { width: plate * 2, height: plate * 1.3, bevel: plate * 0.1, up });
  skin.lathe(put(0.5, 0, 1.75), normal, [[plate * 0.36, 0], [plate * 0.36, plate * 0.22], [plate * 0.27, plate * 0.27], [plate * 0.2, plate * 0.16]], { sides: detail > 0.35 ? 14 : 6, crease: 30 });
  const mast = put(-0.8, 0.5, 0.9);
  skin.tube([mast, mast.clone().addScaledVector(UP, plate * 2.4), mast.clone().addScaledVector(UP, plate * 5)], (t) => plate * (0.12 - 0.06 * t), { sides: 6, up: side });
  const foot = new MATHS.Vector3(at.x * 1.25, -height * 0.02, at.z * 1.25);
  const steps = Math.max(5, Math.round(22 * detail));
  const start = put(0.5, -0.6, 0.7);
  const path = tightLine(rock, start.clone().lerp(foot, 0.06), foot, { steps, up: plate * 0.12 + rock.spacing * 0.1, thick: plate * 0.16, under: cables });
  skin.tube([start, ...path, new MATHS.Vector3(path.at(-1)!.x * 1.06, -height * 0.02, path.at(-1)!.z * 1.06)], plate * 0.16, { sides: detail > 0.35 ? 8 : 4, up: normal });
}

export interface CarvingSettings {
  /** 0 to 1: how rich the sign is. */
  amount: number;
  radius: number;
  height: number;
  detail: number;
  tint: Triple;
  taken: Taken[];
}

/** A sign cut in relief: a ring with a three-armed spiral and short strokes around it. */
export function carving(rock: Rock, { amount, radius, height, detail, tint, taken }: CarvingSettings, rng: Rng): MATHS.BufferGeometry {
  const spot = flatSpot(rock, new MATHS.Vector3(0.3, 0.12, 0.95).normalize(), radius * 1.15, height * 0.3, rng, []);
  taken.push({ at: spot.at, radius: radius * 1.45 });
  const [side, up] = (() => {
    const y = UP.clone().addScaledVector(spot.normal, -UP.dot(spot.normal)).normalize();
    return [y.clone().cross(spot.normal), y];
  })();
  const points: MATHS.Vector3[] = [];
  const flats: [number, number][] = [];
  const triangles: number[] = [];
  const high = radius * 0.085 + rock.spacing * 0.2 + height * 0.001;
  const across = [[-0.62, -0.7], [-0.36, 0.86], [0, 1], [0.36, 0.86], [0.62, -0.7]] as const;
  const stroke = (line: [number, number][], width: number, closed: boolean) => {
    const start = points.length;
    line.forEach(([x, y], i) => {
      const before = line[i === 0 ? (closed ? line.length - 1 : 0) : i - 1]!;
      const after = line[i === line.length - 1 ? (closed ? 0 : i) : i + 1]!;
      const long = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      const [nx, ny] = [-(after[1] - before[1]) / long, (after[0] - before[0]) / long];
      // The ends of an open stroke run into the rock.
      const end = !closed && (i === 0 || i === line.length - 1) ? -0.6 : 1;
      for (const [off, lift] of across) {
        const [px, py] = [(x + nx * off * width) * radius, (y + ny * off * width) * radius];
        // Straight down onto the rock, so the sign keeps its form and never folds where the rock bends.
        const flat = spot.at.clone().addScaledVector(side, px).addScaledVector(up, py);
        let rise = 0;
        for (let pass = 0; pass < 3; pass++) rise = rock.onto(flat.clone().addScaledVector(spot.normal, rise)).at.sub(spot.at).dot(spot.normal);
        points.push(flat.addScaledVector(spot.normal, Math.min(Math.max(rise, -radius), radius) + high * Math.min(lift, end)));
        const [mine, last] = [points.at(-1)!, points.at(-6)];
        // Texture coordinates follow the surface: across the stroke and along it.
        const row = flats.length % 5;
        flats.push([row === 0 ? 0 : flats.at(-1)![0] + mine.distanceTo(points.at(-2)!), i === 0 ? 0 : (flats.at(-5)?.[1] ?? 0) + mine.distanceTo(last!)]);
      }
    });
    const rows = closed ? line.length : line.length - 1;
    for (let r = 0; r < rows; r++) {
      const [a, b] = [start + r * 5, start + ((r + 1) % line.length) * 5];
      for (let k = 0; k < 4; k++) triangles.push(a + k, b + k, b + k + 1, a + k, b + k + 1, a + k + 1);
    }
  };
  const smooth = (count: number) => Math.max(5, Math.round(count * detail));
  const circle = (size: number, width: number) => {
    const count = smooth(56) + 4;
    stroke(Array.from({ length: count }, (_, i) => [Math.cos((i / count) * TURN) * size, Math.sin((i / count) * TURN) * size]), width, true);
  };
  circle(1, 0.13);
  const arms = amount > 0.5 ? 3 : 2;
  for (let arm = 0; arm < arms; arm++) {
    const count = smooth(34);
    stroke(Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count;
      const angle = (arm / arms) * TURN + t * 3.4;
      // The arms start apart, so they do not lie over each other in the middle.
      const size = 0.2 + 0.58 * Math.sin(t * Math.PI * 0.62);
      return [Math.cos(angle) * size, Math.sin(angle) * size];
    }), 0.12, false);
  }
  if (amount > 0.25 && detail > 0.35) {
    const marks = Math.round(8 + amount * 8);
    for (let i = 0; i < marks; i++) {
      const angle = (i / marks) * TURN;
      const [near, far] = [1.05, i % 2 === 0 ? 1.42 : 1.3];
      const line = [near, near + 0.05, far - 0.04, far].map((size): [number, number] => [Math.cos(angle) * size, Math.sin(angle) * size]);
      // Where the rock ends, there is nothing to cut a mark into.
      const lies = line.every(([x, y]) => {
        const flat = spot.at.clone().addScaledVector(side, x * radius).addScaledVector(up, y * radius);
        return Math.abs(rock.onto(flat).at.sub(flat).dot(spot.normal)) < radius * 0.3;
      });
      if (lies) stroke(line, 0.09, false);
    }
  }
  return joined({ points, triangles, crease: 35, tints: points.map(() => tint), uvs: (corners) => corners.map((corner) => flats[corner]!) }).geometry;
}

export interface RootSettings {
  amount: number;
  size: number;
  height: number;
  detail: number;
}

/** The stump of a dead tree on the rock. Its roots found the way down to the ground. */
export function deadTree(rock: Rock, { amount, size, height, detail }: RootSettings, rng: Rng): Skin {
  const skin = new Skin();
  const top = rock.onto(new MATHS.Vector3(0, height * 3, 0));
  const thick = Math.min(size * 0.055, 0.11) * (0.7 + amount * 0.6);
  const sides = detail > 0.35 ? 11 : 5;
  const count = 3 + Math.round(amount * 4);
  const turn = rng.range(0, TURN);
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`root ${i}`);
    const angle = turn + ((i + own.range(-0.3, 0.3)) / count) * TURN;
    const [bend, wave] = [own.range(-0.6, 0.6), own.range(0, TURN)];
    const steps = Math.max(7, Math.round(34 * detail));
    const path: MATHS.Vector3[] = [top.at.clone().addScaledVector(UP, thick * 0.9)];
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      // From the top over the shoulder to the foot, wandering to the sides.
      const around = angle + bend * t + Math.sin(t * 9 + wave) * 0.16 * t;
      const fall = Math.min(t * 1.12, 1) * Math.PI * 0.62;
      const towards = new MATHS.Vector3(Math.cos(around) * Math.sin(fall) * size * 2, Math.cos(fall) * height * 1.4 + height * 0.35, Math.sin(around) * Math.sin(fall) * size * 2);
      const on = rock.onto(towards.add(new MATHS.Vector3(top.at.x, 0, top.at.z)));
      const point = on.at.addScaledVector(on.normal, thick * (0.55 - 0.4 * t));
      if (point.distanceTo(path.at(-1)!) < thick * 0.35) continue;
      path.push(point);
      if (point.y < -0.02) break;
    }
    const knots = own.range(0, TURN);
    skin.tube(path, (t) => thick * (0.95 - 0.68 * t) * (1 + 0.13 * Math.sin(t * 24 + knots)), { sides, shift: [own.range(0, 1), own.range(0, 1)], shape: (t, a) => 1 + 0.14 * Math.sin(a * 3 + t * 7 + knots) });
  }
  const tall = thick * (3 + amount * 4);
  const lean = new MATHS.Vector3(rng.range(-0.25, 0.25), 1, rng.range(-0.25, 0.25)).normalize();
  const base = top.at.clone().addScaledVector(UP, -thick);
  const rows = detail > 0.35 ? [0, 0.12, 0.3, 0.5, 0.7, 0.86, 1] : [0, 0.25, 0.7, 1];
  const [frame] = framesOf([base, base.clone().add(lean)], new MATHS.Vector3(0, 0, 1));
  const round = detail > 0.35 ? 18 : 7;
  const teeth = Array.from({ length: round }, () => rng.range(-0.3, 0.22));
  const rings = rows.map((t) => Array.from({ length: round }, (_, i) => {
    const angle = (i / round) * TURN;
    const reach = thick * (1.15 + 1.1 * (1 - t) ** 4) * (1 + 0.12 * Math.sin(angle * 5 + 1) + 0.06 * Math.sin(angle * 9)) * (t === 1 ? 0.86 : 1);
    // The break is ragged.
    const rise = tall * t * (1 + (t > 0.8 ? teeth[i]! * (t === 1 ? 1 : 0.6) : 0));
    return base.clone().addScaledVector(lean, rise).addScaledVector(frame!.side, Math.cos(angle) * reach).addScaledVector(frame!.up, Math.sin(angle) * reach);
  }));
  skin.loft(rings, { crease: 45 });
  return skin;
}
