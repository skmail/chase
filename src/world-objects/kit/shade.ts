/** Where a form has edges and hollows, measured on the real surface of the whole object: also where two parts meet. */
import type { Part } from "./mesh.ts";

/** Place, normal, edge, hollow. */
const SIZE = 8;
const FEW = 7_000;

/** Even points on all parts. */
function pointsOn(parts: readonly Part[], count: number): { points: Float32Array; apart: number } {
  const areas: number[] = [];
  let whole = 0;
  for (const { position: p } of parts) for (let i = 0; i < p.length; i += 9) {
    const [ux, uy, uz] = [p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!];
    const [vx, vy, vz] = [p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    areas.push(area);
    whole += area;
  }
  const each = whole / count;
  const points = new Float32Array((count + 2) * SIZE);
  let [n, due, face] = [0, each / 2, 0];
  for (const { position, normal } of parts) for (let i = 0; i < position.length; i += 9, face++) {
    due += areas[face]!;
    for (; due >= each && n <= count; due -= each, n++) {
      let [u, v] = [(n * 0.7548776662) % 1, (n * 0.5698402909) % 1];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      for (let k = 0; k < 3; k++) {
        points[n * SIZE + k] = position[i + k]! * (1 - u - v) + position[i + 3 + k]! * u + position[i + 6 + k]! * v;
        points[n * SIZE + 3 + k] = normal[i + k]! * (1 - u - v) + normal[i + 3 + k]! * u + normal[i + 6 + k]! * v;
      }
    }
  }
  return { points: points.subarray(0, n * SIZE), apart: Math.sqrt(each) };
}

/** Finds the points near a place. All points of one cell lie next to each other, so a search reads one short piece of memory for each cell. */
class Near {
  private readonly start: Uint32Array;
  private readonly mask: number;
  /** 1 for each cell with an edge or a hollow in it. The large flat rest of an object has none. */
  private readonly uneven: Uint8Array;
  readonly points: Float32Array;
  private readonly cell: number;
  constructor(points: Float32Array, cell: number) {
    this.cell = cell;
    const count = points.length / SIZE;
    const slots = 2 ** Math.ceil(Math.log2(count * 2 + 2));
    this.mask = slots - 1;
    this.start = new Uint32Array(slots + 1);
    this.points = new Float32Array(points.length);
    this.uneven = new Uint8Array(slots);
    const own = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      own[i] = this.slot(Math.floor(points[i * SIZE]! / cell), Math.floor(points[i * SIZE + 1]! / cell), Math.floor(points[i * SIZE + 2]! / cell));
      this.start[own[i]! + 1]!++;
    }
    for (let i = 0; i < slots; i++) this.start[i + 1]! += this.start[i]!;
    const at = this.start.slice();
    for (let i = 0; i < count; i++) {
      const to = at[own[i]!]!++ * SIZE;
      for (let k = 0; k < SIZE; k++) this.points[to + k] = points[i * SIZE + k]!;
      if (points[i * SIZE + 6]! > 0 || points[i * SIZE + 7]! > 0) this.uneven[own[i]!] = 1;
    }
  }
  private slot(x: number, y: number, z: number): number {
    return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & this.mask;
  }
  /** The mean of edge and hollow around a place. It runs a hundred thousand times, so it calls nothing. */
  mean(spot: Float32Array, soft: number, out: Float32Array): void {
    const { points, start, cell } = this;
    const x = spot[0]!;
    const y = spot[1]!;
    const z = spot[2]!;
    const nx = spot[3]!;
    const ny = spot[4]!;
    const nz = spot[5]!;
    const fx = Math.floor(x / cell - 0.5);
    const fy = Math.floor(y / cell - 0.5);
    const fz = Math.floor(z / cell - 0.5);
    out[0] = 0;
    out[1] = 0;
    let some = 0;
    for (let k = 0; k < 8; k++) some |= this.uneven[this.slot(fx + (k & 1), fy + ((k >> 1) & 1), fz + (k >> 2))]!;
    if (some === 0) return;
    let edge = 0;
    let hollow = 0;
    let sum = 1e-12;
    for (let k = 0; k < 8; k++) {
      const slot = this.slot(fx + (k & 1), fy + ((k >> 1) & 1), fz + (k >> 2));
      const end = start[slot + 1]! * SIZE;
      for (let at = start[slot]! * SIZE; at < end; at += SIZE) {
        const dx = points[at]! - x;
        const dy = points[at + 1]! - y;
        const dz = points[at + 2]! - z;
        const same = points[at + 3]! * nx + points[at + 4]! * ny + points[at + 5]! * nz;
        const far = dx * dx + dy * dy + dz * dz + soft;
        const weight = (same > 0.3 ? 1 : 0.002) / (far * far);
        edge += points[at + 6]! * weight;
        hollow += points[at + 7]! * weight;
        sum += weight;
      }
    }
    out[0] = edge / sum;
    out[1] = hollow / sum;
  }
  /** How far the surface around point `i` of `from` falls away from it (above 0) or rises over it (below 0), within `reach`. */
  bend(from: Float32Array, i: number, reach: number): number {
    const { points, start, cell } = this;
    const x = from[i]!;
    const y = from[i + 1]!;
    const z = from[i + 2]!;
    const nx = from[i + 3]!;
    const ny = from[i + 4]!;
    const nz = from[i + 5]!;
    const fx = Math.floor(x / cell - 0.5);
    const fy = Math.floor(y / cell - 0.5);
    const fz = Math.floor(z / cell - 0.5);
    const [most, least] = [reach * reach, (reach * 0.05) ** 2];
    let sum = 0;
    let weights = 1e-9;
    for (let k = 0; k < 8; k++) {
      const slot = this.slot(fx + (k & 1), fy + ((k >> 1) & 1), fz + (k >> 2));
      const end = start[slot + 1]! * SIZE;
      for (let at = start[slot]! * SIZE; at < end; at += SIZE) {
        const dx = points[at]! - x;
        const dy = points[at + 1]! - y;
        const dz = points[at + 2]! - z;
        const square = dx * dx + dy * dy + dz * dz;
        if (square >= most || square < least) continue;
        const rise = dx * nx + dy * ny + dz * nz;
        // The back of a thin board is no edge.
        if (rise < 0 && points[at + 3]! * nx + points[at + 4]! * ny + points[at + 5]! * nz < -0.6) continue;
        const far = Math.sqrt(square);
        const weight = 1 - far / reach;
        sum -= (rise / far) * weight;
        weights += weight;
      }
    }
    return sum / weights;
  }
}

function bends(points: Float32Array, others: Near, reach: number): Float32Array {
  const found = new Float32Array(points.length / SIZE);
  for (let i = 0; i < points.length; i += SIZE) found[i / SIZE] = others.bend(points, i, reach);
  return found;
}

export class FormShade {
  private readonly near: Near;
  private readonly soft: number;
  /** The middle distance between two measured points. */
  readonly apart: number;
  /** `reach` is the width of a painted edge, in metres. */
  constructor(parts: readonly Part[], reach: number) {
    const { points, apart } = pointsOn(parts, 15_000);
    const close = Math.max(reach, apart * 2.2);
    const fine = bends(points, new Near(points, close * 2), close);
    // Wide shade needs fewer points.
    const few = pointsOn(parts, FEW);
    const far = Math.max(reach * 3.5, few.apart * 3);
    const wide = bends(points, new Near(few.points, far * 2), far);
    for (let i = 0; i < fine.length; i++) {
      points[i * SIZE + 6] = Math.min(Math.max((fine[i]! - 0.1) / 0.3, 0), 1);
      points[i * SIZE + 7] = Math.min(Math.max((-fine[i]! - 0.05) / 0.35, 0) * 0.6 + Math.max((-wide[i]! - 0.06) / 0.5, 0), 1);
    }
    this.apart = apart;
    this.near = new Near(points, apart * 2.1);
    this.soft = (apart * 0.5) ** 2;
  }
  /** Edge and hollow at a place, 0 to 1. */
  at(spot: Float32Array, out: Float32Array): void {
    this.near.mean(spot, this.soft, out);
  }

  private readonly corners = Array.from({ length: 6 }, () => new Map<number, number>());
  /** The same for a corner of a mesh, which many triangles share. */
  atCorner(spot: Float32Array, out: Float32Array): void {
    const [nx, ny, nz] = [Math.abs(spot[3]!), Math.abs(spot[4]!), Math.abs(spot[5]!)];
    const main = nx > ny && nx > nz ? 0 : ny > nz ? 1 : 2;
    const known = this.corners[main * 2 + (spot[3 + main]! > 0 ? 1 : 0)]!;
    const step = 40 / this.apart;
    const place = (k: number) => (Math.round(spot[k]! * step) & 131_071);
    const key = (place(0) * 131_072 + place(1)) * 131_072 + place(2);
    const old = known.get(key);
    if (old === undefined) {
      this.at(spot, out);
      // Both numbers in one, because a small list for each corner costs more than the search.
      known.set(key, Math.round(out[0]! * 4095) * 4096 + Math.round(out[1]! * 4095));
      return;
    }
    out[0] = Math.floor(old / 4096) / 4095;
    out[1] = (old % 4096) / 4095;
  }
}
