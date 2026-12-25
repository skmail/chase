/** Lets stones sink one after the other to the lowest place they find, the large ones first. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Stone } from "./stone.ts";

export interface Bed {
  width: number;
  depth: number;
  /** 0 is one flat layer, 1 a steep heap. */
  heap: number;
  /** How much of the middle stays free. */
  hollow: number;
  /** So many of the largest stand on each other in the middle. */
  tower: number;
  tilt: number;
  detail: number;
}
/** How deep a stone presses into what holds it, as a part of its length. */
const PRESS = 0.03;
/** A stone of few triangles is smaller than its form, so it must sink further. */
const PRESS_ROUGH = 0.12;

/** Height of everything that lies there, over a grid. */
export class Heights {
  private readonly heights: Float32Array;
  private readonly across: number;
  readonly cell: number;
  private readonly reach: number;
  constructor(cell: number, reach: number) {
    this.cell = cell;
    this.reach = reach;
    this.across = Math.ceil((reach * 2) / cell) + 1;
    this.heights = new Float32Array(this.across * this.across);
  }
  private indexAt(x: number, z: number): number {
    const clamp = (value: number) => Math.min(Math.max(Math.round((value + this.reach) / this.cell), 0), this.across - 1);
    return clamp(z) * this.across + clamp(x);
  }
  at = (x: number, z: number) => this.heights[this.indexAt(x, z)]!;
  raise(x: number, z: number, y: number): void {
    const index = this.indexAt(x, z);
    this.heights[index] = Math.max(this.heights[index]!, y);
  }
}

interface Print {
  turn: MATHS.Quaternion;
  /** x, z and the height of the underside, for every cell under the stone. */
  under: number[];
  /** The same for its upper side. */
  over: number[];
}

function printOf(stone: Stone, turn: MATHS.Quaternion, cell: number): Print {
  stone.turn(turn);
  const print: Print = { turn, under: [], over: [] };
  const steps = Math.ceil(stone.looks.half / cell);
  const step = steps < 2 ? stone.looks.half / 2 : cell;
  for (let i = -Math.max(steps, 2); i <= Math.max(steps, 2); i++) for (let k = -Math.max(steps, 2); k <= Math.max(steps, 2); k++) {
    const [low, high] = [stone.heightAt(i * step, k * step, -1), stone.heightAt(i * step, k * step, 1)];
    if (low !== null) print.under.push(i * step, k * step, low);
    if (high !== null) print.over.push(i * step, k * step, high);
  }
  stone.turn(turn.clone().invert());
  return print;
}

export function settle(stones: readonly Stone[], bed: Bed, rng: Rng): Heights {
  const largest = stones[0]!.looks.half;
  const smallest = stones.at(-1)!.looks.half;
  const reach = Math.hypot(bed.width, bed.depth) / 2 + largest * 2;
  const heights = new Heights(Math.max(largest / 9, smallest / 2.5, reach / 160), reach);
  const [halfWidth, halfDepth] = [Math.max(bed.width / 2 - largest * 0.8, 0), Math.max(bed.depth / 2 - largest * 0.8, 0)];
  const rise = bed.heap * Math.max(Math.min(bed.width, bed.depth) * 0.36, largest);
  let topOfTower = new MATHS.Vector3();
  stones.forEach((stone, i) => {
    const own = rng.fork(`place ${i}`);
    const { half } = stone.looks;
    const inTower = i < bed.tower;
    const yaw = own.range(0, 6.28);
    const lean = (inTower ? 0.1 : 0.08 + bed.tilt * 0.5) * (stones.length === 1 ? 0.4 : 1);
    const prints = Array.from({ length: stones.length > 60 ? 2 : 3 }, (_, k) => {
      const axis = own.range(0, 6.28);
      const tip = k === 0 ? lean * 0.15 : own.range(0.3, 1) * lean;
      return printOf(stone, new MATHS.Quaternion().setFromAxisAngle(new MATHS.Vector3(Math.cos(axis), 0, Math.sin(axis)), tip).multiply(new MATHS.Quaternion().setFromAxisAngle(new MATHS.Vector3(0, 1, 0), yaw + k * 0.7)), heights.cell);
    });
    let best = { cost: Infinity, x: 0, y: 0, z: 0, print: prints[0]! };
    for (let k = 0; k < (inTower ? 16 : 54); k++) {
      const angle = own.range(0, 6.28);
      const out = Math.sqrt(own.range(bed.hollow ** 2, 1));
      const print = prints[k % prints.length]!;
      const [x, z] = inTower
        ? [topOfTower.x + Math.cos(angle) * half * 0.14 * own.range(0, 1), topOfTower.z + Math.sin(angle) * half * 0.14 * own.range(0, 1)]
        : [Math.cos(angle) * out * (halfWidth + (largest - half) * 0.7), Math.sin(angle) * out * (halfDepth + (largest - half) * 0.7)];
      let y = -Infinity;
      for (let n = 0; n < print.under.length; n += 3) y = Math.max(y, heights.at(x + print.under[n]!, z + print.under[n + 1]!) - print.under[n + 2]!);
      // It would roll off when what holds it is all on one side. With room left, stones lie apart.
      let [cx, cz, held] = [0, 0, 0];
      for (let n = 0; n < print.under.length; n += 3) {
        const [dx, dz] = [print.under[n]!, print.under[n + 1]!];
        const gap = y + print.under[n + 2]! - heights.at(x + dx, z + dz);
        if (gap > half * 0.14) continue;
        [cx, cz, held] = [cx + dx, cz + dz, held + 1];
      }
      const off = Math.hypot(cx, cz) / Math.max(held, 1);
      // A small foot carries badly.
      const foot = Math.max(0.16 - (held * 3) / print.under.length, 0) * 3 * half;
      const room = stones.slice(0, i).reduce((least, { at }) => Math.min(least, Math.hypot(at.x - x, at.z - z)), largest * 6);
      const cost = y + (inTower ? off * 0.5 : rise * out + Math.max(off - half * 0.12, 0) * 3 + foot - room * 0.12);
      if (cost < best.cost) best = { cost, x, y, z, print };
    }
    stone.turn(best.print.turn);
    stone.at.set(best.x, best.y - half * (PRESS + (PRESS_ROUGH - PRESS) * (1 - bed.detail)), best.z);
    for (let n = 0; n < best.print.over.length; n += 3) heights.raise(best.x + best.print.over[n]!, best.z + best.print.over[n + 1]!, stone.at.y + best.print.over[n + 2]!);
    if (inTower) topOfTower = stone.at.clone();
  });
  return heights;
}
