import * as MATHS from "../../../maths/index.ts";
import type { Ground } from "../../../kit/places.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";
import type { Height } from "./ground.ts";
import { clamp, mix, rise, type Flat, type Plan, type Station, type Strip } from "./plan-kit.ts";

/** One line along a strip: its distance from the kerb, its height, and its shade. */
interface Line {
  d: number;
  y: number;
  tint: Tint;
}
export interface SideLook {
  gutter: number;
  kerbWidth: number;
  kerbHeight: number;
  bank: number;
  age: number;
  dirt: number;
  fine: boolean;
  /** Smooth noise around 0 for a spot of the plan. */
  wave(u: number, v: number, size: number): number;
}
interface SideSkins {
  kerb: Skin;
  pavement: Skin;
  earth: Skin;
}

/** The spot at distance `d` from the kerb. Behind the kerb the lines share out the width, so they never cross in a corner. */
export function spotAt(strip: Strip, { at, n, out }: Station, d: number, kerb: number): Flat {
  if (d <= kerb) return [at[0] + n[0] * d, at[1] + n[1] * d];
  const t = (d - kerb) / (strip.width - kerb);
  return [mix(at[0] + n[0] * kerb, out[0], t), mix(at[1] + n[1] * kerb, out[1], t)];
}

const grey = (light: number, warm = 0): Tint => [light, light * (1 - warm * 0.35), light * (1 - warm)];

interface Laying {
  kerb: number;
  /** Metres of one drawing. */
  tile: number;
  /** Down to where the cut faces at the open ends reach. */
  floor?: Height;
}
/** A sheet through lines along the strip. Edges between lines are soft up to 50 degrees. */
function sweep(skin: Skin, plan: Plan, strip: Strip, lines: readonly (readonly Line[])[], { kerb, tile, floor = () => 0 }: Laying): void {
  const { stations, turn, caps } = strip;
  const flats = stations.map((station, i) => lines[i]!.map(({ d }) => spotAt(strip, station, d, kerb)));
  const spots = flats.map((row, i) => row.map(([u, v], j) => plan.place(u, v, lines[i]![j]!.y)));
  const [rows, columns] = [spots.length - 1, spots[0]!.length - 1];
  const faces = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: columns }, (_, c) => {
      const [a, b, d, e] = [spots[r]![c]!, spots[r]![c + 1]!, spots[r + 1]![c + 1]!, spots[r + 1]![c]!];
      return d.clone().sub(a).cross(b.clone().sub(e)).multiplyScalar(-turn);
    })
  );
  const normalAt = (row: number, column: number, r: number, c: number) => {
    const own = faces[r]![c]!;
    const sum = new MATHS.Vector3();
    for (const i of [row - 1, row]) {
      for (const j of [column - 1, column]) {
        const face = faces[i]?.[j];
        if (face && face.dot(own) >= 0.64 * face.length() * own.length()) sum.add(face);
      }
    }
    return sum.lengthSq() > 1e-16 ? sum.normalize() : new MATHS.Vector3(0, 1, 0);
  };
  // How far a line lies from the first one, measured over the edges.
  const girth = lines[0]!.map((_, j) => lines[0]!.slice(1, j + 1).reduce((sum, line, k) => sum + Math.hypot(line.d - lines[0]![k]!.d, line.y - lines[0]![k]!.y), lines[0]![0]!.d));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const corners = ([[r, c], [r, c + 1], [r + 1, c + 1], [r + 1, c]] as const).map(([i, j]) => ({
        at: spots[i]![j]!,
        uv: strip.uv(r, stations[i]!, lines[0]![j]!.d, girth[j]! - lines[0]![j]!.d, flats[i]![j]!, tile),
        normal: normalAt(i, j, r, c),
        tint: lines[i]![j]!.tint,
      }));
      const [a, b, d, e] = corners as [(typeof corners)[0], (typeof corners)[0], (typeof corners)[0], (typeof corners)[0]];
      for (const three of [[a, b, d], [a, d, e]]) {
        const [p, q, s] = (turn < 0 ? three.toReversed() : three) as [typeof a, typeof a, typeof a];
        if (q.at.clone().sub(p.at).cross(s.at.clone().sub(p.at)).lengthSq() < 1e-14) continue;
        skin.triangle([p.at, q.at, s.at], [p.uv, q.uv, s.uv], { normals: [p.normal, q.normal, s.normal], tints: [p.tint, q.tint, s.tint] });
      }
    }
  }
  for (const end of [0, 1] as const) {
    if (!caps[end]) continue;
    const row = end === 0 ? 0 : rows;
    for (let c = 0; c < columns; c++) {
      const [p, q] = [lines[row]![c]!, lines[row]![c + 1]!];
      if (p.d < -0.001 && q.d <= 0.001 && !strip.paved) continue;
      if (q.d - p.d < 1e-5) continue;
      const [a, b] = [spots[row]![c]!, spots[row]![c + 1]!];
      const dark: Tint = [p.tint[0] * 0.82, p.tint[1] * 0.82, p.tint[2] * 0.82];
      const foot = (spot: MATHS.Vector3, flat: Flat) => new MATHS.Vector3(spot.x, floor(...flat), spot.z);
      const quad = [foot(a, flats[row]![c]!), foot(b, flats[row]![c + 1]!), b, a] as const;
      const uvs: Flat[] = [[p.d, 0], [q.d, 0], [q.d, q.y], [p.d, p.y]];
      const order = turn > 0 === (end === 0) ? [[0, 1, 2], [0, 2, 3]] : [[2, 1, 0], [3, 2, 0]];
      for (const [i, j, k] of order as [number, number, number][]) skin.triangle([quad[i]!, quad[j]!, quad[k]!], [uvs[i]!, uvs[j]!, uvs[k]!], { tints: [dark, dark, dark] });
    }
  }
}

/** How high the pavement is above the foot of the kerb. */
export function pavementHeight(look: SideLook, station: Station, d: number): number {
  const low = Math.min(0.024, look.kerbHeight);
  const lift = mix(look.kerbHeight, low, station.drop * (1 - rise(look.kerbWidth, look.kerbWidth + 1.1, d)));
  return lift + 0.006 * d;
}

/** Height of the grass of a green strip at the share `t` of the way from its kerb to its middle. */
export const moundAt = (look: SideLook, mound: number, t: number) => look.kerbHeight - 0.012 + mound * Math.sin((t * Math.PI) / 2) ** 1.1;

/** The grass between the kerbs in the middle of an avenue. Both sides meet in the middle at the same height. */
function addMound(skin: Skin, plan: Plan, strip: Strip, height: Height, look: SideLook): void {
  const { kerbWidth, fine, wave } = look;
  const lines = strip.stations.map((station) =>
    (fine ? [0, 0.05, 0.16, 0.3, 0.45, 0.6, 0.8, 1] : [0, 0.3, 0.65, 1]).map((t): Line => {
      const d = mix(kerbWidth - 0.002, strip.width, t);
      const [u, v] = spotAt(strip, station, d, kerbWidth);
      const uneven = station.calm * rise(0, 0.4, t) * wave(u, v, 0.8) * 0.03;
      return { d, y: height(u, v) + moundAt(look, strip.mound!, t) + uneven, tint: grey(mix(0.86, 1, rise(0, 0.2, t)) + station.calm * wave(v, u, 1.1) * 0.08) };
    })
  );
  sweep(skin, plan, strip, lines, { kerb: kerbWidth, tile: 2.4, floor: (u, v) => height(u, v) + 0.002 });
}

/** Gutter, kerb and pavement, or a shoulder of earth. It stands on the ground by itself and covers the edge of the road. */
export function addSide(skins: SideSkins, plan: Plan, strip: Strip, height: Height, look: SideLook): void {
  const { stations, width, paved } = strip;
  const { gutter, kerbWidth, kerbHeight, bank, age, dirt, fine, wave } = look;
  if (!paved) {
    // On a large piece, which one sees from further away, the earth lies a little higher over the road under it.
    const over = plan.reach * 0.0004;
    const bump = (t: number) => bank * rise(0.12, 0.55, t) * (1 - 0.45 * rise(0.8, 1, t));
    const lines = stations.map((station): Line[] => {
      const foot = height(...station.at);
      const [u, v] = station.at;
      const own = station.calm;
      const wander = own * (wave(u, v, 0.5) * 0.09 + wave(v, u, 1.7) * 0.12);
      const line = (d: number, y: number, tint: Tint): Line => ({ d, y: Math.max(foot + y + (d > 0.05 ? over : 0), 0.004), tint });
      const grown = (t: number) => own * wave(u + t * 3, v - t * 2, 0.8) * (0.012 + bank * 0.12);
      const list = [line(-0.16 + wander, -0.016, [0.8, 0.76, 0.7]), line(Math.min(wander * 0.8, 0.03), 0.005, [0.86, 0.82, 0.76]), line(0.06 + Math.max(wander, 0) * 0.4, 0.016, [0.95, 0.93, 0.9])];
      for (const t of fine ? [0.2, 0.34, 0.48, 0.62, 0.76, 0.88] : [0.3, 0.6, 0.85]) list.push(line(Math.max(width * t, 0.12 + t * 0.05), 0.02 + bump(t) + grown(t), grey(1 + wave(u + t, v, 1.1) * 0.08 * own)));
      return [...list, line(width - 0.02, 0.012 + bump(1), grey(0.95)), line(width, bump(1) * 0.96 - 0.004, grey(0.85)), { d: width, y: 0, tint: grey(0.7) }];
    });
    sweep(skins.earth, plan, strip, lines, { kerb: 0.03, tile: 2.4 });
    return;
  }
  const edge = Math.min(kerbHeight * 0.3, kerbWidth * 0.22, 0.03);
  const bends = fine ? 6 : 1;
  // The gutter lies a little over the edge of the road under it, more on a large piece that one sees from further away.
  const lip = 0.004 + plan.reach * 0.0004;
  const [kerb, pavement]: [Line[][], Line[][]] = [[], []];
  for (const station of stations) {
    const { at, n, calm } = station;
    const [u, v] = at;
    const foot = height(u, v);
    const settled = calm * age;
    const lean = settled * wave(u * 3, v * 3, 0.7) * 0.012;
    // A very low kerb still stands above the gutter, or its faces would fold.
    const top = foot + Math.max(pavementHeight(look, station, 0) + lean, lip + 0.012);
    const soil = grey(1 - dirt * 0.3 * (0.7 + 0.3 * wave(v, u, 0.6) * calm), dirt * 0.22);
    const lines: Line[] = [];
    if (gutter > 0.04) {
      const inner = height(u - n[0] * gutter, v - n[1] * gutter);
      lines.push({ d: -gutter, y: inner - 0.02, tint: soil }, { d: -gutter + 0.012, y: inner + 0.003 + lip, tint: soil }, { d: -gutter * 0.55, y: foot + lip, tint: soil }, { d: -0.012, y: foot + lip - 0.001, tint: grey(0.8, dirt * 0.3) });
    } else lines.push({ d: 0, y: foot - 0.03, tint: soil });
    lines.push({ d: 0, y: foot + lip + 0.003, tint: grey(0.84, dirt * 0.25) }, { d: 0.007, y: Math.max(top - edge * 1.35, foot + lip + 0.004), tint: grey(0.98, dirt * 0.08) });
    const round = Math.min(edge, (top - foot - lip) * 0.35);
    for (let i = 0; i <= bends; i++) {
      const a = (i / bends) * (Math.PI / 2);
      lines.push({ d: 0.008 + edge * (1 - Math.cos(a)), y: top - round + round * Math.sin(a), tint: grey(1.03) });
    }
    lines.push({ d: kerbWidth * 0.6, y: top + 0.001, tint: grey(1) }, { d: kerbWidth - 0.008, y: top + 0.001, tint: grey(1) }, { d: kerbWidth - 0.002, y: top - 0.012, tint: grey(0.75) });
    kerb.push(lines);
    if (strip.mound !== undefined) continue;
    const base = height(u, v);
    const ground = (d: number) => base + pavementHeight(look, station, d) - 0.003 + settled * wave(u + n[0] * d, v + n[1] * d, 0.9) * 0.022 * rise(0, 0.4, d - kerbWidth);
    const inside = width - 0.015;
    const mid = (fine ? [0.01, 0.2, 0.5, 0.8, 1.1, 1.6, 2.4, 3.2] : [0.01, 1.1]).map((d) => kerbWidth + d).filter((d) => d < inside - 0.15);
    const shade = (d: number) => grey(1 + wave(u + n[0] * d * 1.3, v + n[1] * d * 1.3, 1.4) * 0.07 * calm - 0.1 * dirt * (1 - rise(0, 0.5, inside - d)), dirt * 0.1 * (1 - rise(0, 0.6, inside - d)));
    pavement.push([
      { d: kerbWidth - 0.002, y: top - 0.014, tint: grey(0.75) },
      ...mid.map((d) => ({ d, y: ground(d), tint: shade(d) })),
      { d: inside, y: ground(inside), tint: shade(inside) },
      { d: width, y: ground(width) - 0.014, tint: grey(0.9) },
      { d: width, y: 0, tint: grey(0.72, 0.1) },
    ]);
  }
  sweep(skins.kerb, plan, strip, kerb, { kerb: kerbWidth, tile: 1, ...(strip.mound === undefined ? {} : { floor: (u: number, v: number) => height(u, v) + 0.002 }) });
  if (strip.mound !== undefined) return addMound(skins.earth, plan, strip, height, look);
  sweep(skins.pavement, plan, strip, pavement, { kerb: kerbWidth, tile: 1.8 });
}

/** The free ground of the pavement, with its front to the road. */
export function groundsOf(plan: Plan, strips: readonly Strip[], height: Height, look: SideLook): Ground[] {
  return strips.filter(({ paved }) => paved).flatMap((strip) =>
    strip.runs.flatMap(([from, to]) => {
      const middle = Math.round((from + to) / 2);
      const [front, back] = [look.kerbWidth + 0.12, strip.width - 0.08];
      const at = (i: number, d: number) => {
        const station = strip.stations[i]!;
        return plan.place(...spotAt(strip, station, d, look.kerbWidth), 0);
      };
      const between = (d: number) => at(from, d).lerp(at(to, d), 0.5);
      // On the outside of a bend the ends of the front edge reach furthest back, and on the inside its middle does.
      const facing = at(middle, front).sub(at(middle, back)).setY(0).normalize();
      const depths = [front, back].map((d) => [at(from, d), at(middle, d), at(to, d)].map((spot) => -spot.dot(facing)));
      const [near, far] = [Math.max(...depths[0]!), Math.min(...depths[1]!)];
      const width = Math.min(at(from, front).distanceTo(at(to, front)), at(from, back).distanceTo(at(to, back))) - 0.1;
      if (far - near < 0.3 || width < 0.3) return [];
      const centre = between((front + back) / 2);
      centre.addScaledVector(facing, -(near + far) / 2 - centre.dot(facing));
      const station = strip.stations[middle]!;
      centre.y = height(...station.at) + pavementHeight(look, { ...station, drop: 0 }, front) - 0.003;
      return [{ at: centre, width, depth: clamp(far - near, 0.3, 6), turn: Math.atan2(facing.x, facing.z) }];
    })
  );
}
