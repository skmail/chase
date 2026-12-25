/**
 * Patterns that grow on the skin of an animal. Each cell of the skin wakes its near neighbours and calms those further away,
 * and after some rounds spots, stripes or a net stand there by themselves. So the pattern follows the form: it closes to rings
 * around a thin leg and has no seam. Turing's idea, in the form of D. Young (1984).
 */
import type { Rng } from "../rng.ts";
import { clamp, mix, type V3 } from "../animal/numbers.ts";

/** A point of the skin with the part of the body that it belongs to. */
export interface Cell {
  at: V3;
  part: number;
}
export interface Growth<T extends Cell> {
  /** From the middle of one spot to the next, in metres, at a place. */
  size: (cell: T) => number;
  /** The way in which cells wake each other further than elsewhere: along the stripes. Its length is how much, 0 to 1. */
  way: (cell: T) => V3;
  /** Below 0 single spots, 0 stripes and mazes, above 0 a net with holes. */
  cover: number;
  /** Two legs do not touch each other: 0 where a leg belongs to the trunk, 1 where it stands alone. */
  alone: (cell: T) => number;
  /** Rounds. A few leave blots of all sizes, many make an even pattern. */
  rounds: number;
  /** 0 to 1: how far the spots grow until they meet and only a net is left between them. */
  meet: number;
}
/** What the pattern knows of a place: above 0 it is inside a mark, and 1 is the middle of it. */
export type Grown<T extends Cell> = (cell: T) => number;

/** The near and the far reach, in parts of the distance between two spots, and where the far one ends. */
const [NEAR, FAR, END] = [0.153, 0.306, 0.68];
/** So many cells on the way from one spot to the next. */
const CELLS = 8;

/** Finds what lies near a point. */
class Boxes {
  private readonly size: number;
  private readonly boxes = new Map<number, number[]>();

  constructor(points: readonly Readonly<V3>[], size: number) {
    this.size = size;
    points.forEach((point, i) => {
      const name = this.name(...this.box(point));
      const own = this.boxes.get(name);
      if (own) own.push(i);
      else this.boxes.set(name, [i]);
    });
  }
  /** How far a place is from the nearest side of a box along one axis. */
  private beside(at: number, box: number): number {
    const low = (box - 512) * this.size;
    return Math.max(low - at, at - low - this.size, 0);
  }
  private box({ x, y, z }: Readonly<V3>): [number, number, number] {
    return [Math.floor(x / this.size) + 512, Math.floor(y / this.size) + 512, Math.floor(z / this.size) + 512];
  }
  private name(x: number, y: number, z: number): number {
    return (x * 1024 + y) * 1024 + z;
  }
  near(point: Readonly<V3>, reach: number, visit: (i: number) => void): void {
    const [x, y, z] = this.box(point);
    const n = Math.ceil(reach / this.size);
    const most = reach * reach * 1.0001;
    for (let i = x - n; i <= x + n; i++) {
      const a = this.beside(point.x, i) ** 2;
      for (let j = y - n; j <= y + n; j++) {
        const b = a + this.beside(point.y, j) ** 2;
        if (b > most) continue;
        for (let k = z - n; k <= z + n; k++) {
          if (b + this.beside(point.z, k) ** 2 > most) continue;
          const own = this.boxes.get(this.name(i, j, k));
          if (own) for (const one of own) visit(one);
        }
      }
    }
  }
}

/** One cell of the calculation, for all points of the skin that lie close together. */
interface Own extends Cell {
  size: number;
  way: V3;
  alone: number;
  many: number;
}

/** The start: waves of about the right length in all directions, so the result moves softly when a number changes. */
function wavesOf(rng: Rng): (at: Readonly<V3>, size: number) => number {
  const waves = Array.from({ length: 28 }, () => {
    const [high, turn] = [rng.range(-1, 1), rng.range(0, Math.PI * 2)];
    const flat = Math.sqrt(1 - high * high);
    const often = rng.range(0.75, 1.35) * Math.PI * 2;
    return [Math.cos(turn) * flat * often, high * often, Math.sin(turn) * flat * often, rng.range(0, Math.PI * 2)] as const;
  });
  return ({ x, y, z }, size) => waves.reduce((sum, [a, b, c, start]) => sum + Math.sin((a * x + b * y + c * z) / size + start), 0) / Math.sqrt(waves.length / 2);
}

export function grow<T extends Cell>(cells: readonly T[], { size: sizeOf, way: wayOf, alone: aloneOf, cover, rounds, meet }: Growth<T>, rng: Rng): Grown<T> {
  const start = wavesOf(rng);
  // Cells that lie closer than the pattern needs are taken together.
  const seen = new Map<string, number>();
  const own: Own[] = [];
  cells.forEach((cell) => {
    const { at, part } = cell;
    const size = sizeOf(cell);
    // Boxes of a few sizes only, so neighbours fall into the same one.
    const step = 2 ** (Math.round(Math.log2(size / CELLS) * 2) / 2);
    const name = `${part},${step},${Math.round(at.x / step)},${Math.round(at.y / step)},${Math.round(at.z / step)}`;
    const known = seen.get(name);
    if (known === undefined) {
      seen.set(name, own.length);
      own.push({ at: at.clone(), part, size, way: wayOf(cell).clone(), alone: aloneOf(cell), many: 1 });
    } else {
      const old = own[known]!;
      old.at.multiplyScalar(old.many).add(at).divideScalar(++old.many);
    }
  });
  const largest = own.reduce((most, { size }) => Math.max(most, size), 0);
  const boxes = new Boxes(own.map(({ at }) => at), largest * END * 0.6);
  // How strongly a neighbour counts: more than nothing when it wakes, less when it calms.
  const askOf = ({ at, part, size, way, alone }: Pick<Own, "at" | "part" | "size" | "way" | "alone">, take: (i: number, near: number, far: number) => void) => {
    const reach = size * END;
    const long = 1 + 1.15 * way.length();
    const flat = 1 - 1 / long ** 2;
    const steep = Math.max(way.lengthSq(), 1e-9);
    const { x: ax, y: ay, z: az } = at;
    const { x: wx, y: wy, z: wz } = way;
    boxes.near(at, reach, (i) => {
      const other = own[i]!;
      const x = other.at.x - ax;
      const y = other.at.y - ay;
      const z = other.at.z - az;
      const far = x * x + y * y + z * z;
      if (far > reach * reach) return;
      const touch = part === other.part ? 1 : 1 - alone * other.alone;
      if (touch <= 0) return;
      const along = (x * wx + y * wy + z * wz) ** 2 / steep;
      const close = (far - along * flat) / size ** 2;
      take(i, touch * Math.exp(-close / (2 * NEAR * NEAR)), touch * Math.exp(-far / size ** 2 / (2 * FAR * FAR)));
    });
  };
  // Neighbours stay the same in all rounds.
  const starts = new Uint32Array(own.length + 1);
  const ids: number[] = [];
  const weights: number[] = [];
  own.forEach((cell, i) => {
    let [near, far] = [0, 0];
    const around: [number, number, number][] = [];
    askOf(cell, (k, a, b) => {
      near += a;
      far += b;
      around.push([k, a, b]);
    });
    for (const [k, a, b] of around) {
      ids.push(k);
      weights.push(a / near - b / far);
    }
    starts[i + 1] = ids.length;
  });
  let state = Float32Array.from(own, ({ at, size }) => Math.tanh(start(at, size) * 0.8 + cover));
  const drive = 5.2;
  const next = new Float32Array(own.length);
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < own.length; i++) {
      let sum = 0;
      for (let k = starts[i]!; k < starts[i + 1]!; k++) sum += weights[k]! * state[ids[k]!]!;
      next[i] = sum;
    }
    state = Float32Array.from(next, (sum) => Math.tanh(sum * drive + cover));
  }
  const middles = meet > 0 ? middlesOf(own, next, starts, ids) : null;
  const between = middles && new Boxes(middles.map(({ at }) => at), largest);

  return (cell) => {
    const { at, part } = cell;
    const [size, way, alone] = [sizeOf(cell), wayOf(cell), aloneOf(cell)];
    let [near, far, a, b] = [0, 0, 0, 0];
    askOf({ at, part, size, way, alone }, (i, wakes, calms) => {
      near += wakes * state[i]!;
      far += calms * state[i]!;
      a += wakes;
      b += calms;
    });
    const spot = a > 0 ? clamp((near / a - far / b) * 2 + cover * 0.45, -1, 1) : -1;
    if (!middles || !between) return spot;
    let [first, second] = [Infinity, Infinity];
    between.near(at, size * 1.6, (i) => {
      const { at: middle, part: other, alone: apart, late } = middles[i]!;
      const own = middle.distanceTo(at) / size + late + (part === other ? 0 : alone * apart);
      if (own < first) [first, second] = [own, first];
      else if (own < second) second = own;
    });
    const room = first === Infinity ? -1 : clamp((Math.min(second, 2) - first) * 1.5 - 0.16, -1, 1);
    return mix(spot, room, meet);
  };
}

/** The middle of each spot. A weak one starts late, so its field is small. */
function middlesOf(own: readonly Own[], value: Float32Array, starts: Uint32Array, ids: readonly number[]): { at: V3; part: number; alone: number; late: number }[] {
  const strongest = value.reduce((most, one) => Math.max(most, one), 1e-6);
  return own.flatMap(({ at, part, size, alone }, i) => {
    for (let k = starts[i]!; k < starts[i + 1]!; k++) {
      const other = ids[k]!;
      if (value[other]! > value[i]! && own[other]!.at.distanceTo(at) < size * 0.4) return [];
    }
    return [{ at, part, alone, late: 0.4 * clamp(1 - (value[i]! / strongest) * 1.4) }];
  });
}
