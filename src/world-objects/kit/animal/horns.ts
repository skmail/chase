/** Horns of a goat: they grow back from the forehead in a bow, flat at the sides with an edge in front, and every season leaves a ring. They stand on any head, or on a board. */
import { clamp, mix, smooth, type V3 } from "../animal.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";

export interface Horns {
  /** Along the bow, in metres. */
  length: number;
  /** How far it turns from root to tip, in radians. */
  bow: number;
  /** Out to the sides: 0 is level with the head. */
  spread: number;
  /** The tip turns out like a screw. */
  twist: number;
  thick: number;
}
/** Where they stand: the middle between both, and three directions at right angles. */
export interface Stand {
  at: V3;
  fore: V3;
  up: V3;
  side: V3;
  /** Half the distance between both. */
  apart: number;
}
const STEPS = 60;

export function addHorns(skin: Skin, { at, fore, up, side, apart }: Stand, { length, bow, spread, twist, thick }: Horns, detail: number, rng: Rng): void {
  if (length < 0.012) return;
  const few = detail < 0.5;
  const radius = Math.min(0.0075 + 0.0235 * length ** 0.6, length * 0.42) * thick * (few ? 1.25 : 1);
  for (const left of [1, -1]) {
    const own = rng.fork(`horn ${left}`);
    const [long, turn, out] = [length * (1 + own.range(-0.04, 0.04)), bow * (1 + own.range(-0.05, 0.05)), spread * (1 + own.range(-0.08, 0.08))];
    const outside = side.clone().multiplyScalar(left);
    // The way of the horn turns back and down, and the point goes along it.
    const wayAt = (t: number): V3 => {
      const lean = 0.42 + turn * t ** 0.9;
      const open = 0.1 + out * (0.75 - 0.35 * t) + twist * 1.1 * smooth(0.25, 1, t);
      return up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(fore, -Math.sin(lean)).addScaledVector(outside, open).normalize();
    };
    const line: V3[] = [at.clone().addScaledVector(outside, apart).addScaledVector(wayAt(0), -radius * 0.9)];
    for (let i = 0; i < STEPS; i++) line.push(line.at(-1)!.clone().addScaledVector(wayAt((i + 0.5) / STEPS), (long + radius * 0.9) / STEPS));
    const path = (t: number) => {
      const s = clamp(t) * STEPS;
      const i = Math.min(Math.floor(s), STEPS - 1);
      return line[i]!.clone().lerp(line[i + 1]!, s - i);
    };
    const rings = Math.max(Math.round(5 + long * 34), 5);
    const uneven = own.range(0, 6);
    // A ring swells slowly and ends in a step. They lie closer at the root, where the horn is oldest.
    const ringAt = (t: number) => {
      const s = (t ** 0.8 * rings + 0.18 * Math.sin(t * 19 + uneven) + 0.1 * Math.sin(t * 47 + uneven * 2)) % 1;
      return s < 0.7 ? smooth(0, 0.7, s) : 1 - smooth(0.7, 1, s);
    };
    const rows = few ? 8 : detail < 1 ? 26 : Math.round(clamp(rings * 6, 48, 130));
    const sides = few ? 6 : detail < 1 ? 10 : 22;
    const tints = new Map<unknown, Tint>();
    skin.loft(Array.from({ length: rows + 1 }, (_, r) => {
      const t = r / rows;
      const way = wayAt(t);
      // The edge looks to the front of the bow, and turns with the screw.
      const edge = fore.clone().multiplyScalar(Math.cos(0.42 + turn * t)).addScaledVector(up, Math.sin(0.42 + turn * t)).applyAxisAngle(way, left * twist * 2.2 * t);
      edge.addScaledVector(way, -edge.dot(way)).normalize();
      const across = way.clone().cross(edge);
      const thin = radius * (1 - 0.86 * t ** 1.25) * Math.sqrt(Math.max(1 - smooth(0.955, 1.002, t), 0.004));
      const ring = ringAt(t);
      const strong = (detail < 1 ? 0 : 1) * (1 - smooth(0.55, 0.92, t));
      return Array.from({ length: sides }, (_, s) => {
        const angle = (s / sides) * Math.PI * 2;
        const [c, d] = [Math.cos(angle), Math.sin(angle)];
        // Rings are strongest on the edge in front and fade to the back.
        const swell = 1 + strong * (0.035 + 0.055 * smooth(-0.4, 1, c)) * (ring - 0.5) * 2 + strong * 0.018 * Math.sin(angle * 9 + uneven + t * 4);
        const p = path(t).addScaledVector(edge, thin * 1.32 * (c > 0 ? c : c * 0.84) * swell).addScaledVector(across, thin * 0.8 * Math.sign(d) * Math.abs(d) ** 1.12 * (1 - 0.16 * c) * swell);
        const light = mix(1, mix(0.74, 1.08, ring), strong) * mix(1.06, 0.74, smooth(0.7, 1, t)) * (0.84 + 0.16 * smooth(0, 0.1, t));
        tints.set(p, [light, light * 0.985, light * 0.96]);
        return p;
      });
    }), { crease: 80, tint: (p) => tints.get(p) ?? [1, 1, 1] });
  }
}
