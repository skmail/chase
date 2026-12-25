/** From the settings to the numbers of the rock, its bend, and the grid that its mesh is made in. */
import * as MATHS from "../../../maths/index.ts";
import type { Settings as P } from "../generator.ts";
import type { Grid } from "./mesher.ts";
import { clamp } from "./noise.ts";
import { createRock, type Kind, type Rock } from "./rock.ts";
import { backOf, bandOf, createRun, type RunRock, type RunSettings } from "./run.ts";
import type { Bent } from "./skin.ts";


export const COLORS: Record<Kind, readonly [face: string, top: string]> = {
  sandstone: ["#b6a184", "#b8a98f"],
  granite: ["#98938d", "#a09c93"],
  basalt: ["#5f5e5e", "#75736d"],
  chalk: ["#ddd9cc", "#d2cdbb"],
  slate: ["#666a70", "#7b7d7c"],
  "red sandstone": ["#b0765a", "#b98f72"],
  limestone: ["#b3aea2", "#b2ada0"],
  lava: ["#5a5350", "#68605b"],
  ice: ["#b4cfd9", "#dfe7ea"],
};
export const tinted = (base: string, tint: string) => `#${new MATHS.Color(base).multiply(new MATHS.Color(tint)).getHexString()}`;

/** Not more gullies than there is room for side by side, and not more ledges than there is height for. */
const roomFor = (p: P, height: number) => ({ gullies: Math.min(p.gullies, Math.floor(p.length / 1.5)), ledges: Math.min(p.ledges, Math.max(Math.round(height / 0.9), 1)), ledgeDepth: Math.min(p.ledgeDepth, height * 0.8) });

/** An opening needs a pillar on each side and a roof. */
const hasRoom = ({ form, length, opening }: P, height: number) => height >= 1.2 && length >= 4 && !(form === "free on all sides" && (opening === "cave" || length < 5));

/** The rock from the settings, each kept inside what the others leave it. */
export function rockOf(p: P, seed: number, decay: number): Rock {
  const stack = p.form === "free on all sides";
  const joins = p.joins && !stack;
  const length = p.length;
  // Higher than that, it would be a needle that breaks to pieces.
  const height = Math.min(p.height, length * 2.6, stack ? p.depth * 5 : Infinity);
  const bent = Math.abs(p.bend) * (Math.PI / 180);
  const depth = bent > 0 && !stack ? Math.min(p.depth, ((p.bend > 0 ? 0.66 : 1.8) * length) / bent) : p.depth;
  const openingWidth = Math.min(p.openingWidth, length * (joins || stack ? 0.45 : 0.6));
  const room = length / 2 - openingWidth / 2 - (joins ? Math.min(1.7, length * 0.24) : length * 0.12);
  const scree = p.scree * Math.min(height * 0.42, length * 0.25);
  const { gullies, ledges, ledgeDepth } = roomFor(p, height);
  const up = Math.tan((p.lean * Math.PI) / 180);
  return createRock({
    length, height, depth, stack, joins,
    lean: clamp(up, (-0.5 * depth) / height, (0.45 * depth) / height),
    undercut: p.undercut, uneven: p.uneven, gullies: stack ? 0 : gullies, ledges: stack ? 0 : ledges, ledgeDepth,
    opening: hasRoom(p, height) ? p.opening : "none",
    openingWidth, openingHeight: Math.min(p.openingHeight, height * 0.78), openingAt: p.openingAt * Math.max(room, 0),
    worn: p.worn, kind: p.rock, layer: Math.min(p.layers, height * 0.6, length * 0.4), block: Math.min(p.blocks, height * 0.7, length * 0.4, depth * 0.9), strong: p.strong,
    tilt: (p.tilt * Math.PI) / 180, broken: p.broken, cracks: clamp(p.cracks + decay * 0.35), scree,
    foot: Math.min(0.3, Math.max(length, height) * 0.08),
  }, seed);
}

function bentRun(angle: number, length: number, depth: number): Bent {
  if (Math.abs(angle) < 0.01) return { point: (s, y, z) => new MATHS.Vector3(s, y, z + depth / 2), turn: () => 0 };
  const radius = length / angle;
  const ahead = depth / 2 - radius * Math.cos(angle / 2);
  return { point: (s, y, z) => new MATHS.Vector3((radius + z) * Math.sin(s / radius), y, (radius + z) * Math.cos(s / radius) + ahead), turn: (s) => s / radius };
}

/**
 * How far a joining piece really turns, in radians. A short deep piece cannot go round a sharp corner, and round a long outer corner the two
 * straight lines of the back would meet in front of the face. Such a piece turns less than it is asked to, and never more than 90 degrees.
 */
export function turnOf({ bend, length, depth }: Pick<P, "bend" | "length" | "depth">): number {
  const wanted = (Math.abs(bend) * Math.PI) / 180;
  const fits = (angle: number) => {
    const sharp = 1 / Math.cos(angle / 2) - 1;
    // A long piece that turns far would stand beside its own middle: two shorter ones make the same corner.
    if (angle > Math.min(1.575, length * 0.5) || (length / Math.max(angle, 0.01)) * (1 - Math.cos(angle / 2)) > 2.6) return false;
    return length >= depth * angle * 1.7 && (bend < 0 || length * sharp <= angle * depth * (sharp + 0.62));
  };
  if (fits(wanted)) return Math.sign(bend) * wanted;
  let [low, high] = [0, wanted];
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return Math.sign(bend) * low;
}

/** A piece that joins everything, from the settings. */
export function runOf(p: P, seed: number, decay: number): RunRock {
  const { length } = p;
  const angle = turnOf(p);
  const radius = Math.abs(angle) < 0.01 ? Infinity : length / Math.abs(angle);
  const depth = Math.min(p.depth, radius * (angle > 0 ? 0.85 : 1));
  const height = Math.max(p.leftHeight, p.rightHeight, 0.5);
  const isRidge = p.form === "with two faces";
  const openingWidth = Math.min(p.openingWidth, length * 0.45);
  // What is over an opening has to hold.
  const least = p.riseAtOnce ? Math.min(p.leftHeight, p.rightHeight) : (p.leftHeight + p.rightHeight) / 2 - Math.abs(p.leftHeight - p.rightHeight) * 0.3;
  const openingHeight = Math.min(p.openingHeight, least * 0.78);
  const settings: RunSettings = {
    length, height, depth, stack: false, joins: true,
    lean: clamp(Math.tan((p.lean * Math.PI) / 180), (-0.45 * depth) / height, (0.4 * depth) / height),
    undercut: p.undercut, uneven: p.uneven, ...roomFor(p, height),
    opening: openingHeight < 0.8 || p.channel > 0 ? "none" : p.opening, openingWidth, openingHeight,
    openingAt: p.openingAt * Math.max(length / 2 - openingWidth / 2 - bandOf(length), 0),
    worn: p.worn, kind: p.rock, layer: p.layers, block: p.blocks, strong: p.strong, tilt: (p.tilt * Math.PI) / 180, broken: p.broken,
    cracks: clamp(p.cracks + decay * 0.35), scree: Math.max(p.scree * Math.min(height * 0.42, length * 0.25), 0.18), foot: 0.3,
    left: { height: p.leftHeight, seam: p.leftSeam }, right: { height: p.rightHeight, seam: p.rightSeam }, atOnce: p.riseAtOnce,
    way: p.channel > 0 ? "none" : p.way, wayWide: p.wayWidth, wayLeft: p.wayLeft, channel: p.channel, isRidge, cover: p.cover, angle,
  };
  return createRun(settings, seed);
}

/** Every piece has the same rows of points up and across, counted from the same place, so the points of two ends are the same ones. */
const CELL = 0.13;
function gridOfRun({ settings: r, run, front }: RunRock, detail: number): Grid {
  const coarse = 1 / Math.max(detail, 0.3) ** 0.75;
  const isUpright = r.kind === "basalt" && Math.abs(r.tilt) < 0.1;
  const deep = isUpright ? Math.min(CELL, r.block * 0.11) * coarse : CELL * coarse;
  const [high, wide] = [isUpright ? CELL * 1.6 * coarse : CELL * coarse, isUpright ? deep : clamp(Math.sqrt((r.length * r.height) / 6000), CELL, 0.2) * coarse];
  const over = Math.max(r.lean, 0) * r.height * 0.8;
  const most = run.settings.angle < 0 ? (r.length / Math.abs(run.settings.angle)) * 0.9 : Infinity;
  const ahead = Math.min(1.2 + over + Math.max(front - 0.4, 0) + r.uneven * 0.5, most);
  const behind = backOf(run.settings)(0);
  const lowest = -r.depth - 1.5 * deep - Math.max(Math.ceil((behind - r.depth) / deep), 0) * deep;
  const foot = -r.foot - high * 1.5;
  return {
    cell: [wide, high, deep],
    low: [-r.length / 2, foot, lowest],
    high: [r.length / 2, foot + Math.ceil((run.top + high * 1.5 - foot) / high) * high, lowest + Math.ceil((ahead - lowest) / deep) * deep],
  };
}

/** A straight cliff, or one round a corner: the face keeps its length. */
export function bentBy(p: P, rock: Rock): Bent {
  const { length, depth, stack } = rock.settings;
  // A joining piece stands by its ends: the line between them lies half its depth in front of the origin, whatever the bend is.
  if (rock.run) return bentRun(rock.run.settings.angle, length, depth);
  const angle = stack ? 0 : (p.bend * Math.PI) / 180;
  if (Math.abs(angle) < 0.01) return { point: (s, y, z) => new MATHS.Vector3(s, y, z + depth / 2), turn: () => 0 };
  const radius = length / angle;
  // The middle of the piece, so that it stands on the origin.
  const middle = (Math.abs(radius) * (1 - Math.cos(angle / 2)) * Math.sign(angle)) / 2 + depth / 2;
  return {
    point: (s, y, z) => new MATHS.Vector3((radius + z) * Math.sin(s / radius), y, (radius + z) * Math.cos(s / radius) - radius + middle),
    turn: (s) => s / radius,
  };
}

export function gridOf(rock: Rock, p: P, detail: number): Grid {
  if (rock.run) return gridOfRun(rock as RunRock, detail);
  const { settings: r } = rock;
  const area = r.length * (r.height * 1.35 + r.depth) + r.height * r.depth;
  const fine = clamp(Math.sqrt(area / 8000), 0.07, 0.22) / Math.max(detail, 0.3) ** 0.75;
  const over = Math.max(Math.tan((p.lean * Math.PI) / 180), 0) * r.height * 0.8;
  // In a bend the middle of the circle is the limit.
  const most = p.bend < 0 && !r.stack ? (r.length / Math.abs((p.bend * Math.PI) / 180)) * 0.88 : Infinity;
  const front = r.stack ? Math.max(rock.front, 0.3) : Math.min(1.1 + over + Math.max(rock.front - 0.4, 0) + r.uneven * 0.5, most);
  const side = r.joins ? 0 : fine * 1.5;
  const cell = r.kind === "basalt" && Math.abs(r.tilt) < 0.1 ? [Math.min(fine, r.block * 0.11), fine * 1.7, Math.min(fine, r.block * 0.11)] as const : [fine, fine, fine] as const;
  return {
    cell,
    low: [-r.length / 2 - side, -r.foot - cell[1] * 1.5, -r.depth - fine * 1.5],
    high: [r.length / 2 + side, r.height * 1.12 + cell[1] * 1.5, front],
  };
}

