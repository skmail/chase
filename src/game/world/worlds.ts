import { smooth } from './noise.ts';

/** All worlds, in the order of `Shares`. */
export const WORLDS = ['forest', 'grassland', 'canyon', 'marsh', 'twilight'] as const;
export type WorldName = (typeof WORLDS)[number];
/** The share of each world, in the order of WORLDS. The sum is 1. */
export type Shares = [forest: number, grassland: number, canyon: number, marsh: number, twilight: number];

/** The worlds that the chase comes through, one after the other. After the last one comes the first one again. */
export const ROUND: readonly WorldName[] = WORLDS;

/** Metres of one world, and of the change into the next one: about 30 and 8 seconds of the chase. */
export const WORLD_LENGTH = 420;
export const CHANGE_LENGTH = 110;
export const ROUND_LENGTH = WORLD_LENGTH * ROUND.length;

/**
 * On the first visit the objects of the later worlds are still built while the chase runs. Then the world before them lasts longer: in the first round the
 * land can grow at these places, one before each change. No river, lake or cliff lies there, so each of them keeps its form and only moves ahead.
 */
const DOORS = [345, 780, 1195, 1615] as const;
/** Metres of a world that lasts until the next one is ready. */
export const WAITS = 1e6;
let stays: readonly number[] = DOORS.map(() => 0);
const memories: Map<number, unknown>[] = [];

/** A memory for what is computed from the worlds. It is empty again when a world lasts longer. */
export function remembered<T>(): Map<number, T> {
  const memory = new Map<number, T>();
  memories.push(memory);
  return memory;
}

/** Metres that are added at each door. Each worker is told with each piece of land. */
export const staysNow = (): readonly number[] => stays;
export function setStays(next: readonly number[]): void {
  if (next.every((stay, k) => stay === stays[k])) return;
  stays = [...next];
  for (const memory of memories) memory.clear();
}

/** The next world is ready: its change begins at the first place from `from` on. The doors before it must be open. */
export function openDoor(door: number, from: number): void {
  const before = DOORS[door] + stays.slice(0, door).reduce((sum, stay) => sum + stay, 0);
  setStays(stays.map((stay, k) => (k === door ? Math.max(from - before, 0) : stay)));
}

/** The place in a round without the added metres. In them it stands still. */
export function plainPlace(s: number): number {
  let added = 0;
  for (const [k, door] of DOORS.entries()) {
    if (s < door + added) break;
    if (s < door + added + stays[k]) return door;
    added += stays[k];
  }
  return s - added;
}
/** Where a place of the plain rounds lies on the way. */
export const realPlace = (plain: number): number => DOORS.reduce((s, door, k) => (plain > door ? s + stays[k] : s), plain);

/** The worlds at `s` metres of the way. `change`: metres in which one goes over into the next. */
export function sharesAt(s: number, out: Shares = [0, 0, 0, 0, 0], change = CHANGE_LENGTH): Shares {
  out.fill(0);
  const place = plainPlace(s) / WORLD_LENGTH;
  const index = Math.floor(place);
  const into = (place - index) * WORLD_LENGTH;
  const half = change / 2;
  const count = ROUND.length;
  const at = (step: number) => WORLDS.indexOf(ROUND[(((index + step) % count) + count) % count]);
  const next = smooth(WORLD_LENGTH - half, WORLD_LENGTH + half, into);
  const before = 1 - smooth(-half, half, into);
  out[at(0)] = 1 - next - before;
  out[at(1)] += next;
  out[at(-1)] += before;
  return out;
}

/** How far the change from one world into the next is, 0 to 1 and 0 again: the camera rises with it. */
export function changeAt(s: number): number {
  const into = ((plainPlace(s) % WORLD_LENGTH) + WORLD_LENGTH) % WORLD_LENGTH;
  const from = Math.min(into, WORLD_LENGTH - into);
  return 1 - smooth(CHANGE_LENGTH * 0.2, CHANGE_LENGTH * 0.75, from);
}
