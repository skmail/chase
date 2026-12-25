/** The side of the body as a map. The feathers of a folded wing lie on it. */
import { clamp, mix, type V3, vec } from "../animal/skin.ts";
import type { Bird } from "./species.ts";

const [WIDE, TALL] = [80, 72];
/** The part of the body on the map, in parts of the height. */
const [LEFT, RIGHT, LOW, HIGH] = [-0.8, 0.5, 0.15, 1.3];

/** How far out the skin is at each x, y, on the +z side. Beyond the outline it goes on and bends inwards, so a wing tip has something to lie on. */
export class Flank {
  private cells: Float32Array;
  private readonly bird: Bird;

  constructor(bird: Bird) {
    this.bird = bird;
    const cells = new Float32Array(WIDE * TALL).fill(Number.NaN);
    const { spine } = bird;
    const angles = Array.from({ length: 27 }, (_, i) => 0.12 + (i / 26) * (Math.PI - 0.24));
    const rows = Array.from({ length: 45 }, (_, r) => angles.map((angle) => this.cell(spine.at(r / 4, angle))));
    for (let r = 0; r + 1 < rows.length; r++) {
      for (let c = 0; c + 1 < angles.length; c++) {
        const [p, q, s, t] = [rows[r]![c]!, rows[r]![c + 1]!, rows[r + 1]![c + 1]!, rows[r + 1]![c]!];
        fill(cells, p, q, s);
        fill(cells, p, s, t);
      }
    }
    this.cells = cells;
    for (let i = 0; i < 26; i++) this.pass(true);
    for (let i = 0; i < 2; i++) this.pass(false);
  }

  private cell({ x, y, z }: V3): V3 {
    const { scale, lift } = this.bird;
    return vec(((x / scale - LEFT) / (RIGHT - LEFT)) * (WIDE - 1), (((y - lift) / scale - LOW) / (HIGH - LOW)) * (TALL - 1), z / scale);
  }

  /** Grows the map by one cell beyond the outline, or makes it softer. */
  private pass(grows: boolean): void {
    this.cells = this.cells.map((own, i, all) => {
      if (grows !== Number.isNaN(own)) return own;
      const [x, y] = [i % WIDE, Math.floor(i / WIDE)];
      let [sum, count] = [0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const near = x + dx >= 0 && x + dx < WIDE && y + dy >= 0 && y + dy < TALL ? all[i + dx + dy * WIDE]! : Number.NaN;
        if (!Number.isNaN(near)) [sum, count] = [sum + near, count + 1];
      }
      return count === 0 ? own : grows ? Math.max(sum / count - 0.012, 0.03) : sum / count;
    });
  }

  private height(x: number, y: number): number {
    const [u, v] = [clamp(x, 0, WIDE - 1.001), clamp(y, 0, TALL - 1.001)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a: number, b: number) => this.cells[a + b * WIDE]! || 0.03;
    return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
  }

  /** The place on the skin beside `point`, on the side `side`. */
  on(point: V3, side: number): { at: V3; normal: V3 } {
    const { x, y } = this.cell(point);
    const step = 1.2;
    const along = (this.height(x + step, y) - this.height(x - step, y)) / ((2 * step * (RIGHT - LEFT)) / (WIDE - 1));
    const up = (this.height(x, y + step) - this.height(x, y - step)) / ((2 * step * (HIGH - LOW)) / (TALL - 1));
    return { at: point.clone().setZ(this.height(x, y) * this.bird.scale * side), normal: vec(-along, -up, side).normalize() };
  }
}

/** Paints a triangle on the map. The outermost skin stays. */
function fill(cells: Float32Array, a: V3, b: V3, c: V3): void {
  const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
  if (Math.abs(area) < 1e-9) return;
  for (let y = Math.max(Math.ceil(Math.min(a.y, b.y, c.y)), 0); y <= Math.min(Math.max(a.y, b.y, c.y), TALL - 1); y++) {
    for (let x = Math.max(Math.ceil(Math.min(a.x, b.x, c.x)), 0); x <= Math.min(Math.max(a.x, b.x, c.x), WIDE - 1); x++) {
      const u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / area;
      const v = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / area;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const z = a.z + u * (b.z - a.z) + v * (c.z - a.z);
      const old = cells[x + y * WIDE]!;
      cells[x + y * WIDE] = Number.isNaN(old) ? z : Math.max(old, z);
    }
  }
}
