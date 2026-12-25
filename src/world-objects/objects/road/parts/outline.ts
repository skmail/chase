import { apart, clamp, type Lanes, mix, rise, steps, whole, type Flat, type Frame, type Leg, type Plan, type Row, type Settings, type Side, type Station, type Strip } from "./plan-kit.ts";

type Bare = Pick<Station, "at" | "n" | "out">;
interface Options {
  /** The strip ends in the middle of the piece and shows its cut face there. */
  isShut?: boolean;
  /** Where the drawing turns from one arm of a junction to the other. */
  cornerRow?: number;
  /** The drawing runs with the road and not with the kerb. */
  byV?: boolean;
}
/** Everything that the outlines of all layouts need. */
interface Work {
  p: Settings;
  frame: Frame;
  /** Stations between two places, with extra ones where the kerb goes down. */
  along(from: number, to: number): number[];
  add(side: Side, bare: Bare[], runs: Flat[], options?: Options): void;
}

function workOf(p: Settings, frame: Frame, legs: readonly Leg[], calm: Plan["calm"], strips: Strip[]): Work {
  const { half, reach, pace } = frame;
  const dropAt = (point: Flat) =>
    legs.reduce((most, { inverse, zebra }) => {
      const [across, along] = inverse(point);
      if (!zebra || Math.abs(across) > half + 0.05) return most;
      return Math.max(most, rise(zebra[0] - 0.75, zebra[0] - 0.05, along) * (1 - rise(zebra[1] + 0.05, zebra[1] + 0.75, along)));
    }, 0);
  const marks = legs.flatMap(({ zebra }) => (zebra ? [zebra[0] - 0.75, zebra[0] - 0.4, zebra[0] - 0.05, zebra[1] + 0.05, zebra[1] + 0.4, zebra[1] + 0.75] : []));
  return {
    p, frame,
    along(from, to) {
      const inside = marks.filter((m) => m > Math.min(from, to) + 0.1 && m < Math.max(from, to) - 0.1);
      const list = apart([...inside, ...steps(from, to, Math.min(pace, Math.abs(to - from) / 2))], 0.06);
      return from < to ? list : list.reverse();
    },
    add(side, bare, runs, { isShut = true, cornerRow, byV = false } = {}) {
      let s = 0;
      const stations = bare.map((spot, i): Station => {
        const last = bare[Math.max(i - 1, 0)]!;
        s += byV ? Math.abs(spot.at[1] - last.at[1]) : Math.hypot(spot.at[0] - last.at[0], spot.at[1] - last.at[1]);
        return { ...spot, s, drop: side.paved ? dropAt(spot.at) : 0, calm: calm(spot.at) };
      });
      const [first, second] = [bare[0]!, bare[1]!];
      const turn = (second.at[0] - first.at[0]) * first.n[1] - (second.at[1] - first.at[1]) * first.n[0] > 0 ? 1 : -1;
      const uv: Strip["uv"] = (row, station, d, down, [u, v], tile) => {
        if (cornerRow === undefined) return [d + down, station.s * whole(s, tile)];
        const k = whole(reach, tile);
        return row < cornerRow ? [Math.abs(u) - half + down, Math.abs(v) * k] : [Math.abs(v) - half + down, Math.abs(u) * k];
      };
      strips.push({ ...side, stations, turn, caps: [true, isShut], uv, runs });
    },
  };
}

const mirrored = ([u, v]: Flat, su: number, sv: number): Flat => [u * su, v * sv];

/** The pavement around one corner of a junction. A wide pavement has a square corner at the back, a narrow one a round one. */
function addCorner({ frame, along, add }: Work, su: 1 | -1, sv: 1 | -1, side: Side): void {
  const { half, reach, corner, arc } = frame;
  const w = half + side.width;
  const leg = along(reach, half + corner);
  const inner = Math.max(corner - side.width, 0);
  const points: Bare[] = leg.map((v) => ({ at: [half, v], n: [1, 0], out: [w, Math.max(v, w)] }));
  for (let i = 1; i < arc; i++) {
    const [c, s] = [Math.cos((i / arc) * (Math.PI / 2)), Math.sin((i / arc) * (Math.PI / 2))];
    const out: Flat = inner > 0 ? [half + corner - inner * c, half + corner - inner * s] : [w, w];
    points.push({ at: [half + corner - corner * c, half + corner - corner * s], n: [c, s], out });
  }
  points.push(...leg.toReversed().map((u): Bare => ({ at: [u, half], n: [0, 1], out: [Math.max(u, w), w] })));
  const free = leg.findLastIndex((v) => v >= Math.max(w, half + corner) - 1e-6);
  const last = points.length - 1;
  const runs: Flat[] = free > 0 ? [[0, free], [last - free, last]] : [];
  add(side, points.map(({ at, n, out }) => ({ at: mirrored(at, su, sv), n: mirrored(n, su, sv), out: mirrored(out, su, sv) })), runs, { cornerRow: leg.length - 1 + Math.floor(arc / 2) });
}

/** One side of a road that runs through. Its edge may swing out for a parking bay. */
function addThrough({ frame, along, add }: Work, sign: 1 | -1, side: Side, bay?: { edge(v: number): number; bends: number[]; flat: number }): void {
  const { half, reach } = frame;
  const edge = bay ? bay.edge : () => half;
  const list = bay ? apart([...along(-reach, reach), ...bay.bends], 0.05) : along(-reach, reach);
  const bare = list.map((v): Bare => {
    const slope = (edge(v + 0.01) - edge(v - 0.01)) / 0.02;
    const size = Math.hypot(1, slope);
    return { at: [sign * edge(v), v], n: [sign / size, -slope / size], out: [sign * (edge(v) + side.width), v] };
  });
  const flat = bay ? bay.flat : reach;
  add(side, bare, [[bare.findIndex(({ at }) => at[1] >= -flat - 1e-6), bare.findLastIndex(({ at }) => at[1] <= flat + 1e-6)]], { byV: bay !== undefined });
}

/** Half of a dead end: along the road, and around the turning circle to its far end. */
function addTurning({ frame, along, add }: Work, sign: 1 | -1, side: Side, isShut: boolean): void {
  const { half, reach, middle, swing, circle, fillet, arc, fine } = frame;
  const leg = along(reach, middle + swing);
  const spot = (u: number, v: number, nu: number, nv: number): Bare => ({ at: [sign * u, v], n: [sign * nu, nv], out: [sign * (u + nu * side.width), v + nv * side.width] });
  const points = leg.map((v) => spot(half, v, 1, 0));
  const turn = Math.atan2(swing, half + fillet);
  for (let i = 1; i <= arc; i++) {
    const [c, s] = [Math.cos((turn * i) / arc), Math.sin((turn * i) / arc)];
    points.push(spot(half + fillet - fillet * c, middle + swing - fillet * s, c, s));
  }
  const first = points.length - 1;
  const round = fine ? 34 : 7;
  for (let i = 1; i <= round; i++) {
    const a = mix(turn, -Math.PI / 2, i / round);
    points.push(i === round ? spot(0, middle - circle, 0, -1) : spot(circle * Math.cos(a), middle + circle * Math.sin(a), Math.cos(a), Math.sin(a)));
  }
  const third = Math.floor(round / 3);
  add(side, points, [[0, leg.length - 1], [first + 1, first + third], [first + third + 1, first + third * 2], [first + third * 2 + 1, first + round - 1]], { isShut });
}

/** Where the bay starts and ends: `flat` is half of its full length, and `end` half of its length with both ramps. */
export function bayOf(reach: number): { flat: number; end: number } {
  const end = reach - Math.min(0.7, reach * 0.12);
  return { end, flat: end - Math.min(2, reach * 0.42) };
}

/** Depth of the bay. Its ramps never bend more than the gutter can follow, or the gutter would fold onto itself. */
export function bayDepth({ bay, gutter }: Settings, reach: number): number {
  const { flat, end } = bayOf(reach);
  const ramp = end - flat;
  return Math.min(bay, ramp * 1.9, (2 * ramp ** 2) / (Math.PI ** 2 * Math.max(gutter, 0.1)));
}

/** The edge of the road along a parking bay. A short piece has no room for a deep one. */
export function bayEdge(p: Settings, { half, reach }: Frame): (v: number) => number {
  const { flat, end } = bayOf(reach);
  const depth = bayDepth(p, reach);
  return (v) => half + depth * (0.5 + 0.5 * Math.cos(Math.PI * clamp((Math.abs(v) - flat) / (end - flat), 0, 1)));
}

export function outlineRoad(p: Settings, frame: Frame, legs: readonly Leg[], calm: Plan["calm"]): Strip[] {
  const strips: Strip[] = [];
  const work = workOf(p, frame, legs, calm, strips);
  const [left, right] = p.sides;
  const { reach, isJunction, open, fine } = frame;
  if (isJunction) {
    addCorner(work, 1, 1, right);
    addCorner(work, 1, -1, right);
    if (open.left) {
      addCorner(work, -1, 1, left);
      addCorner(work, -1, -1, left);
    } else addThrough(work, -1, left);
  } else if (!open.start) {
    const isShut = left.paved !== right.paved || Math.abs(left.width - right.width) > 1e-6;
    addTurning(work, -1, left, isShut);
    addTurning(work, 1, right, isShut);
  } else if (p.layout === "parking bay") {
    const { flat, end } = bayOf(reach);
    const bends = steps(flat, end, (end - flat) / (fine ? 12 : 4));
    addThrough(work, -1, left);
    addThrough(work, 1, right, { flat, bends: [...bends, ...bends.map((v) => -v)], edge: bayEdge(p, frame) });
  } else {
    addThrough(work, -1, left);
    addThrough(work, 1, right);
    if (p.layout !== "curve") return strips;
    // Things on a bend stand in several short rows.
    const parts = Math.max(Math.round((reach * 2) / 2.6), 1);
    for (const strip of strips) {
      const last = strip.stations.length - 1;
      strip.runs = Array.from({ length: parts }, (_, i): Flat => [Math.round((last * i) / parts), Math.round((last * (i + 1)) / parts)]).filter(([a, b]) => b > a);
    }
  }
  return strips;
}

/** Free road between an island and a zebra crossing or the middle of a junction. */
const NOSE = 0.7;

/** Kerbs round the green strip. It runs through the open ends, and has a round nose where people or cars cross it. */
export function outlineIslands(p: Settings, frame: Frame, legs: readonly Leg[], calm: Plan["calm"], { green, centre }: Lanes): Strip[] {
  const strips: Strip[] = [];
  if (green === 0) return strips;
  const work = workOf(p, frame, [], calm, strips);
  const side: Side = { width: green, paved: true };
  const { arc } = frame;
  for (const { at, from, to, zebra, whole } of legs) {
    // The arms of a junction look outwards, so the left side of one is the right side of the opposite one.
    const flip = at(1, 0)[0] + at(1, 0)[1] < 0 ? -1 : 1;
    const spot = (a: number, b: number, na: number, nb: number, middle: number): Bare => ({ at: at(centre * flip + a, b), n: at(na, nb), out: at(centre * flip, middle) });
    const add = (start: number, end: number) => {
      const way = Math.sign(end - start);
      const nose = start + way * green;
      if (way * (end - nose) < 0.6) return;
      const line = work.along(end, nose);
      const points = line.map((b) => spot(green, b, -1, 0, b));
      for (let i = 1; i < arc * 2; i++) {
        const angle = (i / (arc * 2)) * Math.PI;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        points.push(spot(green * c, nose - way * green * s, -c, way * s, nose));
      }
      points.push(...line.toReversed().map((b) => spot(-green, b, 1, 0, b)));
      work.add(side, points, []);
    };
    if (whole && !zebra) for (const sign of [-1, 1]) work.add(side, work.along(from, to).map((b) => spot(sign * green, b, -sign, 0, b)), []);
    else {
      add((zebra ? zebra[1] : from) + NOSE, to);
      if (whole && zebra) add(zebra[0] - NOSE, from);
    }
  }
  const mound = Math.min(0.08 + green * 0.25, 0.75);
  return strips.map((strip) => ({ ...strip, mound }));
}

/** How far the ground reaches past the foot of the kerb: a little under the gutter, or under the earth of a shoulder. */
const reachOf = (side: Side, gutter: number) => (side.paved ? 0.03 - gutter : 0.07);

function edgeOf({ gutter }: Settings, { isJunction, half }: Frame, strips: readonly Strip[], sign: number, sv: number): (v: number) => number {
  const strip = strips.find(({ stations }) => stations.some(({ at }) => at[0] * sign > 0 && (!isJunction || at[1] * sv > half + 0.01)))!;
  const off = reachOf(strip, gutter);
  const points = strip.stations.map(({ at, n }): Flat => [at[0] + n[0] * off, at[1] + n[1] * off]);
  return (v) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const isIn = v >= Math.min(a[1], b[1]) - 1e-9 && v <= Math.max(a[1], b[1]) + 1e-9;
      if (isIn && Math.abs(a[1] - b[1]) > 1e-9) return mix(a[0], b[0], (v - a[1]) / (b[1] - a[1]));
    }
    return points.reduce((best, point) => (Math.abs(point[1] - v) < Math.abs(best[1] - v) ? point : best))[0];
  };
}

const row = (v: number, left: (v: number) => number, right: (v: number) => number): Row => ({ v, left: left(v), right: right(v) });

/** Lines across the road with the left and the right end of the ground. */
export function rowsOf(p: Settings, frame: Frame, strips: readonly Strip[], crown: readonly number[]): Row[] {
  const { half, reach, corner, arc, pace, open, middle, circle, swing, fine } = frame;
  const [left, right] = [edgeOf(p, frame, strips, -1, 1), edgeOf(p, frame, strips, 1, 1)];
  if (!frame.isJunction) {
    const from = open.start ? -reach : middle - circle + (p.sides[1].paved ? p.gutter : 0);
    const turns = open.start ? [] : steps(-Math.PI / 2, Math.PI / 2, Math.PI / (fine ? 36 : 10)).map((a) => middle + circle * Math.sin(a));
    if (p.layout === "curve") return strips[0]!.stations.map(({ at }) => row(at[1], left, right));
    const ramps = p.layout === "parking bay" ? strips.at(-1)!.stations.map(({ at }) => at[1]) : [];
    return apart([...steps(from, reach, pace), ...turns.filter((v) => v > from && v < middle + swing), ...ramps], 0.03).map((v) => row(v, left, right));
  }
  const start = half + Math.max(reachOf(p.sides[1], p.gutter), open.left ? reachOf(p.sides[0], p.gutter) : -1);
  const list = apart([...steps(start, start + corner, corner / arc), ...steps(start + corner, reach, pace)], 0.02);
  const [low, high] = [edgeOf(p, frame, strips, -1, -1), edgeOf(p, frame, strips, 1, -1)];
  const inside = [-start, ...crown.filter((v) => Math.abs(v) < start - 0.03), start];
  return [
    ...list.map((v) => row(-v, low, high)).reverse(),
    ...inside.map((v): Row => ({ v, left: open.left ? -reach : left(reach), right: reach })),
    ...list.map((v) => row(v, left, right)),
  ];
}
