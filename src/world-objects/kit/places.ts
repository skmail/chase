/** Sets things on free ground: a roof, a balcony, a table. */
import * as MATHS from "../maths/index.ts";
import type { Recipe } from "./contract.ts";
import type { Rng } from "./rng.ts";

/** A flat rectangle where things can stand, in the metres of the object. */
export interface Ground {
  /** The middle of the rectangle, at the height where things stand. */
  at: MATHS.Vector3;
  width: number;
  depth: number;
  /** Turns the rectangle about the upright axis. Things look to its +z side. */
  turn?: number;
}

/** All free ground of one place together, for the page: where to look, and how large a thing may be. */
export interface Space {
  middle: [x: number, y: number, z: number];
  /** Metres from one end of the place to the other. */
  wide: number;
  width: number;
  depth: number;
  /** What stands there when nobody chose anything. */
  own: readonly Recipe[];
}
export function spaceOf(grounds: readonly Ground[]): Omit<Space, "own"> {
  const box = new MATHS.Box3();
  for (const { at, width, depth } of grounds) box.expandByPoint(at.clone().addScalar(Math.max(width, depth) / 2)).expandByPoint(at.clone().addScalar(-Math.max(width, depth) / 2));
  const largest = grounds.reduce((best, ground) => (ground.width * ground.depth > best.width * best.depth ? ground : best));
  return { middle: box.getCenter(new MATHS.Vector3()).toArray(), wide: box.getSize(new MATHS.Vector3()).length(), width: largest.width, depth: largest.depth };
}

export interface Thing {
  name: string;
  shape: MATHS.Object3D;
}
interface Measured extends Thing {
  width: number;
  depth: number;
  middle: MATHS.Vector3;
}

/** Air between two things. */
const GAP = 0.12;

function measure({ name, shape }: Thing): Measured {
  const box = new MATHS.Box3().setFromObject(shape);
  const size = box.getSize(new MATHS.Vector3());
  return { name, shape, width: size.x, depth: size.z, middle: box.getCenter(new MATHS.Vector3()) };
}

/** Rows from the back to the front. The deep things stand in the back, and what finds no room comes back in `left`. */
function toRows(things: Measured[], width: number, depth: number): { rows: Measured[][]; left: Measured[] } {
  const rows: Measured[][] = [];
  const left: Measured[] = [];
  let free = depth;
  for (const thing of things.toSorted((a, b) => b.depth - a.depth)) {
    const row = rows.find((others) => others.reduce((sum, other) => sum + other.width + GAP, thing.width) <= width);
    if (row) row.push(thing);
    else if (thing.width <= width && thing.depth <= free) {
      rows.push([thing]);
      free -= thing.depth + GAP;
    } else left.push(thing);
  }
  return { rows, left };
}

function shuffled<T>(items: T[], rng: Rng): T[] {
  return items.map((item) => ({ item, order: rng.range(0, 1) })).toSorted((a, b) => a.order - b.order).map(({ item }) => item);
}

/** Plants reach over the edge of a pot: only their stems need room, a hand apart. */
const STEMS = 0.06;
export function plantOut(grounds: readonly Ground[], rng: Rng, note: (text: string) => void, wanted: (ground: number) => Thing[]): MATHS.Group {
  const all = new MATHS.Group();
  grounds.forEach(({ at, width, depth, turn = 0 }, i) => {
    const bed = new MATHS.Group();
    bed.position.copy(at);
    bed.rotation.y = turn;
    const things = wanted(i);
    const room = Math.max(Math.floor(width / STEMS), 1) * Math.max(Math.floor(depth / STEMS), 1);
    if (things.length > room) note(`${things.length - room} × ${things.at(-1)!.name}: no room`);
    const planted = shuffled(things.slice(0, room), rng);
    const columns = Math.min(Math.ceil(Math.sqrt((planted.length * width) / depth)), planted.length);
    const rows = Math.ceil(planted.length / columns);
    planted.forEach(({ shape }, k) => {
      const row = Math.floor(k / columns);
      const inRow = row === rows - 1 ? planted.length - row * columns : columns;
      const spread = (count: number, step: number) => (count === 1 ? 0 : (step + 0.5) / count - 0.5 + rng.range(-0.15, 0.15) / count);
      shape.position.set(width * spread(inRow, k % columns), 0, depth * spread(rows, row));
      shape.rotation.y = rng.range(0, Math.PI * 2);
      bed.add(shape);
    });
    all.add(bed);
  });
  return all;
}

/** Each ground gets the things that `wanted` returns for its number. */
export function layOut(grounds: readonly Ground[], rng: Rng, note: (text: string) => void, wanted: (ground: number) => Thing[]): MATHS.Group {
  const all = new MATHS.Group();
  const lost = new Map<string, number>();
  grounds.forEach(({ at, width, depth, turn = 0 }, i) => {
    const place = new MATHS.Group();
    place.position.copy(at);
    place.rotation.y = turn;
    const { rows, left } = toRows(wanted(i).map(measure), width, depth);
    for (const { name } of left) lost.set(name, (lost.get(name) ?? 0) + 1);
    const spare = (depth - rows.reduce((sum, row) => sum + row[0]!.depth, 0)) / Math.max(rows.length, 1);
    let z = -depth / 2;
    for (const row of rows) {
      const air = (width - row.reduce((sum, thing) => sum + thing.width, 0)) / row.length;
      let x = -width / 2;
      for (const { shape, width: wide, depth: deep, middle } of shuffled(row, rng)) {
        // A thing may stand anywhere in its share of the free room, so a row never looks like a parade.
        const [sideways, forward] = [air * rng.range(0.25, 0.75), (spare + row[0]!.depth - deep) * rng.range(0.25, 0.75)];
        shape.position.set(x + sideways + wide / 2 - middle.x, 0, z + forward + deep / 2 - middle.z);
        place.add(shape);
        x += wide + air;
      }
      z += row[0]!.depth + spare;
    }
    all.add(place);
  });
  for (const [name, count] of lost) note(`${count} × ${name}: no room`);
  return all;
}
