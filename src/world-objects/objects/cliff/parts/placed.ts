/** What lies at the foot of the cliff and what grows on it. All of it comes from other objects. */
import * as MATHS from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import type { Rng } from "../../../kit/rng.ts";
import fern from "../../fern/generator.ts";
import grass from "../../grass-clump/generator.ts";
import ivy from "../../ivy/generator.ts";
import boulder from "../../boulder/generator.ts";
import pebbles from "../../river-stones/generator.ts";
import { opened } from "./form.ts";
import { clamp, mix } from "./noise.ts";
import type { Kind, Rock } from "./rock.ts";
import type { RunRock } from "./run.ts";
import type { Bent, Spot } from "./skin.ts";

/** How a block of each rock breaks: height and depth for a width of 1, its number of faces, and how worn it is. */
const BLOCKS: Record<Kind, { tall: number; deep: number; faces: number; worn: number }> = {
  sandstone: { tall: 0.5, deep: 0.8, faces: 9, worn: 0.4 },
  granite: { tall: 0.72, deep: 0.85, faces: 9, worn: 0.25 },
  basalt: { tall: 0.5, deep: 0.5, faces: 9, worn: 0.12 },
  chalk: { tall: 0.66, deep: 0.9, faces: 12, worn: 0.45 },
  slate: { tall: 0.26, deep: 0.7, faces: 8, worn: 0.05 },
  "red sandstone": { tall: 0.5, deep: 0.8, faces: 9, worn: 0.3 },
  limestone: { tall: 0.6, deep: 0.85, faces: 10, worn: 0.45 },
  lava: { tall: 0.75, deep: 0.9, faces: 13, worn: 0.1 },
  ice: { tall: 0.8, deep: 0.8, faces: 8, worn: 0.3 },
};

export const trianglesOf = (object: MATHS.Object3D): number => {
  let count = 0;
  object.traverse((part) => {
    if (part instanceof MATHS.Mesh) count += (part.geometry as MATHS.BufferGeometry).getAttribute("position").count / 3;
  });
  return count;
};

/** Where the rock begins, seen from the front at a height, or null in an opening. */
export function frontOf(rock: Rock, s: number, y: number): number | null {
  const { depth } = rock.settings;
  const far = rock.front + 3;
  for (let z = far; z > -depth; z -= 0.12) {
    if (rock.solid(s, y, z) >= 0) continue;
    let [out, inside] = [z + 0.12, z];
    for (let i = 0; i < 7; i++) {
      const half = (out + inside) / 2;
      if (rock.solid(s, y, half) < 0) inside = half;
      else out = half;
    }
    return inside;
  }
  return null;
}

/** Takes the rock of the cliff for a stone that has another one. */
function inRock(object: MATHS.Object3D, stone: MATHS.Material): MATHS.Object3D {
  object.traverse((part) => {
    if (part instanceof MATHS.Mesh && !Array.isArray(part.material) && ["granite", "river stone"].includes((part.material as MATHS.Material).name)) part.material = stone;
  });
  return object;
}

/** Nothing lies in an opening, on the way or in the water. */
function isKept(rock: Rock, s: number, radius: number): boolean {
  const { settings: r, run } = rock;
  if (r.opening !== "none" && opened(r, s, 0.2, 0) < radius) return true;
  if (!run) return false;
  const { channel, way, wayLeft, length } = run.settings;
  return (channel > 0 && Math.abs(s) < channel * 0.8 + radius) || (way !== "none" && (wayLeft ? s : -s) > length * 0.2);
}

export function fallen(rock: Rock, bent: Bent, use: BuildContext["use"], stone: MATHS.Material, count: number, rng: Rng): MATHS.Group {
  const group = new MATHS.Group();
  const { settings: r } = rock;
  const shape = BLOCKS[r.kind];
  const largest = Math.min(r.block * 0.95, r.height * 0.3, r.length * 0.25, 1.9);
  // A cliff of a metre has no blocks to lose.
  if (largest < 0.31) return group;
  const taken: { x: number; z: number; radius: number }[] = [];
  const settle = (object: MATHS.Object3D, s: number, z: number, turn: number, low: number) => {
    // The slope of loose stones is not made further out than this.
    const y = z > rock.front + (r.stack ? 0.2 : 0.9) ? Math.min(rock.ground(s, z), 0) : rock.ground(s, r.scree > 2.5 ? z + 0.8 : z);
    object.position.copy(bent.point(s, y - low, z));
    object.rotation.y = bent.turn(s) + turn;
    if (y > 0.06) object.rotation.x = 0.3;
    group.add(object);
  };
  for (let i = 0; i < Math.min(count, r.length * 1.4); i++) {
    const own = rng.fork(`block ${i}`);
    const wide = largest * mix(1, 0.34, (i / Math.max(count - 1, 1)) ** 0.6) * own.range(0.85, 1.1);
    const radius = wide * 0.6;
    for (let turn = 0; turn < 12; turn++) {
      const s = own.range(-1, 1) * Math.max(r.length / 2 - radius - 0.15, 0.1);
      const foot = frontOf(rock, s, Math.max(rock.ground(s, 0.3), 0) + radius * 0.4);
      if (foot === null || isKept(rock, s, radius)) continue;
      const z = Math.max(foot, r.stack ? -r.depth * 0.5 : foot) + radius * own.range(0.75, 1.1) + (own.range(0, 1) ** 2) * Math.min(r.scree / 0.7 + r.height * 0.16, 4.5);
      if (taken.some((other) => Math.hypot(other.x - s, other.z - z) < (other.radius + radius) * 0.95)) continue;
      taken.push({ x: s, z, radius });
      const piece = use(boulder, {
        width: clamp(wide, 0.6, 5), height: clamp(wide * shape.tall * own.range(0.85, 1.15), 0.4, 5), depth: clamp(wide * shape.deep, 0.6, 5),
        joints: shape.faces, weathering: clamp(shape.worn + r.worn * 0.4), irregular: 0.75, undercut: 0.1, ledges: 1, cracks: 0, peel: 0, roughness: 0.5, sink: 0.1, lichen: 0, moss: 0, rubble: 0, damp: 0, rust: 0,
      }, 1 + (i % 3), i === 0 ? 0.25 : 0.17);
      const small = clamp(wide / 0.6, 0.72, 1);
      piece.scale.setScalar(small);
      settle(inRock(piece, stone), s, z, own.range(0, 6.28), 0.05 * wide);
      break;
    }
  }
  // Broken small stuff lies between the blocks.
  const heaps = r.length < 5 ? 0 : Math.min(Math.round(count / 4), 1);
  for (let i = 0; i < heaps; i++) {
    const own = rng.fork(`small ${i}`);
    const s = (i + 0.5 - heaps / 2) * r.length * 0.42 + own.range(-0.5, 0.5);
    const foot = frontOf(rock, s, 0.15);
    if (foot === null || isKept(rock, s, 1)) continue;
    const width = Math.min(2.4, r.length * 0.3);
    const flat = r.kind === "slate" ? 0.95 : 0.4;
    const heap = use(pebbles, { count: 12, largest: clamp(largest * 0.36, 0.12, 0.45), sizes: 0.7, width, depth: 0.7, heap: 0, flat, long: 0.5, worn: clamp(0.12 + r.worn * 0.5), uneven: 1, tilt: 0.3, mixed: 0, veins: 0, layers: 0 }, 1 + i, 0.17);
    // They lie where the slope has ended. On a steep one half of them would hang in the air.
    let out = foot + 0.55;
    while (rock.ground(s, out) > 0.07 && out < foot + 3) out += 0.1;
    settle(inRock(heap, stone), s, out, 0, 0.01);
    heap.rotation.x = 0;
    heap.position.y = -0.01;
  }
  return group;
}

/** Where a piece runs out into the ground, small stones go on for a while. */
export function spilled(rock: RunRock, bent: Bent, use: BuildContext["use"], stone: MATHS.Material): MATHS.Group {
  const group = new MATHS.Group();
  const { left, right, length, block, worn } = rock.run.settings;
  for (const [end, side] of [[left, -1], [right, 1]] as const) {
    if (end.height > 0) continue;
    for (const [i, [from, far]] of ([[1.5, 0.35], [0.8, -0.9]] as const).entries()) {
      const heap = use(pebbles, { count: 9, largest: clamp(block * 0.24, 0.14, 0.42), sizes: 0.8, width: 1.5, depth: 1.1, heap: 0, flat: 0.35, long: 0.5, worn: clamp(0.15 + worn * 0.5), uneven: 1, tilt: 0.3, mixed: 0, veins: 0, layers: 0 }, 5 + i, 0.17);
      heap.position.copy(bent.point(side * (length / 2 - from), -0.01, far));
      heap.rotation.y = bent.turn(side * length * 0.4) + i * 2;
      group.add(inRock(heap, stone));
    }
  }
  return group;
}

/** Ivy that begins on the edge of the top and hangs down in front of the rock. */
export function hanging(rock: RunRock, bent: Bent, use: BuildContext["use"], { count, share }: { count: number; share: number }, rng: Rng): MATHS.Group {
  const group = new MATHS.Group();
  const { length, channel } = rock.run.settings;
  // Two that hang in the same place would lie in each other.
  const room = Math.min(count, Math.floor(length / 1.1));
  for (let i = 0; i < room; i++) {
    const own = rng.fork(`hanging ${i}`);
    const s = ((i + 0.5) / room - 0.5) * (length - 1.6) + own.range(-0.3, 0.3);
    const high = rock.run.crest(s) - own.range(0, 0.25);
    if (high < 1.2 || Math.abs(s) < channel * 0.5) continue;
    const long = clamp(high * own.range(0.3, 0.6), 0.6, 4);
    // It hangs free from the place that stands out most.
    const fronts = [0, 0.25, 0.5, 0.8].flatMap((share) => [-0.3, 0.3].map((side) => frontOf(rock, s + side, high - 0.15 - share * long) ?? -9));
    const z = Math.max(...fronts);
    if (z < -rock.settings.depth) continue;
    const plant = use(ivy, { width: 1.3, height: long, density: 0.75, age: 0.2, hang: 1, over: 0.3, shoots: 0.5, thick: 0.1, wander: 0.5, leaf: 0.11, lobes: 0.3, fallen: 0, wall: false }, 1 + (i % 2), share);
    plant.position.copy(bent.point(s, high - long, z - 0.02));
    plant.rotation.y = bent.turn(s);
    group.add(plant);
  }
  return group;
}

/** Tufts of grass and ferns, only where a ledge or the top gives them room. */
export function growing(bent: Bent, level: readonly Spot[], use: BuildContext["use"], wanted: { grass: number; ferns: number; share: number; sunk: number }, rng: Rng): MATHS.Group {
  const group = new MATHS.Group();
  const places = level.filter(({ y, area }) => y > 0.3 && area > 0.01);
  if (places.length === 0) return group;
  const total = places.reduce((sum, { area }) => sum + Math.min(area, 0.5), 0);
  const taken: Spot[] = [];
  const pick = (own: Rng, room: number): Spot | null => {
    for (let turn = 0; turn < 8; turn++) {
      let left = own.range(0, total);
      const spot = places.find(({ area }) => (left -= Math.min(area, 0.5)) <= 0) ?? places[0]!;
      if (taken.some((other) => Math.hypot(other.s - spot.s, other.y - spot.y, other.z - spot.z) < room)) continue;
      taken.push(spot);
      return spot;
    }
    return null;
  };
  const plant = (object: MATHS.Object3D, spot: Spot, own: Rng, size: number) => {
    object.position.copy(bent.point(spot.s, spot.y - wanted.sunk, spot.z));
    object.rotation.y = own.range(0, 6.28);
    object.scale.setScalar(size * own.range(0.8, 1.25));
    group.add(object);
  };
  for (let i = 0; i < wanted.ferns; i++) {
    const own = rng.fork(`fern ${i}`);
    const spot = pick(own, 0.45);
    if (spot) plant(use(fern, { fronds: 9, long: 0.5, fall: 0.85, rise: 0.6, pairs: 10, feathered: 0, young: 0, dead: 0 }, 1 + (i % 2), wanted.share), spot, own, 1);
  }
  for (let i = 0; i < wanted.grass; i++) {
    const own = rng.fork(`grass ${i}`);
    const spot = pick(own, 0.2);
    if (spot) plant(use(grass, { height: 0.32, tillers: 26, crown: 0.06, width: 0.008, splay: 0.5, droop: 0.5, dead: 0, broken: 0, tips: 0.5, heads: 0 }, 1 + (i % 3), wanted.share), spot, own, 1);
  }
  return group;
}
