import type { ObjectId } from '../objects/catalogue.ts';
import { climbAt, freeNear } from './climb.ts';
import { clamp, layers, mix, noise, smooth } from './noise.ts';
import { MARSH_WATER, openLand } from './open-land.ts';
import { openSide } from './way.ts';
import { plainPlace, realPlace, remembered, ROUND_LENGTH, sharesAt, type Shares } from './worlds.ts';

/**
 * The large forms of the land: rivers with fords, lakes, a rock wall with a waterfall, and an edge with a valley below it.
 * Each round of the worlds has the same ones, moved a little so that an obstacle never lies in a ford.
 * `u` is the distance to the way towards the side of a form: the form lies where it is positive.
 */
const SEED = 311;
/** Water that is not there. */
const NONE = -1e5;

/** Water that runs. On the way it is so deep that the feet go in and the body does not. */
const FORD = 0.17;
/** How far the way goes down to a river, and over how many metres. */
const VALLEY = { deep: 1.15, long: 27 };
interface River { s: number; side: 1 | -1; level: number; kind: 'across' | 'along' }
/** A round lake: its middle and half its size along and across. */
interface Lake { s: number; u: number; side: 1 | -1; level: number; long: number; wide: number; deep: number }
interface Forms { rivers: readonly River[]; lakes: readonly Lake[]; scarp: { s: number; side: 1 | -1; top: number }; lagoon: number }

const wayHeight = (s: number): number => openLand(s, 0) + climbAt(s);

function riverAt(s: number, side: 1 | -1, kind: River['kind']): River {
  const middle = freeNear(s);
  return { s: middle, side, kind, level: wayHeight(middle) - VALLEY.deep };
}
function lakeAt(s: number, side: 1 | -1, size: Pick<Lake, 'u' | 'long' | 'wide' | 'deep'>): Lake {
  let low = Infinity;
  for (let k = -3; k <= 3; k++) low = Math.min(low, wayHeight(s + k * size.long * 0.25));
  return { s, side, ...size, level: low - 1 };
}

const known = remembered<Forms>();
function formsOf(s: number): Forms {
  const round = Math.floor(plainPlace(s) / ROUND_LENGTH);
  let forms = known.get(round);
  if (!forms) {
    const at = (into: number): number => realPlace(round * ROUND_LENGTH + into);
    const side = openSide(at(545), 60);
    const other = side === 1 ? -1 : 1;
    forms = {
      rivers: [riverAt(at(270), openSide(at(290), 24), 'across'), riverAt(at(1090), other, 'along')],
      lakes: [
        lakeAt(at(545), side, { u: 74, long: 88, wide: 63, deep: 2.4 }),
        lakeAt(at(1908), openSide(at(1908), 45), { u: 60, long: 76, wide: 51, deep: 2 }),
      ],
      scarp: { s: at(722), side: other, top: wayHeight(at(722)) },
      lagoon: at(1470),
    };
    known.set(round, forms);
  }
  return forms;
}

/** The bed of water from its middle at 0 over its edge at 1: -1 in the middle, 0 at the edge, and a bank that ends at 1. */
const bed = (r: number): number => (r < 1 ? r * r - 1 : (2 * (r - 1)) / (1 + 2 * (r - 1)));

// ---- rivers

const windOf = (u: number): number => 5 * Math.sin(u / 19) + 9 * Math.sin(u / 47);
/** A river in the canyon comes along the foot of one wall, crosses the floor, and goes on along the other one. */
const SWING = { out: 9.3, half: 27, end: 80 };
const swingOf = (away: number): number => {
  const t = clamp(away / SWING.half, -1, 1);
  return (SWING.out * t * (15 - 10 * t * t + 3 * t ** 4)) / 8;
};
const swingSlope = (away: number): number => (Math.abs(away) < SWING.half ? (SWING.out * 15 * (1 - (away / SWING.half) ** 2) ** 2) / 8 / SWING.half : 0);

/** Where a place lies in a river: `across` is metres from its middle line, `half` is half its width there. */
interface Stream { across: number; half: number; deep: number }
const stream: Stream = { across: 0, half: 0, deep: 0 };
function streamAt({ s: middle, side, kind }: River, s: number, d: number): Stream {
  const [away, u] = [s - middle, d * side];
  const near = smooth(9.5, 4.5, Math.abs(d));
  stream.deep = mix(kind === 'across' ? 0.95 : 0.6, FORD, near);
  if (kind === 'across') {
    stream.across = away - windOf(u);
    stream.half = mix(5.2 + noise(u / 13, middle, SEED) * 1.3, 4.6, near) + smooth(20, 90, -u) * 5;
  } else {
    stream.across = (u - swingOf(away)) / Math.hypot(1, swingSlope(away));
    stream.half = (3 + noise(away / 9, middle, SEED) * 0.35) * smooth(SWING.end - 4, SWING.end - 28, Math.abs(away));
  }
  return stream;
}

const isNear = (river: River, s: number, d: number): boolean => Math.abs(s - river.s) < (river.kind === 'across' ? 60 + Math.abs(d) * 0.3 : SWING.end);

function cutRiver(river: River, s: number, d: number, land: number): number {
  if (!isNear(river, s, d)) return land;
  const { across, half, deep } = streamAt(river, s, d);
  const away = Math.abs(across);
  const far = Math.abs(d);
  const along = river.kind === 'along';
  // On the way the bank is long and soft. Beside it the river lies in a cut that gets wider in the hills.
  const wide = along ? mix(5, 20, smooth(7, 2.5, far)) : mix(9 + far * 0.22, VALLEY.long, smooth(12, 4, far));
  const height = river.level + bed(away / Math.max(half, 0.6)) * deep;
  const ends = along ? smooth(SWING.end - 34, SWING.end, Math.abs(s - river.s)) : 0;
  return mix(height, land, Math.max(smooth(half + 0.4, half + wide, away), ends));
}

/** The bluff that a river comes down from. */
const BLUFF = { rise: 12.5, edge: 17.5, long: 58, middle: 24, pool: 8.2, poolAt: 18.5, steep: 1.9 };
const poolS = (river: River): number => river.s + windOf(BLUFF.poolAt);
/** Metres into the bluff: less than 0 is in front of its wall. */
function intoBluff(river: River, s: number, u: number): number {
  const t = (s - river.s - BLUFF.middle) / BLUFF.long;
  const edge = BLUFF.edge + noise(s / 17, 3, SEED + 1) * 1.6 + t * t * (t < 0 ? 24 : 34);
  return Math.min(u - edge, Math.hypot(s - poolS(river), u - BLUFF.poolAt) - BLUFF.pool);
}

function raiseBluff(river: River, s: number, d: number, land: number): number {
  const u = d * river.side;
  if (u < 10 || Math.abs(s - river.s) > 130) return land;
  const into = intoBluff(river, s, u);
  const top = river.level + BLUFF.rise + layers(s / 21, d / 21, SEED + 2, 2) * 1.4 + Math.max(into, 0) * 0.09;
  const raised = mix(land, Math.max(top, land), clamp((into - 2.7) / BLUFF.steep));
  // The pool below the fall.
  const r = Math.hypot(s - poolS(river), u - BLUFF.poolAt) / (BLUFF.pool - 1.2);
  return into < 0.8 && r < 1.2 ? mix(river.level + bed(r) * 1.1, raised, smooth(0.95, 1.2, r)) : raised;
}

// ---- lakes

function lakeEdge(lake: Lake, s: number, u: number): number {
  return Math.hypot((s - lake.s) / lake.long, (u - lake.u) / lake.wide) + noise(s / 23, u / 23, SEED + 3) * 0.055 + noise(s / 8, u / 8, SEED + 4) * 0.016;
}
function cutLake(lake: Lake, s: number, d: number, land: number): number {
  const u = d * lake.side;
  if (u < 3 || Math.abs(s - lake.s) > lake.long * 1.6) return land;
  const r = lakeEdge(lake, s, u);
  if (r > 1.6) return land;
  return mix(lake.level + bed(r) * lake.deep, land, Math.max(smooth(1.01, 1.5, r), smooth(9.5, 3, u)));
}

// ---- the edge of the high land

const SCARP = { edge: 8.6, long: 80, deep: 36, river: 84, half: 13 };
/** Metres over the edge. */
function overEdge({ s: middle }: Forms['scarp'], s: number, u: number, grassland: number): number {
  const t = (s - middle) / SCARP.long;
  return u - SCARP.edge - noise(s / 14, 5, SEED + 5) * 1.3 - noise(s / 4.5, 5, SEED + 6) * 0.4 - t * t * 20 - (1 - grassland) * 300;
}
/** Three walls with a terrace below each of them, 0 at the top and 1 on the floor of the valley. */
const wallsOf = (over: number): number => 0.36 * smooth(0, 3, over) + 0.34 * smooth(6, 9.5, over) + 0.3 * smooth(12, 34, over);
const valleyRiver = (s: number, u: number): number => Math.abs(u - SCARP.river - 24 * Math.sin(s / 31) - 9 * Math.sin(s / 13 + 1)) / SCARP.half;

function cutScarp(forms: Forms, s: number, d: number, land: number): number {
  const { scarp } = forms;
  const u = d * scarp.side;
  if (u < 5 || Math.abs(s - scarp.s) > 250) return land;
  const over = overEdge(scarp, s, u, sharesAt(s, shares)[1]);
  if (over <= 0) return land;
  const floor = scarp.top - SCARP.deep;
  const plain = floor + 2.6 + layers(s / 40, d / 40, SEED + 7, 2) * 1.8 + smooth(150, 350, u) * (5 + noise(s / 70, d / 70, SEED + 8) * 5);
  const r = valleyRiver(s, u);
  const valley = mix(floor + bed(r) * 1.5, plain, smooth(1.2, 3.5, r));
  return mix(land, valley, wallsOf(over));
}

/** In the middle of the marsh its firm ground is only a dam, and wide water lies on both sides. */
const LAGOON = { long: 62, dam: 6.5 };
function lagoonAt(middle: number, s: number, d: number): number {
  const along = smooth(LAGOON.long, LAGOON.long * 0.55, Math.abs(s - middle));
  const far = Math.abs(d) + noise(s / 9, d / 9, SEED + 9) * 2.4;
  return along * smooth(LAGOON.dam, LAGOON.dam + 5, far) * smooth(95, 70, far);
}

const shares: Shares = [0, 0, 0, 0, 0];

/** The land with all its forms. `land` is its height without them. */
export function shapeLand(s: number, d: number, land: number): number {
  const forms = formsOf(s);
  let height = raiseBluff(forms.rivers[0], s, d, land);
  if (d * forms.rivers[0].side < BLUFF.poolAt) for (const river of forms.rivers) height = cutRiver(river, s, d, height);
  else height = cutRiver(forms.rivers[1], s, d, height);
  for (const lake of forms.lakes) height = cutLake(lake, s, d, height);
  height = cutScarp(forms, s, d, height);
  const lagoon = Math.abs(s - forms.lagoon) < LAGOON.long ? lagoonAt(forms.lagoon, s, d) : 0;
  return lagoon > 0 ? mix(height, climbAt(s) - 0.55 + noise(s / 5, d / 5, SEED + 10) * 0.2, lagoon) : height;
}

/** Metres from a place to the edge of a river or of its pool: less than 0 is in the water. */
function besideRiver(river: River, s: number, d: number): number {
  const u = d * river.side;
  const { across, half } = streamAt(river, s, d);
  const beside = half > 0.3 ? Math.abs(across) - half : Infinity;
  if (river.kind === 'along' || u < BLUFF.poolAt - BLUFF.pool) return beside;
  const pool = Math.hypot(s - poolS(river), u - BLUFF.poolAt) - BLUFF.pool;
  return u < BLUFF.poolAt ? Math.min(pool, beside) : pool;
}

function waterOfRiver(river: River, s: number, d: number): number {
  if (!isNear(river, s, d)) return NONE;
  const beside = besideRiver(river, s, d);
  return beside < 10 ? river.level - smooth(3, 10, beside) - smooth(1.5, 0.3, stream.half) : NONE;
}

function waterOfLake(lake: Lake, s: number, d: number): number {
  const u = d * lake.side;
  if (u < 3 || Math.abs(s - lake.s) > lake.long * 1.3) return NONE;
  const r = lakeEdge(lake, s, u);
  return r < 1.2 ? lake.level - smooth(1.06, 1.2, r) * 2 : NONE;
}

function waterOfValley({ scarp }: Forms, s: number, d: number): number {
  const u = d * scarp.side;
  const isThere = u > 50 && Math.abs(s - scarp.s) < 250 && valleyRiver(s, u) < 1.6 && overEdge(scarp, s, u, sharesAt(s, shares)[1]) > 34;
  return isThere ? scarp.top - SCARP.deep : NONE;
}

/** Height of the water at a place. It sinks away under the ground beside its banks, so that nothing cuts it off. */
export function waterBeside(s: number, d: number): number {
  const forms = formsOf(s);
  const marsh = sharesAt(s, shares)[3];
  let level = marsh > 0.35 ? climbAt(s) + MARSH_WATER - smooth(0.8, 0.35, marsh) * 0.6 : NONE;
  for (const river of forms.rivers) level = Math.max(level, waterOfRiver(river, s, d));
  for (const lake of forms.lakes) level = Math.max(level, waterOfLake(lake, s, d));
  return Math.max(level, waterOfValley(forms, s, d));
}

/** How the water of a row of the land runs: metres in a second to the side and along the way. */
export function flowAt(s: number, out: [number, number]): [number, number] {
  out[0] = out[1] = 0;
  for (const river of formsOf(s).rivers) {
    const away = s - river.s;
    if (Math.abs(away) > (river.kind === 'across' ? 60 : SWING.end)) continue;
    const slope = river.kind === 'across' ? 0 : swingSlope(away);
    const speed = 1.5 / Math.hypot(1, slope);
    out[0] = river.kind === 'across' ? -river.side * 1.5 : river.side * slope * speed;
    out[1] = river.kind === 'across' ? 0 : speed;
  }
  return out;
}

/** The nearest running water, as a place to hear it: metres beside the way go to `out`, then metres along it, and its height. False where there is none. */
export function riverNear(s: number, out: { d: number; s: number; y: number }): boolean {
  let near = Infinity;
  for (const { s: middle, side, kind, level } of formsOf(s).rivers) {
    const away = Math.abs(s - middle);
    if (away >= near || away > SWING.end + 30) continue;
    near = away;
    out.y = level;
    // One that crosses is heard at its ford, and the other one goes along with the listener.
    out.s = kind === 'across' ? middle : clamp(s + 6, middle - SWING.end + 20, middle + SWING.end - 20);
    out.d = kind === 'across' ? 0 : swingOf(out.s - middle) * side;
  }
  return near < Infinity;
}

/** The lakes of the round that a place lies in. */
export const lakesNear = (s: number): readonly { s: number; side: 1 | -1 }[] => formsOf(s).lakes;

/** The water that a camera looks at: the height of the nearest one ahead, as a plane for its mirror. */
export function mirrorAt(s: number): number {
  const { rivers, lakes, scarp, lagoon } = formsOf(s);
  let [level, near] = [climbAt(lagoon) + MARSH_WATER, Math.max(lagoon - 230 - s, 0)];
  const ask = (from: number, to: number, height: number) => {
    const ahead = s > to ? Infinity : Math.max(from - s, 0);
    if (ahead < near || ahead === 0) [near, level] = [ahead, height];
  };
  if (s > lagoon + 230) near = Infinity;
  for (const river of rivers) ask(river.s - (river.kind === 'across' ? 12 : 80), river.s + (river.kind === 'across' ? 12 : 80), river.level);
  for (const lake of lakes) ask(lake.s - lake.long, lake.s + lake.long * 0.8, lake.level);
  ask(scarp.s - 70, scarp.s + 50, scarp.top - SCARP.deep);
  return level;
}

// ---- what stands there

/** Metres over the edge of the high land, or less than 0. */
const dropAt = ({ scarp }: Forms, s: number, d: number): number => (Math.abs(s - scarp.s) < 250 ? overEdge(scarp, s, d * scarp.side, sharesAt(s, shares)[1]) : -Infinity);

/** True where rock is bare: nothing grows there. */
export function isBare(s: number, d: number): boolean {
  const forms = formsOf(s);
  const [river] = forms.rivers;
  const u = d * river.side;
  const into = u > 9 && Math.abs(s - river.s) < 130 ? intoBluff(river, s, u) : -Infinity;
  if (into > -2 && into < BLUFF.steep + 3.2) return true;
  const over = dropAt(forms, s, d);
  return over > -2.6 && over < 34;
}

/** True on the open water beside the dam: only a few low plants stand there. */
export const isLagoon = (s: number, d: number): boolean => Math.abs(s - formsOf(s).lagoon) < LAGOON.long && lagoonAt(formsOf(s).lagoon, s, d) > 0.12;

/** True where an animal can stand and run away from the way: no water, no rock and no edge. */
export function isFirm(s: number, d: number): boolean {
  for (let out = 0; out <= 32; out += 4) {
    const beside = d + Math.sign(d) * out;
    if (isBare(s, beside) || waterBeside(s, beside) > shapeLand(s, beside, openLand(s, beside) + climbAt(s))) return false;
  }
  return true;
}

/** True where no tree stands, so that a river, a wall, a lake or a valley is seen from the way. */
export function isView(s: number, d: number): boolean {
  const forms = formsOf(s);
  const { rivers: [river], lakes, scarp } = forms;
  const u = d * river.side;
  if (Math.abs(d) < 40 && isNear(river, s, d) && Math.abs(streamAt(river, s, d).across) < 9) return true;
  if (u > 3 && s > river.s - 105 && s < river.s + 40 && intoBluff(river, s, u) < 2) return true;
  if (d * scarp.side > 5 && Math.abs(s - scarp.s) < 85 && dropAt(forms, s, d) < 0) return true;
  return lakes.some((lake) => d * lake.side > 2 && Math.abs(s - lake.s) < lake.long * 0.95 && lakeEdge(lake, s, d * lake.side) < (d * lake.side < 30 ? 2.08 : 1.08));
}

/** A piece of rock wall that covers the bluff or the edge of the high land: where its foot is, and which way its face looks: along the way and to the side. */
export interface FacePiece { id: ObjectId; s: number; d: number; ahead: number; side: number; level: number }
const FACE_STEP = 9;
export function facesBetween(from: number, to: number): FacePiece[] {
  const pieces: FacePiece[] = [];
  const [river] = formsOf(from).rivers;
  const { side, level } = river;
  const pool = poolS(river);
  const put = (s: number, u: number, ahead: number, across: number) => { if (s >= from && s < to) pieces.push({ id: 'moss-wall', s, d: u * side, ahead, side: across * side, level }); };
  // From the pool to both sides, each step as long along the wall as the one before: where the wall turns aside, the pieces would leave gaps.
  for (const way of [-1, 1]) for (let s = pool + way * 2 * FACE_STEP, u = 12; u < 95;) {
    u = 12;
    while (u < 95 && intoBluff(river, s, u) < 0) u += 0.25;
    const slope = (s - river.s - BLUFF.middle) / BLUFF.long;
    const bend = (2 * slope * (slope < 0 ? 24 : 34)) / BLUFF.long;
    const long = Math.hypot(1, bend);
    if (u < 95) put(s, u + 2.2, bend / long, -1 / long);
    s += (way * FACE_STEP) / long;
  }
  for (const turn of [-1.15, -0.4, 0.35, 1.1]) put(pool + Math.sin(turn) * (BLUFF.pool + 2.2), BLUFF.poolAt + Math.cos(turn) * (BLUFF.pool + 2.2), -Math.sin(turn), -Math.cos(turn));
  pieces.push(...edgeFaces(from, to));
  return pieces;
}

/** The rock of the edge of the high land: its face looks into the valley. Where the valley ends the edge runs away to the side, and one steep face of several pieces stands there. */
const EDGE = { step: 11, high: 13.8, row: 11, most: 300, steep: 1.3, tiers: 6 };
const edges = remembered<FacePiece[]>();
function edgeFaces(from: number, to: number): FacePiece[] {
  const { scarp } = formsOf(from);
  let pieces = edges.get(scarp.s);
  if (!pieces) {
    pieces = [];
    for (const way of [1, -1]) walkEdge(scarp, way, pieces);
    edges.set(scarp.s, pieces);
  }
  return pieces.filter(({ s }) => s >= from && s < to);
}
/** Goes along the edge from its middle, forwards or back, and stands a column of rock after each step of its own length: along the way gaps would open where it turns aside. */
function walkEdge(scarp: Forms['scarp'], way: number, pieces: FacePiece[]): void {
  const lineAt = (s: number) => -overEdge(scarp, s, 0, sharesAt(s, shares)[1]);
  let [walked, u] = [way > 0 ? 0 : -EDGE.step, lineAt(scarp.s)];
  for (let away = 0; away < 200 && u < EDGE.most; away += 0.25) {
    const s = scarp.s + away * way;
    const next = lineAt(s + 0.25 * way);
    const long = Math.hypot(0.25, next - u);
    for (; walked <= long; walked += EDGE.step) if (walked >= 0) standColumn(scarp, s + (0.25 * way * walked) / long, u + ((next - u) * walked) / long, pieces);
    walked -= long;
    u = next;
  }
}
function standColumn(scarp: Forms['scarp'], s: number, u: number, pieces: FacePiece[]): void {
  const overAt = (at: number, beside: number) => overEdge(scarp, at, beside, sharesAt(at, shares)[1]);
  const bend = (overAt(s - 5, 0) - overAt(s + 5, 0)) / 10;
  const steep = Math.hypot(1, bend);
  const [ahead, side] = [-bend / steep, 1 / steep];
  const landAt = (out: number) => {
    const [at, d] = [s + ahead * out, (u + side * out) * scarp.side];
    return shapeLand(at, d, openLand(at, d) + climbAt(at));
  };
  const top = landAt(-1);
  let out = 2.4;
  for (let tier = 0; tier < (steep > EDGE.steep ? EDGE.tiers : 1); tier++) {
    const head = top - tier * EDGE.row;
    // Each lower piece stands where the land has come down to it, and none is all under the ground.
    while (tier > 0 && out < 40 && landAt(out - 2.4) > head) out += 0.5;
    if (tier > 0 && landAt(out + 6) > head - 1) break;
    // The joints of two rows never meet, and no two pieces stand alike: or one sees the same stone again and again.
    const [own, turn] = steep > EDGE.steep ? [noise(s / 3 + tier * 7, u / 3, SEED + 12) * 5, noise(s / 3, u / 3 + tier * 7, SEED + 13) * 0.2] : [0, 0];
    const [aside, deep] = [((tier % 2) * EDGE.step) / 2 + own * 0.5, out + Math.abs(own) * 0.35];
    pieces.push({
      id: 'gold-wall', s: s + ahead * deep - side * aside, d: (u + side * deep + ahead * aside) * scarp.side,
      ahead: ahead * Math.cos(turn) - side * Math.sin(turn), side: (side * Math.cos(turn) + ahead * Math.sin(turn)) * scarp.side, level: head - EDGE.high + own * 0.3,
    });
  }
}

/** The falling water of the round: the middle of its foot, its two heights, and which way it looks. */
export interface Fall { s: number; d: number; foot: number; top: number; ahead: number; side: number }
const FALL_TURN = 0.62;
const falls = remembered<Fall>();
export function fallOf(s: number): Fall {
  const [river] = formsOf(s).rivers;
  let fall = falls.get(river.s);
  if (!fall) {
    const [n, c, out] = [Math.sin(FALL_TURN), Math.cos(FALL_TURN), BLUFF.pool - 1.3];
    fall = { s: poolS(river) + n * out, d: (BLUFF.poolAt + c * out) * river.side, foot: river.level, top: river.level + BLUFF.rise + 0.7, ahead: -n, side: -c * river.side };
    falls.set(river.s, fall);
  }
  return fall;
}
