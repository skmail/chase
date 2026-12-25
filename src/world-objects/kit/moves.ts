/**
 * Movements from settings: a chest that opens, a trap that fires. A generator only says which setting moves its parts:
 *
 *   moves: { Open: { setting: "open", seconds: 0.9, way: "lid" } }
 *
 * The object is then built at some values of the setting, and the pieces that move become bones. It costs these builds, so it is done only
 * for a game that asks for it. A piece that bends is held by two bones, and when that does not fit, the movement is left out: a wrong one is
 * worse than none. `node tools/moves.ts <object>` measures all of it.
 */
import { Quaternion } from "../maths/index.ts";
import { growObject, type Filling, type ParamValue } from "./contract.ts";
import { splitUsed, toParts, type Part, type Used } from "./mesh.ts";
import { AT_REST, carry, fit, hold, STILL, type Body, type Stance } from "./pieces.ts";
import { type Bone, type Clip, type MoveWish, type Plays, playsOf, rigOf, type Rig, type Triple } from "./rig.ts";

/** How something goes from one end to the other. `p` is the time and the result the way, both 0 to 1. Nothing moves with a straight speed but a wheel. */
export type Way = "swing" | "lid" | "drawer" | "sink" | "click" | "snap" | "motor" | "steady";
/** What a movement does, with the same names for all objects, and the name of its way back. */
export const BACK = { Open: "Close", Press: "Release", Pull: "Push", Fire: "Retract", Lift: "Lower", Turn: null } as const;
export type MoveName = keyof typeof BACK;

export interface MoveSpec<Key extends string = string> {
  /** The number that moves the parts. */
  setting: Key;
  seconds: number;
  /** Where it begins and ends, when that is not the whole range of the setting. The object stands at `from` before it moves. */
  from?: number;
  to?: number;
  /** Other numbers that go with it, from the first value to the second. Twice the same value holds a setting during the movement. */
  also?: Partial<Record<Key, readonly [from: number, to: number]>>;
  way?: Way;
  /** It ends in another stance and holds its last frame. Only `Turn` does not do that by itself: it goes round and round. */
  once?: boolean;
  /** Seconds of the way back. A trap fires at once and goes back slowly. */
  back?: number;
}
export type Moves<Key extends string = string> = Partial<Record<MoveName, MoveSpec<Key>>>;

/** No jerk at its start and its end. */
const soft = (p: number) => p * p * p * (10 + p * (6 * p - 15));
/** A little jump back at the end of a fall, `high` of the whole way. */
const bounce = (p: number, from: number, to: number, high: number) => {
  const t = (p - from) / (to - from);
  return t > 0 && t < 1 ? high * 4 * t * (1 - t) : 0;
};
const motor = (p: number) => {
  // One part of the time to get to its speed, and one to stop.
  const [ramp, top] = [0.2, 1 / 0.8];
  if (p < ramp) return (top * p * p) / (2 * ramp);
  return p > 1 - ramp ? 1 - (top * (1 - p) ** 2) / (2 * ramp) : top * (p - ramp / 2);
};
const lid = (p: number) => (p < 0.8 ? (p / 0.8) ** 2.6 : 1 - bounce(p, 0.8, 0.93, 0.03) - bounce(p, 0.93, 1, 0.007));

/** `slower` is how much longer the way back takes when nobody says it. */
export const WAYS: Record<Way, { go: (p: number) => number; back: (p: number) => number; slower: number }> = {
  /** A door: a hand gives it speed, and it stops softly. */
  swing: { go: (p) => soft(p ** 0.85), back: (p) => soft(p ** 0.85), slower: 1 },
  /** A heavy lid or flap: it starts slowly, falls the last part, jumps a little and rests. */
  lid: { go: lid, back: lid, slower: 0.9 },
  /** A drawer: it comes with a pull and runs out. */
  drawer: { go: (p) => soft(p ** 0.68), back: (p) => soft(p ** 0.8), slower: 0.9 },
  /** A plate under a foot. */
  sink: { go: (p) => soft(p ** 0.7), back: (p) => soft(p), slower: 1.6 },
  /** A lever: slowly against its spring, then it jumps over. */
  click: { go: (p) => Math.min(p / 0.92, 1) ** 2.4, back: (p) => Math.min(p / 0.92, 1) ** 2.4, slower: 1 },
  /** A trap: at full speed against its stop. A winch brings it back. */
  snap: { go: (p) => (p < 0.7 ? (p / 0.7) ** 1.5 : 1 - bounce(p, 0.7, 1, 0.04)), back: motor, slower: 10 },
  /** A lift or a gate with a machine. */
  motor: { go: motor, back: motor, slower: 1 },
  /** A wheel that goes on and on. */
  steady: { go: (p) => p, back: (p) => p, slower: 1 },
};
const USUAL: Record<MoveName, Way> = { Open: "swing", Press: "sink", Pull: "click", Fire: "snap", Lift: "motor", Turn: "steady" };
export const wayOf = (name: MoveName, { way }: MoveSpec): Way => way ?? USUAL[name];
export const holdsEnd = (name: MoveName, { once }: MoveSpec): boolean => once ?? name !== "Turn";
/** The names that a game can play, with their seconds. */
export function lengthsOf(moves: Moves): Record<string, number> {
  return Object.fromEntries((Object.entries(moves) as [MoveName, MoveSpec][]).flatMap(([name, spec]): [string, number][] => {
    const back = holdsEnd(name, spec) ? BACK[name] : null;
    return [[name, spec.seconds], ...(back ? [[back, backSeconds(name, spec)] as [string, number]] : [])];
  }));
}
const backSeconds = (name: MoveName, spec: MoveSpec) => spec.back ?? Number((spec.seconds * WAYS[wayOf(name, spec)].slower).toFixed(2));

type Settings = Record<string, ParamValue>;
type Ranges = Record<string, { kind: string; min?: number; max?: number }>;
const endsOf = ({ setting, from, to }: MoveSpec, params: Ranges): [number, number] => [from ?? params[setting]!.min!, to ?? params[setting]!.max!];
/** The settings of one movement when it did the share `t` of its way. */
export function settingsAt(spec: MoveSpec, params: Ranges, t: number): Settings {
  const all: [string, readonly [number, number]][] = [[spec.setting, endsOf(spec, params)], ...(Object.entries(spec.also ?? {}) as [string, readonly [number, number]][])];
  return Object.fromEntries(all.map(([key, [from, to]]) => [key, from + (to - from) * t]));
}
/** How it stands before anything moves. */
export const restOf = (moves: Moves, params: Ranges): Settings => Object.assign({}, ...Object.values(moves).toReversed().map((spec) => settingsAt(spec, params, 0))) as Settings;

const FRAMES = 30;

/** The point that moves least, which is the hinge of a door. So a movement between two stances stays on its circle. */
function hingeOf(stances: readonly Stance[], middle: Triple): Triple {
  const m = [1e-7, 0, 0, 0, 1e-7, 0, 0, 0, 1e-7];
  const v = [0, 0, 0];
  const column: number[] = [];
  for (const stance of stances) {
    const own: number[][] = [];
    for (let c = 0; c < 3; c++) {
      carry([stance[0], stance[1], stance[2], stance[3], 0, 0, 0], c === 0 ? 1 : 0, c === 1 ? 1 : 0, c === 2 ? 1 : 0, column);
      own.push(column.map((value, r) => value - (r === c ? 1 : 0)));
    }
    const off = [0, 1, 2].map((r) => own[0]![r]! * middle[0] + own[1]![r]! * middle[1] + own[2]![r]! * middle[2] + stance[4 + r]!);
    for (let r = 0; r < 3; r++) {
      v[r]! -= own[r]![0]! * off[0]! + own[r]![1]! * off[1]! + own[r]![2]! * off[2]!;
      for (let c = 0; c < 3; c++) m[r * 3 + c]! += own[r]![0]! * own[c]![0]! + own[r]![1]! * own[c]![1]! + own[r]![2]! * own[c]![2]!;
    }
  }
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number];
  const whole = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const solve = ([x, y, z]: readonly number[]): Triple => [
    (x! * (e * i - f * h) - b * (y! * i - f * z!) + c * (y! * h - e * z!)) / whole,
    (a * (y! * i - f * z!) - x! * (d * i - f * g) + c * (d * z! - y! * g)) / whole,
    (a * (e * z! - y! * h) - b * (d * z! - y! * g) + x! * (d * h - e * g)) / whole,
  ];
  const step = solve(v);
  return [middle[0] + step[0], middle[1] + step[1], middle[2] + step[2]];
}

/** One bone at some moments: its turn, and how far its hinge is from its place at rest. */
interface Track {
  at: Triple;
  turns: Quaternion[];
  shifts: Triple[];
  /** Between the moments it follows a curve, as a chain or an arm of a lift does. Otherwise it turns and slides evenly, as a door does. */
  isCurved: boolean;
}
function trackOf(stances: readonly Stance[], at: Triple): Track {
  const out: number[] = [];
  const turns: Quaternion[] = [];
  const shifts = stances.map((stance): Triple => {
    const turn = new Quaternion(stance[0], stance[1], stance[2], stance[3]);
    // The shorter way round from the one before.
    if ((turns.at(-1) ?? new Quaternion()).dot(turn) < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    turns.push(turn);
    carry(stance, at[0], at[1], at[2], out);
    return [out[0]! - at[0], out[1]! - at[1], out[2]! - at[2]];
  });
  return { at, turns, shifts, isCurved: false };
}
/** On the curve through the four moments around it, as numbers of the moments and their shares. */
function curveAt(place: number, last: number): [number, number][] {
  const first = Math.min(Math.max(Math.floor(place) - 1, 0), Math.max(last - 3, 0));
  const near = [first, first + 1, first + 2, first + 3].filter((k) => k <= last);
  return near.map((k) => [k, near.reduce((share, other) => (other === k ? share : (share * (place - other)) / (k - other)), 1)]);
}
/** Between the moments, which have even steps. */
function momentOf({ turns, shifts, isCurved }: Track, t: number, step = 1): { turn: Quaternion; shift: Triple } {
  const place = Math.min(Math.max(t, 0), 1) * ((turns.length - 1) / step);
  if (isCurved) {
    const near = curveAt(place, (turns.length - 1) / step);
    const mix = (read: (k: number) => number) => near.reduce((sum, [k, share]) => sum + read(k * step) * share, 0);
    const [x, y, z, w] = [mix((k) => turns[k]!.x), mix((k) => turns[k]!.y), mix((k) => turns[k]!.z), mix((k) => turns[k]!.w)];
    const long = Math.hypot(x, y, z, w);
    return { turn: new Quaternion(x / long, y / long, z / long, w / long), shift: [mix((k) => shifts[k]![0]), mix((k) => shifts[k]![1]), mix((k) => shifts[k]![2])] };
  }
  const from = Math.min(Math.floor(place), (turns.length - 1) / step - 1);
  const [a, b, share] = [from * step, (from + 1) * step, place - from];
  const [s, e] = [shifts[a]!, shifts[b]!];
  return { turn: turns[a]!.clone().slerp(turns[b]!, share), shift: [s[0] + (e[0] - s[0]) * share, s[1] + (e[1] - s[1]) * share, s[2] + (e[2] - s[2]) * share] };
}
/** How far corners are from their place when only every second moment is known. */
function missOf(track: Track, corners: readonly Triple[]): number {
  let most = 0;
  const [p, q]: [number[], number[]] = [[], []];
  for (let k = 1; k < track.turns.length; k += 2) {
    const { turn, shift } = momentOf(track, k / (track.turns.length - 1), 2);
    const [own, moved] = [track.turns[k]!, track.shifts[k]!];
    for (const corner of corners) {
      const [x, y, z] = [corner[0] - track.at[0], corner[1] - track.at[1], corner[2] - track.at[2]];
      carry([turn.x, turn.y, turn.z, turn.w, ...shift], x, y, z, p);
      carry([own.x, own.y, own.z, own.w, ...moved], x, y, z, q);
      most = Math.max(most, Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!));
    }
  }
  return most;
}

/** The track as a curve or with even steps, whatever is nearer to the moments that are known. */
function bestOf(track: Track, corners: readonly Triple[]): { track: Track; miss: number } {
  const [even, curved] = [track, { ...track, isCurved: true }].map((own) => ({ track: own, miss: missOf(own, corners) })) as [{ track: Track; miss: number }, { track: Track; miss: number }];
  return curved.miss < even.miss * 0.5 ? curved : even;
}

/** With twice the moments the miss is a fourth, on a curve a tenth. */
const MISS = 0.0004;
const FEWEST = 5;
const MOST = 33;

const sameMesh = (a: readonly Part[], b: readonly Part[]) => a.length === b.length && a.every(({ position }, i) => position.length === b[i]!.position.length);

function clipFrom(tracks: readonly Track[], { seconds, go, once }: { seconds: number; go: (p: number) => number; once: boolean }): Clip {
  // A blow is over in a few pictures, and each of them counts.
  const frames = Math.max(Math.round(seconds * FRAMES), Math.min(Math.round(seconds * 120), 14), 4);
  const [turns, shifts] = [new Float32Array(frames * tracks.length * 4), new Float32Array(frames * tracks.length * 3)];
  for (let f = 0; f < frames; f++) {
    const t = go(once ? f / (frames - 1) : f / frames);
    for (const [i, track] of tracks.entries()) {
      const { turn, shift } = momentOf(track, t);
      const k = f * tracks.length + i;
      turns.set([turn.x, turn.y, turn.z, turn.w], k * 4);
      shifts.set(shift, k * 3);
    }
  }
  return { seconds, speed: 0, ...(once && { once }), frames, turns, shifts };
}

export interface Moving {
  /** The object at rest. When something moves, each corner has its bones. */
  parts: Part[];
  rig: Rig | null;
  /** The movements that this object does not have, and why. */
  without: string[];
}

/** Runs a generator that has `moves` in some stances, and makes its bones from them. Only the first stance, at rest, tells `filling` about its places. */
export function growMoving(...[generator, values, options, surface, filling, made]: Parameters<typeof growObject>): Moving {
  const { places = {}, generators = new Map() } = filling ?? {};
  const quiet: Filling = { places, generators, moving: true, note: () => undefined, free: () => undefined };
  let hears: Filling = { ...quiet, ...filling, moving: true };
  return movingFrom((change) => {
    const parts = toParts(growObject(generator, { ...values, ...change }, options, surface, hears, made));
    hears = quiet;
    return parts;
  }, generator.params, generator.moves!);
}
/** The parts of an object, with bones for its settings when somebody wants them. `isSplit` leaves apart what other generators made, when nothing has bones. */
export function growParts({ moves, isSplit }: { moves?: MoveWish | undefined; isSplit: boolean }, ...how: Parameters<typeof growObject>): { own: Part[]; used: Used[]; rig: Rig | null; without: string[] } {
  const plays = playsOf(moves);
  if (moves && how[0].moves) {
    const { parts, rig, without } = growMoving(...how);
    return { own: parts, used: [], ...chosen(rig, plays, without) };
  }
  const [generator, values, options, surface, filling, made] = how;
  const grown = growObject(generator, values, options, surface, plays === "usual" ? filling : { ...(filling ?? ALONE), plays }, made);
  const rig = rigOf(grown);
  return { ...(isSplit && !rig ? splitUsed(grown) : { own: toParts(grown), used: [] }), ...chosen(rig, plays, []) };
}
const ALONE: Filling = { places: {}, generators: new Map(), note: () => undefined, free: () => undefined };
/** Only the movements that somebody asked for, and a word about each one that the object does not have. */
function chosen(rig: Rig | null, plays: Plays, without: string[]): { rig: Rig | null; without: string[] } {
  if (typeof plays === "string") return { rig, without };
  const names = plays.map(({ name, as = name }) => as);
  const missing = names.filter((name) => !rig?.clips[name] && !without.some((text) => text.startsWith(`${name}:`)));
  const all = rig?.names ?? Object.keys(rig?.clips ?? {});
  return {
    rig: rig && { ...rig, names: all, clips: Object.fromEntries(Object.entries(rig.clips).filter(([name]) => names.includes(name))) },
    without: [...without, ...missing.map((name) => `${name}: there is no such movement${all.length > 0 ? `, but ${all.join(", ")}` : ""}`)],
  };
}
function movingFrom(grow: (change: Settings) => Part[], params: Ranges, moves: Moves): Moving {
  const start = restOf(moves, params);
  const rest = grow(start);
  const without: string[] = [];
  interface Path { name: MoveName; spec: MoveSpec; stances: Part[][] }
  const poseAt = (spec: MoveSpec, t: number) => grow({ ...start, ...settingsAt(spec, params, t) });
  let ways = (Object.entries(moves) as [MoveName, MoveSpec][]).flatMap(([name, spec]): Path[] => {
    const stances = Array.from({ length: FEWEST }, (_, k) => (k === 0 ? rest : poseAt(spec, k / (FEWEST - 1))));
    if (stances.every((parts) => sameMesh(rest, parts))) return [{ name, spec, stances }];
    without.push(`${name}: its mesh changes on the way (${stances.map((parts) => parts.reduce((sum, { position }) => sum + position.length / 9, 0)).join(", ")} triangles)`);
    return [];
  });
  const moved = ({ stances }: Path) => stances.some((parts) => parts.some(({ position }, i) => position.some((value, k) => Math.abs(value - rest[i]!.position[k]!) > STILL)));
  ways = ways.filter(moved);
  let bodies: Body[] | string = [];
  while (ways.length > 0) {
    const all = [rest, ...ways.flatMap(({ stances }) => stances.slice(1))];
    bodies = hold(rest, rest.map((_, i) => all.map((parts) => parts[i]!.position)));
    if (typeof bodies !== "string") break;
    // One movement that does not fit must not take the others away.
    const bad = ways.length === 1 ? 0 : Math.max(ways.findIndex(({ stances }) => typeof hold(rest.map((part) => ({ ...part })), rest.map((_, i) => stances.map((parts) => parts[i]!.position))) === "string"), 0);
    without.push(`${ways[bad]!.name}: ${bodies}`);
    ways.splice(bad, 1);
  }
  if (ways.length === 0 || typeof bodies === "string") return { parts: rest, rig: null, without };
  const found = bodies;
  const cornersOf = found.map(({ corners }) => corners.map(([part, i]): Triple => { const { position } = rest[part]!; return [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!]; }));
  const middles = cornersOf.map((corners): Triple => { const mean = [0, 1, 2].map((k) => corners.reduce((sum, corner) => sum + corner[k]!, 0) / (corners.length || 1)); return [mean[0]!, mean[1]!, mean[2]!]; });
  const hinges = found.map(({ stances }, i): Triple => (i === 0 ? [0, 0, 0] : hingeOf(stances, middles[i]!)));
  const clips: Record<string, Clip> = {};
  let first = 1;
  for (const { name, spec, stances } of ways) {
    const known = found.map((body) => [AT_REST, ...body.stances.slice(first, first + FEWEST - 1)]);
    first += FEWEST - 1;
    let count = stances.length;
    const best = () => known.map((own, i) => bestOf(trackOf(own, hinges[i]!), cornersOf[i]!));
    let tracks = best();
    while (count < MOST && Math.max(...tracks.map(({ miss }) => miss)) > MISS) {
      count = count * 2 - 1;
      const more = Array.from({ length: count }, (_, k) => (k % 2 ? poseAt(spec, k / (count - 1)) : null));
      if (more.some((parts) => parts && !sameMesh(rest, parts))) break;
      found.forEach(({ corners }, i) => {
        const packed = (parts: readonly Part[]) => Float32Array.from(corners.flatMap(([part, k]) => { const { position } = parts[part]!; return [position[k * 3]!, position[k * 3 + 1]!, position[k * 3 + 2]!]; }));
        const [from, list] = [packed(rest), corners.map((_, k) => k)];
        known[i] = more.map((parts, k) => (!parts ? known[i]![k / 2]! : i === 0 ? AT_REST : fit(from, packed(parts), list)));
      });
      tracks = best();
    }
    const own = tracks.map(({ track }) => track);
    const { go, back } = WAYS[wayOf(name, spec)];
    const once = holdsEnd(name, spec);
    clips[name] = clipFrom(own, { seconds: spec.seconds, go, once });
    if (once && BACK[name]) clips[BACK[name]] = clipFrom(own, { seconds: backSeconds(name, spec), go: (p) => 1 - back(p), once });
  }
  const bones = found.map((_, i): Bone => ({ name: i === 0 ? "still" : `part${i}`, parent: i === 0 ? -1 : 0, at: hinges[i]! }));
  return { parts: rest, rig: { bones, clips }, without };
}
