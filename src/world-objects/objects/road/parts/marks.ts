import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";
import type { Sheet } from "./ground.ts";
import { bayOf } from "./outline.ts";
import { clamp, type Flat, type Lanes, type Leg, type Plan } from "./plan-kit.ts";

export interface MarkSettings {
  lanes: number;
  middle: string;
  edgeLines: boolean;
  stopLines: boolean;
  arrows: boolean;
  lineWidth: number;
  dash: number;
  gutter: number;
  bay: number;
  fine: boolean;
  /** Colour of the road divided by the colour of the paint: the shade at the soft rim of a line. */
  rim: Tint;
}

const FULL: Tint = [1, 1, 1];

/** Paints on one road. All sizes are across the road and along it. */
class Painter {
  readonly lanes: number;
  readonly inside: number;
  /** Width of the stop lines. 0 without them. */
  readonly stop: number;
  readonly p: MarkSettings;
  private readonly sheet: Sheet;
  readonly lines: Lanes;

  constructor(sheet: Sheet, lines: Lanes, p: MarkSettings) {
    [this.sheet, this.lines, this.p] = [sheet, lines, p];
    this.lanes = Math.round(p.lanes);
    this.inside = lines.half - p.gutter - 0.12;
    this.stop = p.stopLines ? 0.35 : 0;
  }

  /** The line between lanes, counted from the left. */
  lane(count: number): number {
    return this.lines.at(count);
  }

  paint(points: Flat[], size: number): void {
    this.sheet.spot(points, this.p.fine ? Math.min(0.014, size * 0.2) : 0, FULL, this.p.rim, "paint");
  }

  bar({ at }: Leg, [a0, a1]: Flat, [b0, b1]: Flat): void {
    if (b1 - b0 > 0.02 && a1 - a0 > 0.02) this.paint([at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)], Math.min(a1 - a0, b1 - b0));
  }

  line(leg: Leg, across: number, range: Flat, width = this.p.lineWidth): void {
    this.bar(leg, [across - width / 2, across + width / 2], range);
  }

  /** A line with gaps. The gaps lie at both ends, so the next piece goes on with the same rhythm. */
  dashes(leg: Leg, across: number, [from, to]: Flat, dash: number): void {
    const count = Math.max(Math.round((to - from) / (dash * 2)), 1);
    const step = (to - from) / count;
    for (let i = 0; i < count; i++) this.line(leg, across, [from + step * (i + 0.25), from + step * (i + 0.75)]);
  }
}

/** The free stretches of the road between crossings and stop lines. */
function stretches({ from, to, zebra, whole }: Leg, stop: number): Flat[] {
  if (!zebra) return [[from + (whole ? 0 : stop + 0.15), to]];
  const gap = 0.55 + stop;
  return [...(whole ? [[from, zebra[0] - gap] as Flat] : []), [zebra[1] + gap, to]];
}

function addLanes(painter: Painter, leg: Leg): void {
  const { p, lanes, stop } = painter;
  const width = p.lineWidth;
  for (const range of stretches(leg, stop)) {
    if (range[1] - range[0] < 0.15) continue;
    for (let lane = 1; lane < lanes; lane++) {
      const across = painter.lane(lane);
      const { green } = painter.lines;
      const isMiddle = lane === Math.floor(lanes / 2);
      if (isMiddle && green > 0) {
        // Beside a green strip the middle line becomes one line along each of its kerbs.
        if (p.middle !== "none") for (const side of [-1, 1]) painter.line(leg, across + green + side * (green + 0.2), range);
      } else if (!isMiddle) painter.dashes(leg, across, range, p.dash * 0.75);
      else if (p.middle === "dashes") painter.dashes(leg, across, range, p.dash);
      else if (p.middle === "line") painter.line(leg, across, range);
      else if (p.middle === "double line") for (const side of [-1, 1]) painter.line(leg, across + side * width, range, width * 0.84);
    }
  }
}

function addEdges(painter: Painter, leg: Leg, sides: readonly number[]): void {
  const { from, to, zebra, whole } = leg;
  const ranges: Flat[] = zebra ? [...(whole ? [[from, zebra[0] - 0.3] as Flat] : []), [zebra[1] + 0.3, to]] : [[from, to]];
  for (const range of ranges) for (const side of sides) painter.line(leg, side * painter.inside, range);
}

function addZebra(painter: Painter, leg: Leg): void {
  if (!leg.zebra) return;
  const { inside } = painter;
  const wide = inside * 2 + 0.45;
  const step = wide / Math.max(Math.floor(wide / 0.95), 2);
  for (let a = -inside; a < inside - 0.1; a += step) painter.bar(leg, [a, a + Math.min(step * 0.53, 0.55)], [leg.zebra[0] + 0.08, leg.zebra[1] - 0.08]);
}

/** Where the traffic that comes from outside has its half of the road: from the middle line to the edge. */
const incoming = (painter: Painter): number => (painter.lanes > 1 ? painter.lane(Math.floor(painter.lanes / 2)) + painter.lines.green * 2 + painter.p.lineWidth * 1.6 + (painter.lines.green > 0 ? 0.2 : 0) : -painter.inside);

function addStops(painter: Painter, leg: Leg): void {
  const { stop, inside, lanes, p } = painter;
  const { from, to, zebra, whole } = leg;
  if (stop === 0) return;
  const at = zebra ? zebra[1] + 0.4 : from + 0.05;
  if ((zebra || !whole) && to - at > 0.6) painter.bar(leg, [incoming(painter), inside], [at, at + stop]);
  const other = lanes > 1 ? incoming(painter) - p.lineWidth * 3.2 - (painter.lines.green > 0 ? painter.lines.green * 2 + 0.4 : 0) : inside;
  if (zebra && whole && zebra[0] - from > 1) painter.bar(leg, [-inside, other], [zebra[0] - 0.4 - stop, zebra[0] - 0.4]);
}

function addArrows(painter: Painter, leg: Leg): void {
  const { stop, lanes } = painter;
  const { from, to, zebra, whole } = leg;
  const start = zebra ? zebra[1] + 0.9 + stop : from + stop + 0.7;
  const long = clamp(to - (whole && !zebra ? 0.4 : start) - 0.3, 0, 2.6);
  if (long < 1) return;
  for (let lane = 0; lane < lanes; lane++) {
    const across = painter.lane(lane + 0.5);
    const isIncoming = across > incoming(painter) - 0.01;
    if (!isIncoming && !whole) continue;
    const turn = isIncoming ? 1 : -1;
    const spot = (a: number, b: number) => leg.at(across + a * turn, turn * ((whole && !zebra ? 0.4 : start) + b));
    const [shaft, wing, head] = [0.09, 0.27, long * 0.42];
    painter.paint([spot(-shaft, head), spot(shaft, head), spot(shaft, long), spot(-shaft, long)], shaft * 2);
    painter.paint([spot(0, 0), spot(wing, head - 0.001), spot(-wing, head - 0.001)], 0.16);
  }
}

/** All painted lines: middle, lanes, edges, stop lines, zebra crossings and arrows. */
export function addMarks(sheet: Sheet, plan: Plan, p: MarkSettings): void {
  const { half, legs, reach, open } = plan;
  const painter = new Painter(sheet, plan.lanes, p);
  for (const leg of legs) {
    addLanes(painter, leg);
    if (p.edgeLines) addEdges(painter, leg, p.bay > 0 ? [-1] : [-1, 1]);
    addZebra(painter, leg);
    addStops(painter, leg);
    if (p.arrows) addArrows(painter, leg);
  }
  if (!p.edgeLines) return;
  const main = legs[0]!;
  if (open.right && !open.left) {
    const end = main.zebra ? main.zebra[0] - 0.3 : main.from;
    painter.line(main, -painter.inside, [-end, end]);
  }
  if (p.bay === 0) return;
  const { flat } = bayOf(reach);
  const count = Math.max(Math.round((flat * 2) / 5.4), 1);
  painter.dashes(main, half, [main.from, main.to], p.dash * 0.4);
  if (p.bay > 0.8) for (let i = 0; i <= count; i++) painter.bar(main, [half + 0.12, half + p.bay - p.gutter - 0.1], [-flat + ((flat * 2) / count) * i - p.lineWidth / 2, -flat + ((flat * 2) / count) * i + p.lineWidth / 2]);
}

export interface AgeSettings {
  patches: number;
  cracks: number;
  puddles: number;
  stains: number;
  /** Only hard ground breaks into cracks. */
  hard: boolean;
  fine: boolean;
}

/** Repairs, long cracks, oil and water. Each one has its own place, so no two pieces are the same. */
export function addAge(sheet: Sheet, spots: Spots, p: AgeSettings, rng: Rng): void {
  const { fine } = p;
  const soft = fine ? 1 : 0;
  const own = rng.fork("patches");
  for (let i = 0; i < p.patches; i++) {
    const [w, l] = [own.range(0.35, 1.1), own.range(0.5, 1.9)];
    const spot = spots.find(own, Math.hypot(w, l) * 0.75, 0.6);
    if (!spot) continue;
    const turn = own.range(-0.06, 0.06);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const bite = () => own.range(0.05, 0.13);
    const [a, b, d, e] = [bite(), bite(), bite(), bite()];
    const points = ([[-w + a, -l], [w - b, -l], [w, -l + b], [w, l - d], [w - d, l], [-w + e, l], [-w, l - e], [-w, -l + a]] as const).map(([x, y]): Flat => [spot[0] + x * c - y * s, spot[1] + x * s + y * c]);
    const light = own.range(0.66, 0.86);
    sheet.spot(points, 0.03 * soft, [light, light, light * 1.01], [light * 0.86, light * 0.85, light * 0.84], "ground");
  }
  const oil = rng.fork("stains");
  const round = (spot: Flat, a: number, b: number, turn: number, lobes: number) => {
    const sides = fine ? 22 : 7;
    return Array.from({ length: sides }, (_, i): Flat => {
      const angle = (i / sides) * Math.PI * 2;
      const reach = 1 + 0.07 * Math.sin(angle * 2 + lobes) + 0.025 * Math.sin(angle * 3 + lobes * 2);
      const [x, y] = [Math.cos(angle) * a * reach, Math.sin(angle) * b * reach];
      return [spot[0] + x * Math.cos(turn) - y * Math.sin(turn), spot[1] + x * Math.sin(turn) + y * Math.cos(turn)];
    });
  };
  for (let i = 0; i < p.stains; i++) {
    const size = oil.range(0.12, 0.42);
    const spot = spots.find(oil, size, 0);
    const light = oil.range(0.72, 0.9);
    if (spot) sheet.spot(round(spot, size, size * oil.range(1, 1.7), oil.range(-0.3, 0.3), oil.range(0, 6)), size * 0.8 * soft, [light, light, light], FULL);
  }
  const water = rng.fork("puddles");
  for (let i = 0; i < p.puddles; i++) {
    const size = water.range(0.3, 0.75);
    const long = Math.min(size * water.range(1.1, 2), 1.3);
    const spot = spots.find(water, long * 0.9, 0.5);
    if (spot) sheet.spot(round(spot, size, long, water.range(-0.3, 0.3), water.range(0, 6)), size * 0.22 * soft, [0.5, 0.52, 0.56], [0.86, 0.85, 0.83]);
  }
  if (!p.hard || !fine) return;
  const torn = rng.fork("cracks");
  const count = Math.round(p.cracks * 9);
  for (let i = 0; i < count; i++) {
    const start = spots.find(torn, 0.2, 0);
    if (!start) continue;
    let angle = torn.chance(0.6) ? torn.range(-0.4, 0.4) + Math.PI / 2 : torn.range(0, 6.28);
    const line: Flat[] = [start];
    const pieces = torn.int(5, 11);
    for (let k = 0; k < pieces; k++) {
      angle += torn.range(-0.75, 0.75);
      const last = line.at(-1)!;
      const reach = torn.range(0.1, 0.3);
      const next: Flat = [last[0] + Math.cos(angle) * reach, last[1] + Math.sin(angle) * reach];
      if (!spots.holds(next, 0.05)) break;
      line.push(next);
    }
    if (line.length < 3) continue;
    const wide = torn.range(0.005, 0.009) * (1 + p.cracks * 0.7);
    const sides = line.map((point, k): [Flat, Flat] => {
      const [a, b] = [line[Math.max(k - 1, 0)]!, line[Math.min(k + 1, line.length - 1)]!];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const thick = wide * (k === 0 || k === line.length - 1 ? 0.15 : torn.range(0.6, 1.1));
      const [x, y] = [(-(b[1] - a[1]) / size) * thick, ((b[0] - a[0]) / size) * thick];
      return [[point[0] + x, point[1] + y], [point[0] - x, point[1] - y]];
    });
    for (let k = 1; k < sides.length; k++) sheet.spot([sides[k - 1]![0], sides[k]![0], sides[k]![1], sides[k - 1]![1]], 0, [0.56, 0.54, 0.51], [0.56, 0.54, 0.51]);
  }
}

/** Free room on the road, away from the kerb and from the open ends. */
export class Spots {
  private readonly rects: (readonly [number, number, number, number])[];
  private readonly taken: { at: Flat; size: number }[] = [];

  constructor(plan: Plan, margin: number) {
    const { half, reach, open } = plan;
    const [a, b] = [half - margin, reach - 0.35];
    const low = open.start ? -b : plan.legs[0]!.from - 1;
    const { green, centre } = plan.lanes;
    // On both sides of the green strip, or the whole road.
    const free = (sign: number): Flat[] => (green > 0 ? [[-a, centre * sign - green - 0.1], [centre * sign + green + 0.1, a]] : [[-a, a]]);
    this.rects = free(1).map(([from, to]) => [from, to, low, b] as const);
    if (open.right) this.rects.push(...free(-1).map(([from, to]) => [half, b, from, to] as const));
    if (open.left) this.rects.push(...free(1).map(([from, to]) => [-b, -half, from, to] as const));
  }

  holds([u, v]: Flat, size: number): boolean {
    return this.rects.some(([a, b, c, d]) => u - size >= a && u + size <= b && v - size >= c && v + size <= d);
  }

  /** A place for something of this size. `own` is how much of that nobody else may cover. */
  find(rng: Rng, size: number, own: number): Flat | null {
    for (let i = 0; i < 14; i++) {
      const [a, b, c, d] = rng.pick(this.rects);
      const at: Flat = [rng.range(a, b), rng.range(c, d)];
      if (!this.holds(at, size) || this.taken.some((other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1]) < other.size + size)) continue;
      if (own > 0) this.taken.push({ at, size: size * own });
      return at;
    }
    return null;
  }
}
