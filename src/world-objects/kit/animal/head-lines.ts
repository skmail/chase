/**
 * The outline of any head in one common form, so heads of different animals can be mixed. The zero is the front of the eye, and one unit
 * is a centimetre of an animal with withers of 75 cm. A station is -1 at the poll, 0 at the eye and 1 at the end of the nose.
 */
import { clamp, mix } from "./skin.ts";
import type { Species } from "./species.ts";

export const STATIONS = [-1, -0.75, -0.5, -0.25, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.87, 0.95, 1] as const;
const UNIT = 75;

export interface HeadLines {
  /** From the eye to the poll, back and up, and from the eye to the end of the nose. */
  back: number;
  rise: number;
  nose: number;
  /** Heights of both lines and half the width, one for each station. */
  top: readonly number[];
  bottom: readonly number[];
  half: readonly number[];
}
type P2 = readonly [x: number, y: number];

/** The height of a line at a place. The points lie in any order. */
function heightAt(line: readonly P2[], x: number): number {
  const next = line.findIndex(([at]) => at >= x);
  if (next === 0) return line[0]![1];
  if (next < 0) return line.at(-1)![1];
  const [a, b] = [line[next - 1]!, line[next]!];
  return mix(a[1], b[1], (x - a[0]) / Math.max(b[0] - a[0], 1e-6));
}

/**
 * Reads the lines out of the table of a species. `pitch` is the angle between the line from poll to lips and the way in which the head looks:
 * the tables of cat and wolf already look ahead, all others go along the face. `eye` is the place of the eye along the face, and how far under the bridge.
 */
export function linesOf({ head, headLength }: Species, { pitch, eye }: { pitch: number; eye: P2 }): HeadLines {
  const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
  // From the axis of the table to the way of the head.
  const turn = (a: number, d: number): P2 => [(a * headLength * c + d * s) * UNIT, (-a * headLength * s + d * c) * UNIT];
  const [face, jaw] = [head.map(([a, d]) => turn(a, d)), head.map(([, , a, d]) => turn(a, -d))];
  const wide = head.map(([, , , , half], i): P2 => [mix(face[i]![0], jaw[i]![0], 0.5), half * UNIT]);
  for (const line of [face, jaw, wide]) line.sort(([a], [b]) => a - b);
  const high = head.map(([a, d]): P2 => [a, d]);
  const [ex, ey] = turn(eye[0], heightAt(high, eye[0]) - eye[1]);
  const end = Math.max(face.at(-1)![0], jaw.at(-1)![0]);
  const [back, nose] = [ex, end - ex];
  const at = STATIONS.map((station) => ex + (station < 0 ? station * back : station * nose));
  return {
    back,
    rise: -ey,
    nose,
    top: at.map((x, i) => (i === 0 ? 0 : heightAt(face, x)) - ey),
    bottom: at.map((x) => heightAt(jaw, x) - ey),
    half: at.map((x) => heightAt(wide, x)),
  };
}

/** The same value between the stations. */
export function atStation(values: readonly number[], station: number): number {
  const at = clamp(station, -1, 1);
  const next = Math.max(STATIONS.findIndex((own) => own >= at), 1);
  const [a, b] = [STATIONS[next - 1]!, STATIONS[next]!];
  return mix(values[next - 1]!, values[next]!, (at - a) / (b - a));
}

/** The lines of a head as rows for the table of a species: a head that looks ahead, with sections that stand upright. */
export function rowsOf({ back, rise, nose, top, bottom, half }: HeadLines): Pick<Species, "head" | "headLength"> {
  const long = back + nose;
  const head = [1, 2, 3, 4, 5, 7, 9, 11, 12].map((i) => {
    const x = STATIONS[i]! < 0 ? STATIONS[i]! * back : STATIONS[i]! * nose;
    const a = (x + back) / long;
    return [a, (top[i]! - rise) / UNIT, a, (rise - bottom[i]!) / UNIT, half[i]! / UNIT, 0.2, 0.2] as const;
  });
  return { head, headLength: long / UNIT };
}
