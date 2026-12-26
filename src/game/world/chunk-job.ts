import { CATALOGUE } from '../objects/catalogue.ts';
import { CHUNK, COLUMNS, distanceOf, heightBeside, waySlope, wayX } from './land.ts';
import { facesBetween, flowAt, isBare, isLagoon, isView, waterBeside } from './forms.ts';
import { MARSH_WATER } from './open-land.ts';
import { isInWall, wallsBetween } from './canyon.ts';
import { GLOW_MOST, GLOWS, type Glow } from './glow.ts';
import { clamp, Dice, noise, smooth, mix } from './noise.ts';
import { obstacleOf, OBSTACLE_STEP, sideOf } from './obstacles.ts';
import { carLane } from '../chase/drive.ts';
import { clearedAt } from '../chase/relay.ts';
import { LANE, RUN, stampedesIn } from '../life/stampede.ts';
import { besideAt, COVER } from '../chase/story.ts';
import { hasPerch, perchOf, PERCH_SINK } from './perches.ts';
import { PLANTINGS, type Planting } from './planting.ts';
import { setStays, sharesAt, WORLDS } from './worlds.ts';

export const ROWS = CHUNK + 1;
/** The shade on the ground under plants and stones: a point for each half metre, 32 m to both sides. */
export const SHADE_WIDTH = 128;
export const SHADE_ROWS = CHUNK * 2;
/** Numbers of one thing: x, y, z in the chunk, size, turn, lean along x and z, and its kind with its own number from 0 to 1. */
export const THING_FLOATS = 8;
export const MOST_THINGS = 8000;

export interface ChunkInput { chunk: number; /** See `setStays`. */ stays: readonly number[] }
export interface Chunk {
  chunk: number;
  /** For each corner: height, slope along x and along z, and the height of the water, which is under the ground where there is none. */
  land: Float32Array<ArrayBuffer>;
  shade: Uint8Array<ArrayBuffer>;
  /** The light of what glows, on the same points as the shade, and in the fourth byte the foam around stones in running water. */
  glow: Uint8Array<ArrayBuffer>;
  things: Float32Array<ArrayBuffer>;
  count: number;
  low: number;
  high: number;
}

const KIND = new Map<string, number>(CATALOGUE.map(({ id }, i) => [id, i]));

function landOf(chunk: number): Pick<Chunk, 'land' | 'low' | 'high'> {
  const wide = COLUMNS + 1;
  const land = new Float32Array(wide * ROWS * 4);
  const start = chunk * CHUNK;
  // One row more on both sides, for the slopes at the edges.
  const heights = new Float32Array(wide * (ROWS + 2));
  const columns = Array.from({ length: wide }, (_, u) => distanceOf(u));
  for (let row = 0; row < ROWS + 2; row++) for (let u = 0; u < wide; u++) heights[row * wide + u] = heightBeside(start + row - 1, columns[u]);
  let [low, high] = [Infinity, -Infinity];
  for (let row = 0; row < ROWS; row++) {
    const bend = (wayX(start + row + 1) - wayX(start + row - 1)) / 2;
    for (let u = 0; u < wide; u++) {
      const at = (row + 1) * wide + u;
      const [left, right] = [Math.max(u - 1, 0), Math.min(u + 1, wide - 1)];
      const across = (heights[at - u + right] - heights[at - u + left]) / (columns[right] - columns[left]);
      // The columns bend with the way, so a step along them is also a step to the side.
      const along = (heights[at + wide] - heights[at - wide]) / 2 - across * bend;
      const height = heights[at];
      land.set([height, across, -along, Math.max(waterBeside(start + row, columns[u]), height - 1)], (row * wide + u) * 4);
      low = Math.min(low, height);
      high = Math.max(high, height);
    }
  }
  return { land, low, high };
}

/** Stones that break the water of a river. */
const FOAMING: ReadonlySet<string> = new Set(['river-stone', 'red-river-stone', 'river-bank', 'moss-rock', 'red-rock']);

/** Everything that stands in one chunk, in the lists of the job. */
class Planter {
  readonly things = new Float32Array(MOST_THINGS * THING_FLOATS);
  readonly shade = new Float32Array(SHADE_WIDTH * SHADE_ROWS).fill(1);
  readonly glow = new Float32Array(SHADE_WIDTH * SHADE_ROWS * 4);
  count = 0;
  private readonly flow: [number, number] = [0, 0];
  private readonly start: number;
  /** Large things that stand already: nothing large stands in them. */
  private readonly taken: { s: number; d: number; reach: number }[] = [];

  constructor(chunk: number) { this.start = chunk * CHUNK; }

  isFree(s: number, d: number, reach: number): boolean {
    return this.taken.every((one) => (one.s - s) ** 2 + (one.d - d) ** 2 > (one.reach + reach) ** 2);
  }
  take(s: number, d: number, reach: number): void { this.taken.push({ s, d, reach }); }

  put(place: { s: number; d: number; id: string; size: number; turn: number; sink: number; lies: boolean; shade: number; own: number }): void {
    const { s, d, size } = place;
    if (s >= this.start && s < this.start + CHUNK && this.count < MOST_THINGS) {
      const height = heightBeside(s, d);
      const lean = place.lies ? 1 : 0;
      const [slopeX, slopeS] = [heightBeside(s, d + 0.6) - heightBeside(s, d - 0.6), heightBeside(s + 0.6, d) - heightBeside(s - 0.6, d)].map((rise) => (rise / 1.2) * lean);
      this.things.set([wayX(s) + d, height - place.sink * size, this.start - s, size, place.turn, slopeX, -slopeS, KIND.get(place.id)! + clamp(place.own, 0, 0.99)], this.count * THING_FLOATS);
      this.count++;
    }
    this.darken(s, d, place.shade * size);
    if (FOAMING.has(place.id)) this.foam(s, d, size);
    const glow = GLOWS.get(place.id);
    if (glow) this.shine(s, d, glow, size);
  }

  /** The coloured light around something that glows. */
  private shine(s: number, d: number, { color, reach }: Glow, size: number): void {
    const [row, column, wide] = [(s - this.start) * 2, d * 2 + SHADE_WIDTH / 2, reach * size * 2];
    for (let r = Math.max(Math.floor(row - wide), 0); r <= Math.min(row + wide, SHADE_ROWS - 1); r++) {
      for (let c = Math.max(Math.floor(column - wide), 0); c <= Math.min(column + wide, SHADE_WIDTH - 1); c++) {
        const far = Math.hypot(r + 0.5 - row, c + 0.5 - column) / wide;
        if (far < 1) for (let k = 0; k < 3; k++) this.glow[(r * SHADE_WIDTH + c) * 4 + k] += color[k] * (1 - far) ** 2 * size;
      }
    }
  }

  /** White water around a stone, and a longer tail of it where the water goes. */
  private foam(s: number, d: number, size: number): void {
    const flow = flowAt(s, this.flow);
    if (flow[0] === 0 && flow[1] === 0) return;
    if (waterBeside(s, d) < heightBeside(s, d)) return;
    const [row, column, wide] = [(s - this.start) * 2, d * 2 + SHADE_WIDTH / 2, (0.2 + size * 0.62) * 2];
    const long = Math.ceil(wide * 2.6);
    const speed = Math.hypot(...flow);
    for (let r = Math.max(Math.floor(row - long), 0); r <= Math.min(row + long, SHADE_ROWS - 1); r++) {
      for (let c = Math.max(Math.floor(column - long), 0); c <= Math.min(column + long, SHADE_WIDTH - 1); c++) {
        const [a, b] = [(r + 0.5 - row) / wide, (c + 0.5 - column) / wide];
        const down = (a * flow[1] + b * flow[0]) / speed;
        const aside = Math.abs(a * flow[0] - b * flow[1]) / speed;
        const far = Math.hypot(down > 0 ? down / 2.4 : down * 1.3, aside);
        const at = (r * SHADE_WIDTH + c) * 4 + 3;
        if (far < 1) this.glow[at] = Math.max(this.glow[at], (1 - far) ** 1.2 * GLOW_MOST);
      }
    }
  }

  /** The sky does not reach the ground beside a trunk or under a leaf. */
  private darken(s: number, d: number, reach: number): void {
    const [row, column] = [(s - this.start) * 2, d * 2 + SHADE_WIDTH / 2];
    const wide = reach * 2;
    for (let r = Math.max(Math.floor(row - wide), 0); r <= Math.min(row + wide, SHADE_ROWS - 1); r++) {
      for (let c = Math.max(Math.floor(column - wide), 0); c <= Math.min(column + wide, SHADE_WIDTH - 1); c++) {
        const far = Math.hypot(r + 0.5 - row, c + 0.5 - column) / wide;
        if (far < 1) this.shade[r * SHADE_WIDTH + c] *= 1 - (1 - far) ** 1.4 * 0.62;
      }
    }
  }
}

/** The heights of a planting are measured from the ground line, and the water lies a little lower. */
const MARSH_WATER_LINE = -MARSH_WATER;

/** `luck` from 0 to 1 decides: groups are thick in some places, and it gets thinner to the outside, where the haze is. */
/** 0 to 1: where animals run, tall grass is left in patches, and between them it is low. */
const patchAt = (s: number, d: number): number => smooth(-0.2, 0.4, noise(s / 5, d / 3, 77));

function mayStand(order: Planting, number: number, { s, d }: { s: number; d: number }, share: number, luck: number): boolean {
  const group = smooth(-0.15, 0.35, noise(s / 11, d / 11, number + 300));
  const wish = order.chance * (1 - order.groups + order.groups * group * 1.5) * (1 - smooth(0.55, 1, Math.abs(d) / order.to) * 0.6);
  if (luck > wish * smooth(0, 0.75, share)) return false;
  const over = heightBeside(s, d) - waterBeside(s, d);
  if (order.heights) return over >= order.heights[0] + MARSH_WATER_LINE && over <= order.heights[1] + MARSH_WATER_LINE;
  return over > 0.06 || order.world === 'marsh';
}

/** The crown of a plant would hang into the lane of the car. */
function meetsCar(s: number, d: number, crown: number): boolean {
  const { from, to } = carLane(s);
  return d > from - crown && d < to + crown;
}

/** The lion of the entrance creeps here. It slips through ferns, but not through wood. */
const CREEPS = { from: 48, to: 90, reach: 1.7 } as const;
const isInCreep = (id: string, s: number, d: number): boolean => s > CREEPS.from && s < CREEPS.to && /young|bush|branch|brushwood|rock|stump|log/.test(id) && Math.abs(d - besideAt('lion', s)) < CREEPS.reach;

/** Rock is bare, and tall plants do not stand in front of what is worth a look. */
function isKeptFree({ id, world, step, lies, crown, size }: Planting, s: number, d: number): boolean {
  if ((crown && meetsCar(s, d, crown * size[1])) || isInCreep(id, s, d)) return true;
  if (world === 'canyon' && isInWall(s, d)) return true;
  if (world === 'marsh' && step > 2 && step < 5 && isLagoon(s, d)) return true;
  return isBare(s, d) || (step > 5 && !lies && isView(s, d));
}

/** Light goes as its square root, so that a weak shine at the edge keeps its steps. */
const packedLight = (light: number): number => Math.round(Math.sqrt(clamp(light / GLOW_MOST)) * 255);

function plant(planter: Planter, order: Planting, number: number, chunk: number): void {
  const { step, from, to } = order;
  const world = WORLDS.indexOf(order.world);
  // Shade and light fall over the edge, so the places of the neighbours count too.
  const [first, last] = [Math.floor((chunk * CHUNK - 5) / step), Math.ceil(((chunk + 1) * CHUNK + 5) / step)];
  const wide = Math.ceil(to / step);
  const isLarge = order.shade >= 0.9 && step > 5;
  for (let i = first; i <= last; i++) {
    for (let j = -wide; j <= wide; j++) {
      const dice = new Dice(i * 4099 + j, number * 131 + 7);
      const s = (i + 0.5 + (dice.next() - 0.5) * 0.9) * step;
      const d = (j + 0.5 + (dice.next() - 0.5) * 0.9) * step;
      const far = Math.abs(d);
      if (far < from || far > to) continue;
      const share = sharesAt(s)[world];
      if (share < 0.02 || isKeptFree(order, s, d) || !mayStand(order, number, { s, d }, share, dice.next())) continue;
      const size = dice.between(...order.size) * (0.6 + 0.4 * smooth(0, 0.5, share)) * (order.trodden ? mix(0.36 + 0.46 * patchAt(s, d), 1, smooth(2, 9, far)) : 1);
      if (isLarge) {
        if (!planter.isFree(s, d, order.shade * size * 0.6)) continue;
        planter.take(s, d, order.shade * size * 0.6);
      }
      const turn = dice.next() * Math.PI * 2;
      planter.put({ s, d, id: order.id, size, turn, sink: order.sink ?? 0, lies: order.lies ?? false, shade: order.shade, own: dice.next() });
    }
  }
}

/** The form lies along x, and its high end is at -x. */
const PERCH_TURN = -Math.PI / 2;

function plantObstacles(planter: Planter, chunk: number): void {
  const near = Math.floor((chunk * CHUNK) / OBSTACLE_STEP);
  if (chunk < 3) {
    for (let s = 48; s < 96; s += 3) planter.take(s, besideAt('lion', s), 2.2);
    for (const { id, s, d, size } of COVER) planter.put({ id, s, d, size, turn: s, sink: 0.12, lies: false, shade: id === 'fern' ? 0.5 : 1.4, own: 0.5 });
  }
  // Nothing large stands in the lane of a herd.
  for (const { s: from, side } of stampedesIn(chunk * CHUNK, (chunk + 1) * CHUNK)) {
    for (let s = Math.max(from, chunk * CHUNK - 4); s < Math.min(from + RUN, (chunk + 1) * CHUNK + 4); s += 3) for (const d of [LANE.near, LANE.far]) planter.take(s, d * side, 3.2);
  }
  for (const { s, d } of clearedAt(chunk * CHUNK, (chunk + 1) * CHUNK)) planter.take(s, d, 2.4);
  for (let index = Math.max(near - 2, 1); index <= near + 2; index++) {
    const { s, d, id, scale, turn } = obstacleOf(index);
    if (hasPerch(index)) {
      const perch = perchOf(index, sideOf(index) === 1 ? -1 : 1);
      planter.take(perch.s, perch.d, 3);
      // Its long side goes along the way, with the high end ahead.
      planter.put({ ...perch, size: 1, turn: PERCH_TURN, sink: PERCH_SINK, lies: false, shade: 2.4, own: 0.5 });
    }
    planter.take(s, d, 3);
    // A trunk lies along +x of its form: across the way.
    planter.put({ s, d, id, size: scale, turn, sink: 0.06, lies: true, shade: 1.6, own: 0.5 });
  }
}

function plantWalls(planter: Planter, chunk: number): void {
  const canyon = WORLDS.indexOf('canyon');
  for (const piece of wallsBetween(chunk * CHUNK, (chunk + 1) * CHUNK, (s) => sharesAt(s)[canyon], waySlope)) {
    planter.put({ ...piece, sink: piece.sink / piece.size, lies: false, shade: 2.5, own: 0.5 });
  }
  for (const { id, s, d, ahead, side, level } of facesBetween(chunk * CHUNK, (chunk + 1) * CHUNK)) {
    const turn = Math.atan2(side, -ahead) - Math.atan(waySlope(s));
    planter.put({ id, s, d, size: 1, turn, sink: heightBeside(s, d) - level + (id === 'moss-wall' ? 0.1 : 0), lies: false, shade: 2, own: 0.5 });
  }
}

/** One piece of the world. A pure function of its number and of how long the first worlds last. */
export function makeChunk({ chunk, stays }: ChunkInput): Chunk {
  setStays(stays);
  const planter = new Planter(chunk);
  plantObstacles(planter, chunk);
  plantWalls(planter, chunk);
  for (const [number, order] of PLANTINGS.entries()) plant(planter, order, number, chunk);
  return {
    chunk, ...landOf(chunk), count: planter.count,
    things: planter.things.slice(0, planter.count * THING_FLOATS),
    shade: Uint8Array.from(planter.shade, (light) => Math.round(clamp(light, 0.12) * 255)),
    glow: Uint8Array.from(planter.glow, packedLight),
  };
}
