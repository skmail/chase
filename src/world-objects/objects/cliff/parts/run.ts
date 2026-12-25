/**
 * The rock of a piece that joins everything. Its two ends follow a rule that both neighbours know: the height there, the kind
 * of rock with its layers, and the number of the seam. The inside is free, and comes back to the rule in the last part before an end.
 */
import { opened } from "./form.ts";
import { chance, clamp, cloud, mix, remembered, step } from "./noise.ts";
import { axesOf, LOOSE, Mass, type Kind, type Rock, type RockSettings } from "./rock.ts";

export interface End {
  /** In metres. At 0 the rock runs out into the ground. */
  height: number;
  seam: number;
}
export interface RunSettings extends RockSettings {
  left: End;
  right: End;
  /** From one height to the other in one step, or evenly. */
  atOnce: boolean;
  way: "none" | "path" | "steps";
  wayWide: number;
  /** It goes up to the left. */
  wayLeft: boolean;
  /** Width of a bed that falling water cut, or 0. */
  channel: number;
  /** A face on the back too, so it stands as a ridge. */
  isRidge: boolean;
  /** How much of the top has ground on it. */
  cover: number;
  /** The whole bend in radians. */
  angle: number;
}
/** What the mesh, the ground on top and the colours want to know about a piece. */
export interface Run {
  /** Height of the upper back edge. */
  crest(s: number): number;
  /** How far the flat back lies behind z = 0. */
  back(s: number): number;
  /** Where the ground on top begins at the back and ends at the front. */
  ground(s: number): readonly [from: number, to: number];
  /** Low swells of the ground on top. */
  swell(s: number, z: number): number;
  /** 1 where the top is too steep for ground. */
  steep(s: number): number;
  /** How far the last points before an end are free: 0 on it. */
  free(s: number): number;
  /** Nothing of the rock is higher. */
  top: number;
  settings: RunSettings;
}
export type RunRock = Rock & { run: Run };

/** Every end has these, whatever the piece itself has. */
const AT_END: Record<Kind, { lean: number; broken: number; cracks: number; undercut: number }> = {
  sandstone: { lean: -0.09, broken: 0.75, cracks: 0.1, undercut: 0.12 },
  "red sandstone": { lean: -0.07, broken: 0.75, cracks: 0.1, undercut: 0.1 },
  granite: { lean: -0.13, broken: 0.8, cracks: 0.3, undercut: 0 },
  basalt: { lean: -0.22, broken: 0.75, cracks: 0, undercut: 0 },
  chalk: { lean: -0.05, broken: 0.6, cracks: 0.15, undercut: 0.2 },
  limestone: { lean: -0.08, broken: 0.65, cracks: 0.2, undercut: 0.1 },
  slate: { lean: -0.12, broken: 0.75, cracks: 0.1, undercut: 0.05 },
  lava: { lean: -0.16, broken: 0.85, cracks: 0.35, undercut: 0 },
  ice: { lean: -0.03, broken: 0.7, cracks: 0.6, undercut: 0.1 },
};
/** The layers of every piece are the same ones. */
const BEDS = 77;
/** How far before an end the piece begins to follow the rule. */
export const bandOf = (length: number) => Math.min(1.7, length * 0.24);
/** The rock lies so far under the ground on top of it. */
const UNDER = 0.06;

type Line = (s: number, y: number) => number;
/** The own rock of a piece, or the one of a seam, which begins at s = 0. */
interface Side {
  mass: Mass;
  face: Line;
  rear: Line;
  seed: number;
  scree: number;
}

/** z of the face without what was cut into it. */
function faceOf(f: RunSettings, seed: number, reach: number): Line {
  const { height, uneven, depth } = f;
  const wave = Math.min(1, depth / 3, height / 3);
  const steps = Math.min(f.ledgeDepth, (depth * 0.45) / Math.max(f.ledges, 1));
  const ledges = Array.from({ length: f.ledges }, (_, i) => ({ at: (height * (i + 1 + 0.22 * chance(i, 1, 0, 5))) / (f.ledges + 1), seed: seed + i * 91 }));
  const gullies = Array.from({ length: f.gullies }, (_, i) => ({ at: ((i + 0.5 + 0.28 * chance(i, 2, 0, seed)) / f.gullies - 0.5) * f.length * 0.7, wide: (0.75 + 0.3 * chance(i, 3, 0, seed)) * Math.min(height, 6) }));
  return remembered((s, y) => {
    let z = uneven * wave * (0.75 * cloud(s, y * 0.55, 3, 4.2, seed) + 0.3 * cloud(s, y * 0.8, 9, 1.7, seed));
    z += f.lean * (y - height * 0.3) - f.undercut * Math.min(1.5, height * 0.24, depth * 0.4) * Math.exp(-((y / (height * 0.2 + 0.2)) ** 2));
    for (const ledge of ledges) {
      const edge = ledge.at + 0.3 * wave * cloud(s, 0, 5, 3.4, ledge.seed);
      if (y > edge - 0.1) z -= steps * step(edge - 0.1, edge + 0.1, y) * clamp(0.85 + 0.6 * cloud(s, 0, 8, 2.8, ledge.seed), 0.25, 1.2);
    }
    for (const { at, wide } of gullies) {
      const half = Math.max((wide * (0.55 + (0.75 * y) / height)) / 4, 0.3);
      z -= Math.min(depth * 0.42, 2.2) * (0.35 + (0.65 * y) / height) * Math.max(1 - Math.abs(s - at - 0.35 * cloud(at, y, 0, 1.6, seed)) / half, 0);
    }
    return z;
  }, reach);
}

/** A path or steps in the rock, from the foot at one end to the top at the other one. */
interface Way {
  level(s: number): number;
  /** How far the rock over it stands back. */
  cut(s: number, y: number): number;
  /** 1 at its floor. */
  near(s: number, y: number, z: number, face: number): number;
}
function wayOf(r: RunSettings, crest: (s: number) => number): Way | null {
  const [side, room] = [r.wayLeft ? -1 : 1, r.length / 2 - bandOf(r.length) - 0.3];
  const goal = crest(side * room);
  const wide = Math.min(r.wayWide, r.depth - 0.9);
  if (r.way === "none" || goal < 0.6 || wide < 0.4 || room < 0.8) return null;
  const count = Math.max(Math.round(goal / 0.28), 2);
  const level = (s: number) => {
    const share = clamp((side * s + room) / (2 * room));
    return goal * (r.way === "steps" ? Math.ceil(share * count - 1e-6) / count : share);
  };
  const begun = (s: number) => step(-room - 0.6, -room, side * s) * step(room + 0.7, room + 0.1, side * s);
  return {
    level,
    cut: (s, y) => wide * step(0, 0.05, y - level(s)) * begun(s),
    near: (s, y, z, face) => begun(s) * step(0.6, 0.36, Math.abs(y - level(s))) * step(face - wide - 0.3, face - wide - 0.05, z),
  };
}

/** Bed of a waterfall: round, and smooth in its middle. */
interface Channel {
  cut(s: number, y: number): number;
  /** How much lower the top is there. */
  drop(s: number, z: number): number;
  near(s: number, y: number): number;
}
function channelOf(r: RunSettings, seed: number, back: number): Channel | null {
  const half = Math.min(r.channel, r.length * 0.4) / 2;
  if (half < 0.15) return null;
  const deep = Math.min(r.depth * 0.36, 1.3, half * 1.3);
  const off = (s: number, y: number) => Math.abs(s - 0.3 * half * cloud(0, y, 0, 1.9, seed)) / half;
  return {
    cut: (s, y) => deep * step(1.3, 0.35, off(s, y)),
    drop: (s, z) => Math.min(0.5, half * 0.6) * step(1.25, 0.4, off(s, r.height)) * step(0.05, 0.9, z + back),
    near: (s, y) => 0.75 * step(1.25, 0.75, off(s, y)),
  };
}

/** The back runs straight on from both neighbours, also round a corner: the two lines meet behind its middle. */
export function backOf({ depth, length, angle, isRidge }: RunSettings): (s: number) => number {
  if (isRidge) return () => depth + 1.3;
  if (Math.abs(angle) < 0.01) return () => depth;
  const radius = length / Math.abs(angle);
  const far = angle > 0 ? radius - depth : radius + depth;
  return (s) => {
    const line = far / Math.max(Math.cos((length / 2 - Math.min(Math.abs(s), length / 2)) / radius), 0.7);
    return angle > 0 ? Math.max(radius - line, depth * 0.35) : line - radius;
  };
}

function crestOf({ left, right, length, atOnce }: RunSettings): Record<"crest" | "sink" | "steep", (s: number) => number> {
  const crest = (s: number) => {
    const share = clamp(s / length + 0.5);
    return mix(left.height, right.height, atOnce ? step(0.4, 0.6, share) : share);
  };
  /** Where it runs out, the rock goes under the ground before the end. */
  const sink = (s: number) => (left.height > 0 ? 0 : step(1.6, 0.1, s + length / 2)) * 0.2 + (right.height > 0 ? 0 : step(1.6, 0.1, length / 2 - s)) * 0.2;
  // Nothing grows on the side of a high step, so the rock comes through the ground there.
  const steep = (s: number) => (atOnce ? step(0.7, 1.3, Math.abs(crest(s + 0.1) - crest(s - 0.1)) / 0.2) : 0);
  return { crest, sink, steep };
}

/** The rock of the piece itself, and of its ends. */
function sidesOf(r: RunSettings, seed: number, crest: (s: number) => number): { own: Side; ends: readonly [Side | null, Side | null] } {
  const axes = axesOf(r);
  const reach = Math.max(r.length, r.height, r.depth) + 1;
  const sideOf = (f: RunSettings, from: number, own: number): Side => {
    const [face, rear] = [faceOf(f, own, reach), faceOf(f, own + 517, reach)];
    const [way, channel] = from === 0 ? [wayOf(f, crest), channelOf(f, own, f.depth)] : [null, null];
    const at: Line = (s, y) => face(s, y) - (way?.cut(s, y) ?? 0) - (channel?.cut(s, y) ?? 0);
    const bump = r.uneven === 0 && from === 0 ? 0 : Math.min(f.height * 0.09, 0.4) * mix(0.4, 1, f.uneven);
    // Blocks reach over the end, so an end does not even know that the top goes up or down behind it.
    const top = remembered((s, z) => (from === 0 ? crest(s) : f.height) + bump * (0.25 + cloud(s, 21, z, 2.3, own)), reach);
    const round = 0.1 + f.worn * 0.55;
    const form = (s: number, y: number, z: number) => {
      let value = z - at(s, y);
      if (f.isRidge) value = Math.max(value, -z - f.depth - rear(s, y));
      const over = y - top(s, z) + (channel?.drop(s, z) ?? 0);
      const near = Math.max(round - Math.abs(value - over), 0) / round;
      return Math.max(value, over) + near * near * round * 0.25;
    };
    const calm = way || channel ? (s: number, y: number, z: number) => Math.max(way?.near(s, y, z, face(s, y)) ?? 0, channel?.near(s, y) ?? 0) : undefined;
    return { mass: new Mass(f, axes, own, BEDS, { form, calm }), face: at, rear, seed: own, scree: f.scree };
  };
  const endOf = ({ height, seam }: End, from: number): Side | null => {
    if (height <= 0) return null;
    // A ridge has two faces and must not get too thin at its top.
    const atEnd = r.isRidge ? { ...AT_END[r.kind], lean: -0.03, broken: 0.5 } : AT_END[r.kind];
    const rule: RunSettings = {
      ...r, ...atEnd, height, uneven: 0.5, ledges: height > 3 && !r.isRidge ? 1 : 0, ledgeDepth: 0.45, gullies: 0, worn: 0.35, scree: Math.min(height * 0.1, 0.32),
    };
    return sideOf(rule, from, 4242 + seam * 7919);
  };
  return { own: sideOf(r, 0, seed), ends: [endOf(r.left, -r.length / 2), endOf(r.right, r.length / 2)] };
}

type Blend = (s: number, of: (side: Side, at: number) => number) => number;
function blendOf(r: RunSettings, seed: number, crest: (s: number) => number): Blend {
  const { own, ends } = sidesOf(r, seed, crest);
  const band = bandOf(r.length);
  return (s, of) => {
    const side = ends[s < 0 ? 0 : 1];
    const from = r.length / 2 - Math.abs(s);
    if (!side || from >= band) return of(own, s);
    const end = of(side, s - Math.sign(s) * (r.length / 2));
    const share = step(0.02, 1, from / band);
    return share <= 0 ? end : mix(end, of(own, s), share);
  };
}

/** Remembers a slow function from the nearer end, so an end itself is exact. */
function fromEnds(half: number, reach: number, of: Line): Line {
  const [left, right] = [remembered((from, z) => of(from - half, z), reach), remembered((from, z) => of(from + half, z), reach)];
  return (s, z) => (s < 0 ? left(s + half, z) : right(s - half, z));
}

/** The slope of loose stones at the foot. */
function heapOf(r: RunSettings, blend: Blend, rough: Rock["rough"], crest: (s: number) => number): (s: number, z: number) => number {
  const [half, way] = [r.length / 2, wayOf(r, crest)];
  /** 0 on both ends, 1 where the piece is free. */
  const free = (s: number) => step(half - 0.2, half - bandOf(r.length), Math.abs(s));
  /** Where it runs out, the stones lie flat before the rock goes up, however steep it is. */
  const begun = (s: number) => (r.left.height > 0 ? 1 : step(0, 0.4, s + half)) * (r.right.height > 0 ? 1 : step(0, 0.4, half - s));
  return fromEnds(half, Math.max(r.length, r.depth) + 2, (s, z) => {
    const heap = blend(s, ({ scree, seed }, at) => scree * (0.62 + 0.42 * cloud(at, 1, z * 0.4, 2.6, 31 + seed) + 0.2 * cloud(at, 2, z, 1.1, 32 + seed)));
    const away = Math.max(rough(s, 0.1, z), -0.8);
    let height = heap - away * LOOSE + 0.05 * blend(s, ({ seed }, at) => cloud(at, 3, z, 0.55, 33 + seed));
    if (r.opening !== "none") height -= 1.6 * Math.max(r.scree, 0.3) * step(0.9, -0.2, opened(r, s, 0, Math.min(z, 0))) * free(s);
    // The way begins on free ground.
    if (way) height -= step(1.5, 0.4, way.level(s)) * Math.max(r.scree, 0.3) * free(s);
    return Math.min(height, crest(s) * begun(s) - 0.08);
  });
}

/** Where the ground on top begins and ends. */
function groundOf(r: RunSettings, blend: Blend, { crest, back }: Pick<Run, "crest" | "back">): Run["ground"] {
  const channel = channelOf(r, 0, r.depth);
  return (s) => {
    const cover = mix(0.12, 1, mix(0.75, r.cover, step(0.02, 1, (r.length / 2 - Math.abs(s)) / bandOf(r.length))));
    const high = crest(s) * 0.97;
    const front = blend(s, ({ face }, at) => face(at, high));
    const wave = blend(s, ({ seed }, at) => 0.35 * cloud(at, 7, 0, 1.3, seed) + 0.15 * cloud(at, 7, 0, 0.5, seed));
    if (r.isRidge) {
      const rear = -r.depth - blend(s, ({ rear: at }, along) => at(along, high));
      const [middle, half] = [(front + rear) / 2, Math.max((front - rear) / 2 - 0.3, 0.2) * cover];
      return [middle - half * (1 - 0.25 * wave), middle + half * (1 + 0.25 * wave)];
    }
    const from = -back(s);
    const free = mix(clamp((front - from - 0.35) * cover + wave * Math.min(1, cover * 2), 0.35, Math.max(front - from - 0.25, 0.36)), 0.35, channel?.near(s, r.height) ?? 0);
    return [from, from + free];
  };
}

export function createRun(r: RunSettings, seed: number): RunRock {
  const { crest, sink, steep } = crestOf(r);
  const back = backOf(r);
  const blend = blendOf(r, seed, crest);
  const measured = groundOf(r, blend, { crest, back });
  // Asked for every point of the rock, so it is remembered.
  const half = r.length / 2;
  const [start, end] = [fromEnds(half, half + 1, (s) => measured(s)[0]), fromEnds(half, half + 1, (s) => measured(s)[1])];
  // The straight back has a corner in its middle, which must stay sharp.
  const ground: Run["ground"] = (s) => [r.isRidge ? start(s, 0) : -back(s), end(s, 0)];
  const drop = channelOf(r, seed, r.depth);
  /** Under the ground the rock is flat. Before its edge the first stones come through. */
  const topped = (s: number, y: number, z: number, value: number) => {
    const high = crest(s) - sink(s);
    const [from, to] = ground(s);
    const lower = drop?.drop(s, z) ?? 0;
    const free = Math.max(z - (to - 0.8), r.isRidge ? from + 0.8 - z : 0, 0);
    const lid = y - (high - UNDER + 0.4 * steep(s)) - 0.6 * free - (lower > 0 ? 0.05 : 0);
    const shelf = Math.max(y - (high - UNDER - 0.05 - lower), z - to - 0.04, high - 0.5 - y, r.isRidge ? from - 0.04 - z : -1);
    // A ridge is whole in its middle, however the blocks of its two faces lie.
    const core = r.isRidge ? Math.max(Math.abs(z + r.depth / 2) - 0.3, y - (high - 0.35)) : 9;
    return Math.min(Math.max(value, lid), shelf, core);
  };
  const cut = (s: number, y: number, z: number, value: number) => (r.opening === "none" ? value : Math.max(value, -opened(r, s, y, z)));
  const rough: Rock["rough"] = (s, y, z) => cut(s, y, z, topped(s, y, z, blend(s, ({ mass }, at) => mass.form(at, y, z))));
  const slopeAt = heapOf(r, blend, rough, crest);
  const loose: Rock["loose"] = (s, y, z) => (y - slopeAt(s, z)) * 0.82;
  const size = r.kind === "basalt" ? r.block : r.block * 2.4;
  return {
    settings: r,
    across: axesOf(r)[1],
    rough,
    loose,
    ground: (s, z) => Math.max(slopeAt(s, z), 0),
    reach: Math.min(size * r.broken * 0.55, 1.6) + 0.55 * r.strong + 0.55 + (r.kind === "basalt" ? r.broken * 0.4 * r.layer : 0),
    front: (Math.max(r.scree, 0.35) * 1.25) / LOOSE + 0.4,
    solid: (s, y, z) => Math.min(cut(s, y, z, topped(s, y, z, blend(s, ({ mass }, at) => mass.at(at, y, z)))), loose(s, y, z)),
    run: {
      crest, steep, back, ground, settings: r,
      swell: (s, z) => blend(s, ({ seed: own }, at) => 0.05 * (0.5 + 0.5 * cloud(at, 11, z, 1.7, own))),
      free: (s) => step(0, 1.2, half - Math.abs(s)),
      top: r.height + 0.75,
    },
  };
}
