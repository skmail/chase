import * as MATHS from "../../../maths/index.ts";
import { bayDepth, bayEdge, outlineIslands, outlineRoad, rowsOf } from "./outline.ts";
import { apart, clamp, lanesOf, mix, rise, steps, type Flat, type Frame, type Leg, type Plan, type Settings } from "./plan-kit.ts";

export function frameOf(p: Settings): Frame {
  const { layout, detail } = p;
  const { half } = lanesOf(p);
  const widest = Math.max(p.sides[0].width, p.sides[1].width);
  const isJunction = layout === "crossing" || layout === "T junction";
  const fine = detail >= 0.45;
  const corner = Math.max(p.corner, p.kerbWidth + 0.2);
  const circle = Math.max(p.circle, half + 0.6);
  const fillet = widest + 0.6;
  const swing = Math.sqrt((circle + fillet) ** 2 - (half + fillet) ** 2);
  const bend = Math.max(p.radius, (half + widest) / 0.6);
  let reach = p.length / 2;
  if (layout === "curve") reach = (bend * clamp(p.angle, 5, 180) * Math.PI) / 360;
  if (isJunction) reach = Math.max(reach, half + Math.max(corner, widest) + 0.6);
  if (layout === "dead end") reach = Math.max(reach, (widest + circle + swing + 1) / 2);
  return {
    half, reach, corner, bend, circle, fillet, swing, isJunction, fine,
    middle: -reach + widest + circle,
    open: { left: layout === "crossing", right: isJunction, start: layout !== "dead end", end: true },
    pace: Math.min(fine ? Math.max(0.5, reach / 50) / Math.min(detail, 1) : 3, reach / 2, layout === "curve" ? bend * (fine ? 0.1 : 0.3) : Infinity),
    arc: fine ? Math.max(Math.round(14 * detail), 6) : 3,
  };
}

function legsOf(p: Settings, { half, reach, corner, middle, swing, isJunction, open }: Frame): Leg[] {
  if (isJunction) {
    const from = half + corner + 0.15;
    const room = reach - from;
    const zebra: Flat | null = p.zebra && room > 1.7 ? [from + 0.1, from + 0.1 + clamp(room - 1.3, 1.5, 3)] : null;
    const own = { from, to: reach, zebra, whole: false };
    const legs: Leg[] = [
      { ...own, at: (a, b) => [a, b], inverse: ([u, v]) => [u, v] },
      { ...own, at: (a, b) => [-a, -b], inverse: ([u, v]) => [-u, -v] },
      { ...own, at: (a, b) => [b, -a], inverse: ([u, v]) => [-v, u] },
    ];
    if (open.left) legs.push({ ...own, at: (a, b) => [-b, a], inverse: ([u, v]) => [v, -u] });
    return legs;
  }
  const from = open.start ? -reach : middle + swing;
  const room = reach - from;
  const long = clamp(room * 0.4, 1.4, 3);
  const centre = open.start ? 0 : from + 0.2 + long / 2;
  return [{ at: (a, b) => [a, b], inverse: (point) => point, from, to: reach, zebra: p.zebra && room > 2.6 ? [centre - long / 2, centre + long / 2] : null, whole: open.start }];
}

export function planRoad(p: Settings, ruts: number[]): Plan {
  const frame = frameOf(p);
  const { half, reach, bend, open, fine, isJunction } = frame;
  const legs = legsOf(p, frame);
  const calm = ([u, v]: Flat) => rise(0.05, 0.9, Math.min(reach - v, open.start ? reach + v : Infinity, open.left ? reach + u : Infinity, open.right ? reach - u : Infinity));
  const strips = outlineRoad(p, frame, legs, calm);

  const across = fine ? Math.max(Math.round(half / 0.65) * 2, 6) : 4;
  const crown = apart([...steps(-half, half, (half * 2) / across), ...ruts], 0.035);
  const wide = Math.max(...strips.flatMap(({ stations }) => stations.map(({ at }) => Math.abs(at[0]))), half) + 0.4;
  const beyond = wide > half + 0.5 ? steps(half, wide, fine ? 0.9 : 4).slice(1) : [half + 0.4];
  const columns = [...beyond.map((u) => -u).reverse(), ...crown, ...beyond];

  const edge = p.layout === "parking bay" ? bayEdge(p, frame) : () => half;
  const cross = ([u, v]: Flat) => {
    if (isJunction && (open.left || u > 0)) return Math.min(Math.abs(u), Math.abs(v));
    if (open.start) return u > 0 ? (u * half) / edge(v) : -u;
    const round = Math.hypot(u, v - frame.middle) - frame.circle + half;
    return v > frame.middle ? Math.min(Math.abs(u), round) : round;
  };
  const knots = strips[0]!.stations.map(({ at }) => at[1]);
  const place = (u: number, v: number, y: number) => {
    if (p.layout !== "curve") return new MATHS.Vector3(u, y, v);
    // Between two stations the bend is straight, for the kerb and for the road, so they stay together.
    const next = clamp(knots.findIndex((knot) => knot >= v), 1, knots.length - 1);
    const [a, b] = [knots[v > knots.at(-1)! ? knots.length - 2 : next - 1]!, knots[v > knots.at(-1)! ? knots.length - 1 : next]!];
    const t = (v - a) / (b - a);
    const [x, z] = [mix(Math.cos(a / bend), Math.cos(b / bend), t), mix(Math.sin(a / bend), Math.sin(b / bend), t)];
    return new MATHS.Vector3(bend - (bend - u) * x, y, (bend - u) * z);
  };
  const lanes = lanesOf(p);
  return { half, reach, bay: p.layout === "parking bay" ? bayDepth(p, reach) : 0, strips, lanes, islands: outlineIslands(p, frame, legs, calm, lanes), legs, rows: rowsOf(p, frame, strips, crown), columns, open, cross, calm, isBent: p.layout === "curve", place };
}
