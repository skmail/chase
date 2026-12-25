import { bodiesOf, type Body, type Role } from "./areas.ts";
import { boundsOf, type Part } from "./mesh.ts";
import * as MATHS from "../maths/index.ts";
import { HOLDS } from "./rig.ts";

/** The bone that a corner follows most. */
function boneAt({ bones, weights }: Part, corner: number): number {
  if (!bones || !weights) return -1;
  let best = corner * HOLDS;
  for (let i = best + 1; i < (corner + 1) * HOLDS; i++) if (weights[i]! > weights[best]!) best = i;
  return bones[best]!;
}

interface Cell {
  part: number;
  /** A sure one stays however little of it there is: bands, thin rods, faces. */
  isSure: boolean;
  color: [number, number, number];
  /** The bone that it goes along with, or -1. */
  bone: number;
}
type Three = [number, number, number];
interface Grid {
  size: number;
  dims: Three;
  origin: Three;
}

const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
] as const;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const;
const STUD_SIDES = 10;
/** Share of half a cube. The sides of two cubes that part at a joint do not lie in one place. */
const GAP = 0.04;
const sideAt = (isOpen: number | undefined) => (isOpen ? 1 : 1 - GAP);

/** How much a point of an area counts in its cell. A band wins against the wall under it, and a rivet never wins. */
const WEIGHT: Partial<Record<Role, number>> = { band: 5, face: 6, sign: 4, thin: 4, opening: 2, edge: 2, detail: 0.15 };

const indexIn = ({ dims: [nx, ny] }: Grid, x: number, y: number, z: number) => x + nx * (y + ny * z);

/** The box of the large bodies: a tap on one side does not move the middle of a barrel. */
function coreOf(parts: readonly Part[], size: number): { low: Three; high: Three } {
  const [low, high]: [Three, Three] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const part of parts) for (const body of bodiesOf(part, size)) {
    if (Math.max(...body.half) < size * 0.2) continue;
    for (let k = 0; k < 3; k++) [low[k], high[k]] = [Math.min(low[k]!, body.low[k]!), Math.max(high[k]!, body.high[k]!)];
  }
  return { low, high };
}

/** Both sides of the middle get the same cells, and the lowest ones stand on the ground. One empty layer all round lets the air in. */
function gridOf(parts: Part[], count: number): Grid {
  const box = boundsOf(parts);
  const extent = box.getSize(new MATHS.Vector3()).toArray();
  const size = Math.max(...extent) / count;
  const [least, most, whole] = [box.min.toArray(), box.max.toArray(), box.getCenter(new MATHS.Vector3()).toArray()];
  const { low, high } = coreOf(parts, size * count);
  const middle = whole.map((x, k) => (low[k]! < high[k]! ? (low[k]! + high[k]!) / 2 : x));
  const wide = [0, 1, 2].map((k) => (k === 1 ? extent[1]! : 2 * Math.max(most[k]! - middle[k]!, middle[k]! - least[k]!)));
  // Something as wide as deep gets a square, so that a round form can be the same on all four sides.
  if (Math.abs(high[0] - low[0] - high[2] + low[2]) < size * 1.2) wide[0] = wide[2] = Math.max(wide[0]!, wide[2]!);
  const dims = wide.map((length) => Math.max(Math.round(length / size), 1) + 2) as Three;
  return { size, dims, origin: [middle[0]! - (dims[0] * size) / 2, box.min.y - size, middle[2]! - (dims[2] * size) / 2] };
}

/** Brings a point of a body into the cells that the body shall have: a band takes whole rows, a thin rod one line. */
function settler({ mark, axes, middle, half, isRing }: Body, { size, origin }: Grid): (p: Three) => void {
  const cells = mark.voxel?.cells;
  if (mark.role === "band" && (isRing || half[2] < size * 0.6)) {
    // The direction across the band.
    const across = isRing ? axes[2] : axes[1];
    const k = across.findIndex((x) => Math.abs(x) > 0.92);
    if (k < 0) return () => undefined;
    const many = cells ?? Math.max(Math.round(((isRing ? half[2] : half[1]) * 2) / size), 1);
    const first = Math.round((middle[k]! - origin[k]!) / size - many / 2);
    const [low, high] = [origin[k]! + (first + 0.5) * size, origin[k]! + (first + many - 0.5) * size];
    return (p) => void (p[k] = Math.min(Math.max(p[k]!, low), high));
  }
  if (mark.role === "thin" && half[1] < size * 0.75) return (p) => {
    const on = (p[0] - middle[0]) * axes[0][0] + (p[1] - middle[1]) * axes[0][1] + (p[2] - middle[2]) * axes[0][2];
    for (let k = 0; k < 3; k++) p[k] = middle[k]! + axes[0][k]! * on;
  };
  return () => undefined;
}

const sideOf = (p: Float32Array, a: number, b: number) => Math.hypot(p[a]! - p[b]!, p[a + 1]! - p[b + 1]!, p[a + 2]! - p[b + 2]!);

const EYE = /eye(?!.?(brow|lid|lash))/i;
/** So much surface makes a cell, as a share of one side of it. */
const LEAST = 0.2;

type Votes = Map<number, Map<number, { weight: number; cell: Cell }>>;
function eyeOf(eyes: { owner: number; at: Three }[], { middle, half }: Body, owner: number): number {
  const known = eyes.find(({ at }) => Math.hypot(...at.map((x, k) => x - middle[k]!)) < Math.max(...half) * 1.3);
  if (!known) eyes.push({ owner, at: middle });
  return known?.owner ?? owner;
}
/** An eye is one cell, also when its ball touches three of them. */
function oneEach(votes: Votes, eyes: readonly number[]): void {
  for (const eye of eyes) {
    const own = [...votes.values()].filter((all) => all.has(eye)).toSorted((a, b) => b.get(eye)!.weight - a.get(eye)!.weight);
    for (const all of own.slice(1)) if (all.size > 1) all.delete(eye);
  }
}

/** Points on all triangles vote for the colour of their cell, each with its area. */
function vote(parts: Part[], grid: Grid): Map<number, Cell> {
  const { size, dims, origin } = grid;
  const votes: Votes = new Map();
  const p: Three = [0, 0, 0];
  let owner = 0;
  const eyes: { owner: number; at: Three }[] = [];
  const count = (part: number, body: Body, settle: (p: Three) => void) => {
    const { position, color, material } = parts[part]!;
    // A dark dot is a kinder face than a white one.
    const isEye = body.mark.role === "face" && EYE.test(material.name);
    // Ball, iris and pupil are one eye.
    owner++;
    const mine = isEye ? eyeOf(eyes, body, owner) : owner;
    for (const i of body.faces) {
      const [ab, bc, ca] = [sideOf(position, i, i + 3), sideOf(position, i + 3, i + 6), sideOf(position, i + 6, i)];
      const steps = Math.ceil((Math.max(ab, bc, ca) / size) * 2.5) + 1;
      const half = (ab + bc + ca) / 2;
      const weight = ((Math.sqrt(Math.max(half * (half - ab) * (half - bc) * (half - ca), 0)) + 1e-12) / ((steps + 1) * (steps + 2))) * (WEIGHT[body.mark.role] ?? 1);
      for (let s = 0; s <= steps; s++) for (let t = 0; t <= steps - s; t++) {
        for (let k = 0; k < 3; k++) p[k] = (position[i + k]! * (steps - s - t) + position[i + 3 + k]! * s + position[i + 6 + k]! * t) / steps;
        settle(p);
        const at = p.map((value, k) => Math.min(Math.max(Math.floor((value - origin[k]!) / size), 1), dims[k]! - 2)) as Three;
        const key = indexIn(grid, ...at);
        let all = votes.get(key);
        if (!all) votes.set(key, (all = new Map()));
        const own = all.get(mine);
        if (own) own.weight += weight;
        else all.set(mine, { weight, cell: isEye ? { part, isSure: true, color: [0, 0, 0], bone: boneAt(parts[part]!, i / 3) } : { part, isSure: (WEIGHT[body.mark.role] ?? 1) > 1, color: [color[i]!, color[i + 1]!, color[i + 2]!], bone: boneAt(parts[part]!, i / 3) } });
      }
    }
  };
  parts.forEach((part, k) => {
    for (const body of bodiesOf(part, size * Math.max(...dims))) if (body.mark.role !== "detail" || body.mark.keep || Math.max(...body.half) > size * 0.7) count(k, body, settler(body, grid));
  });
  oneEach(votes, eyes.map((eye) => eye.owner));
  // The skin of an animal stays closed, or one looks into it.
  const least = parts.some(({ bones }) => bones) ? LEAST / 5 : LEAST;
  const seen = new Map([...votes].map(([key, all]): [number, Vote] => {
    const best = [...all.values()].reduce((most, one) => (one.weight > most.weight ? one : most));
    const filled = [...all.values()].reduce((sum, { weight }) => sum + weight, 0);
    // A form that only touches the corner of a cell does not fill it, or every round wall would be ragged.
    return [key, { cell: best.cell, filled, isStrong: best.cell.isSure || filled >= least * size * size }];
  }));
  return parts.some(({ bones }) => bones) ? strongOf(seen) : evened(seen, grid);
}

interface Vote {
  cell: Cell;
  filled: number;
  isStrong: boolean;
}
const strongOf = (seen: ReadonlyMap<number, Vote>) => new Map([...seen].flatMap(([key, { cell, isStrong }]): [number, Cell][] => (isStrong ? [[key, cell]] : [])));

/** So much of a form must be the same on the other side, and then all of it gets the same. */
const ALIKE = 0.82;
/** A round body gets the same steps on all its sides. What stands out on one side only, such as a tap, stays there. */
function evened(seen: ReadonlyMap<number, Vote>, grid: Grid): Map<number, Cell> {
  const [nx, ny, nz] = grid.dims;
  const placeOf = (key: number): Three => [key % nx, Math.floor(key / nx) % ny, Math.floor(key / (nx * ny))];
  const turns: ((p: Three) => Three)[] = [([x, y, z]) => [nx - 1 - x, y, z], ([x, y, z]) => [x, y, nz - 1 - z]];
  if (nx === nz) turns.push(([x, y, z]) => [z, y, x]);
  const strong = [...seen].filter(([, { isStrong }]) => isStrong);
  const same = turns.filter((turn) => strong.filter(([key]) => seen.has(indexIn(grid, ...turn(placeOf(key))))).length > strong.length * ALIKE);
  // A house has its door on one side only. There the votes of each cell count.
  if (same.length < 3) return strongOf(seen);
  const out = new Map<number, Cell>();
  const done = new Set<number>();
  for (const [first] of strong) {
    if (done.has(first)) continue;
    const orbit = new Set([first]);
    for (const key of orbit) for (const turn of same) orbit.add(indexIn(grid, ...turn(placeOf(key))));
    const votes = [...orbit].flatMap((key) => seen.get(key) ?? []);
    const count = votes.filter(({ isStrong }) => isStrong).length;
    // The part that most of them have, and one cell that shows its colour.
    const parts = new Map<number, number>();
    for (const { cell, filled } of votes) parts.set(cell.part, (parts.get(cell.part) ?? 0) + filled * (cell.isSure ? 3 : 1));
    const most = [...parts].reduce((best, one) => (one[1] > best[1] ? one : best))[0];
    const pattern = votes.find(({ cell }) => cell.part === most)!.cell;
    for (const key of orbit) {
      done.add(key);
      const own = seen.get(key);
      const isAlone = own?.isStrong && votes.filter(({ cell }) => cell.part === own.cell.part).length <= orbit.size / 4;
      if (count * 2 > orbit.size) out.set(key, own && (own.cell.part === most || isAlone) ? own.cell : pattern);
      else if (own?.isStrong && (own.cell.isSure || count * 4 > orbit.size || own.filled > grid.size ** 2 * LEAST * 1.8)) out.set(key, own.cell);
    }
  }
  return turned(out, grid);
}

const middleOf = (list: readonly number[]) => list.toSorted((a, b) => a - b)[list.length >> 1]!;
/** A barrel is a pile of discs: each row of it gets the round steps that its middle radius has, whatever the staves do. A box is none and stays. */
function turned(cells: Map<number, Cell>, { dims: [nx, ny, nz] }: Grid): Map<number, Cell> {
  const rows = Array.from({ length: ny }, () => [] as { far: number; turn: number; key: number }[]);
  const [cx, cz] = [(nx - 1) / 2, (nz - 1) / 2];
  for (const key of cells.keys()) {
    const [x, z] = [(key % nx) - cx, Math.floor(key / (nx * ny)) - cz];
    rows[Math.floor(key / nx) % ny]!.push({ far: Math.hypot(x, z), turn: Math.floor(((Math.atan2(z, x) / Math.PI / 2 + 1) % 1) * 16), key });
  }
  const rims = rows.map((row) => {
    const rim = Array.from({ length: 16 }, () => ({ far: 0, key: -1 }));
    for (const one of row) if (one.far > rim[one.turn]!.far) rim[one.turn] = one;
    return rim.filter(({ key }) => key >= 0);
  });
  const isRound = rims.map((rim) => rim.length === 16 && Math.min(...rim.map(({ far }) => far)) > middleOf(rim.map(({ far }) => far)) * 0.86);
  if (isRound.filter(Boolean).length < rims.filter(({ length }) => length > 0).length * 0.7) return cells;
  const out = new Map(cells);
  rims.forEach((rim, y) => {
    if (!isRound[y]) return;
    const radius = Math.round(middleOf(rim.map(({ far }) => far)) * 2) / 2 + 0.25;
    const count = new Map<number, number>();
    for (const { key } of rim) count.set(cells.get(key)!.part, (count.get(cells.get(key)!.part) ?? 0) + 1);
    const most = [...count].reduce((best, one) => (one[1] > best[1] ? one : best))[0];
    const pattern = rim.map(({ key }) => cells.get(key)!).find(({ part }) => part === most)!;
    for (const { far, key } of rows[y]!) if (far > radius && far < radius + 1.3) out.delete(key);
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const far = Math.hypot(x - cx, z - cz);
      const key = x + nx * (y + ny * z);
      // The skin of the disc. What lies deeper, such as a lid, stays as it is.
      if (far <= radius && far > radius - 1.45 && out.get(key)?.part !== most) out.set(key, pattern);
    }
  });
  return out;
}

const [LEFT, RIGHT, UP, DOWN, FRONT, BACK]: [Three, Three, Three, Three, Three, Three] = [[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Pairs of neighbours on both sides of a cell, and the two ways that go across the pair. */
const ACROSS = [{ pair: [LEFT, RIGHT], out: [FRONT, BACK, UP] }, { pair: [FRONT, BACK], out: [LEFT, RIGHT, UP] }, { pair: [UP, DOWN], out: [LEFT, RIGHT, FRONT, BACK] }] as const;
/** Fills pits that are one cell wide and takes away ridges of one cell, so a wall is even. Bands, rods and faces stay. */
function smoothed(cells: Map<number, Cell>, grid: Grid): Map<number, Cell> {
  const [nx, ny, nz] = grid.dims;
  const outside = airAround(cells, grid);
  const out = new Map(cells);
  const step = ([x, y, z]: Three) => x + nx * (y + ny * z);
  const isSolid = (key: number) => outside[key] === 0;
  for (const [key, cell] of cells) {
    const p: Three = [key % nx, Math.floor(key / nx) % ny, Math.floor(key / (nx * ny))];
    if (!cell.isSure && ACROSS.some(({ pair, out: ways }) => pair.every((way) => !isSolid(key + step(way))) && ways.some((way) => !isSolid(key + step(way)) && way[1] === 0 && pair.every((side) => isSolid(key - step(way) + step(side))) && isSolid(key - step(way))))) out.delete(key);
    for (const { n } of FACES) {
      const pit = key + step(n as unknown as Three);
      if (!outside[pit] || out.has(pit) || p.some((x, k) => x + n[k]! < 1 || x + n[k]! > [nx, ny, nz][k]! - 2)) continue;
      if (ACROSS.some(({ pair }) => pair.every((way) => n.every((x, k) => x === 0 || way[k] === 0) && isSolid(pit + step(way))))) out.set(pit, cell);
    }
  }
  return out;
}

/** The cells of air that one reaches from outside. */
function airAround(cells: ReadonlyMap<number, Cell>, grid: Grid): Uint8Array {
  const [nx, ny, nz] = grid.dims;
  const outside = new Uint8Array(nx * ny * nz);
  const queue: Three[] = [[0, 0, 0]];
  outside[0] = 1;
  for (let cell = queue.pop(); cell; cell = queue.pop()) {
    for (const { n } of FACES) {
      const [x, y, z] = [cell[0] + n[0], cell[1] + n[1], cell[2] + n[2]];
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const key = indexIn(grid, x, y, z);
      if (outside[key] || cells.has(key)) continue;
      outside[key] = 1;
      queue.push([x, y, z]);
    }
  }
  return outside;
}

type Push = (point: readonly number[], normal: readonly number[], u: number, v: number) => void;
/** The round knob on top of a brick. */
function stud(push: Push, [x, top, z]: Three, size: number): void {
  const [low, high, radius] = [top - size * 0.1, top + size * 0.2, size * 0.3];
  const at = (t: number, y: number) => [x + Math.cos(t) * radius, y, z + Math.sin(t) * radius];
  for (let i = 0; i < STUD_SIDES; i++) {
    const [t0, t1] = [(i / STUD_SIDES) * Math.PI * 2, ((i + 1) / STUD_SIDES) * Math.PI * 2];
    for (const [t, y] of [[t0, low], [t0, high], [t1, high], [t0, low], [t1, high], [t1, low]] as const) push(at(t, y), [Math.cos(t), 0, Math.sin(t)], 0.5, 0.5);
    push([x, high, z], [0, 1, 0], 0.5, 0.5);
    for (const t of [t1, t0]) push(at(t, high), [0, 1, 0], 0.5, 0.5);
  }
}

/** An animal keeps every cell, because its legs are thin and its bones part it. */
function filledOf(parts: Part[], grid: Grid): Map<number, Cell> {
  const voted = vote(parts, grid);
  return parts.some(({ bones }) => bones) ? voted : smoothed(voted, grid);
}

/** A brick is two cells long, and each row begins half a brick later. Its two halves have one tone. */
function toneOf(studs: boolean, x: number, y: number, z: number): number {
  const brick = (along: number) => (studs ? Math.floor((along + y) / 2) : along);
  return 0.95 + (((brick(x) * 73 + y * 151 + brick(z) * 283) % 17) / 17) * 0.1;
}

/** Rebuilds an object from a grid of cubes. Only faces that touch the outside air are kept. `metres` is the width of one drawing: each cell shows a whole one. */
export function toCells(parts: Part[], count: number, studs: boolean, metres: (part: Part) => number = () => 1): Part[] {
  const grid = gridOf(parts, count);
  const { size, dims: [nx, ny], origin } = grid;
  const cells = filledOf(parts, grid);
  const outside = airAround(cells, grid);
  const out = parts.map((): Lists => ({ position: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[], bones: [] as number[], weights: [] as number[] }));
  for (const [key, cell] of cells) {
    const [x, y, z] = [key % nx, Math.floor(key / nx) % ny, Math.floor(key / (nx * ny))];
    const centre: Three = [origin[0] + (x + 0.5) * size, origin[1] + (y + 0.5) * size, origin[2] + (z + 0.5) * size];
    const target = out[cell.part]!;
    const wide = metres(parts[cell.part]!);
    const tone = toneOf(studs, x, y, z);
    const push: Push = (point, n, u, v) => {
      target.position.push(...point);
      target.normal.push(...n);
      target.uv.push(u * wide, v * wide);
      if (cell.bone >= 0) {
        target.bones.push(cell.bone, 0, 0, 0);
        target.weights.push(1, 0, 0, 0);
      }
      target.color.push(cell.color[0] * tone, cell.color[1] * tone, cell.color[2] * tone);
    };
    for (const { n, u, v } of FACES) {
      const beside = indexIn(grid, x + n[0], y + n[1], z + n[2]);
      // Where two bones part, the cubes show their sides.
      if (!outside[beside] && (cells.get(beside)?.bone ?? cell.bone) === cell.bone) continue;
      const far = sideAt(outside[beside]);
      const isSecond = studs && ((u[0] !== 0 ? x : z) + y) % 2 !== 0;
      const isTurned = u[0] + u[1] + u[2] < 0;
      for (const [cu, cv] of CORNERS) {
        const whole = (cu + 1) / 2;
        push(centre.map((value, axis) => value + ((n[axis]! * far + u[axis]! * cu + v[axis]! * cv) * size) / 2), n, studs ? (whole + (isSecond !== isTurned ? 1 : 0)) / 2 : whole, (cv + 1) / 2);
      }
    }
    if (studs && outside[indexIn(grid, x, y + 1, z)]) stud(push, [centre[0], centre[1] + size / 2, centre[2]], size);
  }
  return partsOf(parts, out);
}
type Lists = Record<"position" | "normal" | "uv" | "color" | "bones" | "weights", number[]>;
function partsOf(parts: readonly Part[], out: readonly Lists[]): Part[] {
  return out.flatMap((arrays, i) =>
    arrays.position.length === 0
      ? []
      : [{
          material: parts[i]!.material,
          used: parts[i]!.used,
          position: new Float32Array(arrays.position),
          normal: new Float32Array(arrays.normal),
          uv: new Float32Array(arrays.uv),
          color: new Float32Array(arrays.color),
          ...(arrays.weights.length > 0 && { bones: new Uint16Array(arrays.bones), weights: new Float32Array(arrays.weights) }),
        }]
  );
}
