import * as MATHS from "../../../maths/index.ts";
import { addBlock } from "../../../kit/block.ts";
import type { Skin } from "../../../kit/shape.ts";

type V = MATHS.Vector3;
export type End = "nothing" | "hook" | "shackle" | "ring";
export interface Fit {
  /** Radius of the bar where the line holds it. */
  bar: number;
  detail: number;
}
const vec = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);
const count = (full: number, detail: number, least: number) => Math.max(Math.round(full * detail), least);
/** A closed ring of round bar in the plane of `x` and `y`. Its seam is at `x`. */
const addRing = (skin: Skin, middle: V, x: V, y: V, { radius, bar, steps, sides }: { radius: number; bar: number; steps: number; sides: number }) => {
  const face = x.clone().cross(y);
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((i % steps) / steps) * Math.PI * 2;
    const out = x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y, Math.sin(angle));
    return Array.from({ length: sides }, (__, k) => {
      const turn = (k / sides) * Math.PI * 2;
      return middle.clone().addScaledVector(out, radius + Math.cos(turn) * bar).addScaledVector(face, -Math.sin(turn) * bar);
    });
  });
  skin.loft(rings, { crease: 80, ends: [false, false] });
};

/** A smooth curve through these places, [along, sideways] in sizes of the bar. */
const curved = (places: readonly (readonly [number, number])[], spot: (y: number, x: number) => V, steps: number) =>
  new MATHS.CatmullRomCurve3(places.map(([y, x]) => spot(y, x)), false, "centripetal").getPoints(steps);

/** A knob with a round edge: bolt heads, nuts, collars. `profile` is [radius, height]. */
const boss = (skin: Skin, at: V, axis: V, profile: readonly (readonly [number, number])[], sides: number) => skin.lathe(at, axis, [[profile[0]![0] * 0.5, profile[0]![1]], ...profile], { sides });

export const reachOf = (end: End, bar: number): number => ({ nothing: 0, hook: 15.5, shackle: 10.8, ring: 8 })[end] * bar;

/**
 * What hangs at the end of the line. The line holds its bar at `at`, which runs along `side`, and `along` leads away from
 * the line. It returns where a load hangs.
 */
export function addEnd(skin: Skin, end: End, at: V, along: V, side: V, { bar, detail }: Fit): V {
  const face = along.clone().cross(side);
  const sides = count(20, detail, 5);
  const spot = (y: number, x: number) => at.clone().addScaledVector(along, y * bar).addScaledVector(side, x * bar);
  if (end === "ring") {
    addRing(skin, spot(3.4, 0), along, side, { radius: bar * 3.4, bar, steps: count(56, detail, 8), sides });
    return spot(6.8, 0);
  }
  if (end === "shackle") {
    const bow = curved([[8.2, 2.55], [6.8, 2.5], [5.2, 2.75], [3, 3], [1.1, 2.15], [0, 0], [1.1, -2.15], [3, -3], [5.2, -2.75], [6.8, -2.5], [8.2, -2.55]], spot, count(48, detail, 10));
    skin.tube(bow, (t) => bar * (0.98 + 0.12 * Math.abs(t * 2 - 1) ** 6), { sides, up: face });
    for (const way of [1, -1]) boss(skin, spot(8.2, way * 1.75), side.clone().multiplyScalar(way), [[1.5, 0], [1.78, 0.18], [1.85, 0.5], [1.85, 1.15], [1.76, 1.45], [1.5, 1.62]].map(([r, y]) => [r! * bar, y! * bar] as const), count(32, detail, 7));
    const pin = [[0.8, 0], [0.86, 0.1], [0.86, 8.1], [0.78, 8.25]].map(([r, y]) => [r! * bar, y! * bar] as const);
    boss(skin, spot(8.2, -4.1), side, pin, sides);
    // The head of the pin is hammered flat, so a spike can turn it.
    boss(skin, spot(8.2, 3.25), side, [[1.05, 0], [1.4, 0.16], [1.45, 0.5], [1.38, 0.95], [1.05, 1.2]].map(([r, y]) => [r! * bar, y! * bar] as const), count(24, detail, 6));
    return spot(7.3, 0);
  }
  const eye = 1.9;
  addRing(skin, spot(eye, 0), along, side, { radius: bar * eye, bar, steps: count(44, detail, 7), sides });
  // The hook is thickest where the load pulls, and its tip bends away.
  const line = curved([[3.5, 0], [4.8, 0.05], [6.1, 0.5], [7.6, 1.75], [9.4, 2.65], [11.4, 2.5], [13, 1.05], [13.5, -0.95], [12.7, -2.8], [11.1, -3.7], [9.7, -3.85], [8.7, -4.35]], spot, count(64, detail, 12));
  const thick = (t: number) => bar * (0.94 + 0.62 * Math.sin(Math.min(t / 0.62, 1.6) * Math.PI * 0.5) ** 2 * (1 - MATHS.MathUtils.smoothstep(t, 0.6, 1) * 0.8) - 0.42 * MATHS.MathUtils.smoothstep(t, 0.72, 1));
  skin.tube(line, thick, { sides: sides + 4, up: face, shape: (t, angle) => 1 - 0.2 * Math.sin(Math.min(t * 1.5, 1) * Math.PI) * Math.sin(angle) ** 2 });
  boss(skin, spot(3.1, 0), along, [[1.1, 0], [1.42, 0.2], [1.5, 0.55], [1.42, 0.95], [1.1, 1.3]].map(([r, y]) => [r! * bar, y! * bar] as const), sides + 4);
  return spot(12, -0.4);
}

/** A forged plate with four bolts and a closed eye. `at` is where the line holds the eye, `out` leads away from the wall. */
export function addPlate(plate: Skin, metal: Skin, at: V, out: V, pull: V, { bar, detail }: Fit): void {
  const ring = bar * 2.5;
  const middle = at.clone().addScaledVector(pull, -ring);
  const across = Math.abs(out.dot(pull)) > 0.5 ? new MATHS.Vector3(out.y, out.z, out.x) : out;
  const face = pull.clone().cross(across).normalize();
  addRing(metal, middle, pull, face.clone().cross(pull), { radius: ring, bar, steps: count(48, detail, 8), sides: count(20, detail, 5) });
  const thick = bar * 1.1;
  const wall = middle.clone().addScaledVector(out, -ring - bar * 1.7);
  const x = Math.abs(out.y) > 0.5 ? vec(1, 0, 0) : vec(0, 1, 0).cross(out).normalize();
  const y = out.clone().cross(x);
  const matrix = new MATHS.Matrix4().makeBasis(x, y, out).setPosition(wall.clone().addScaledVector(out, -thick / 2));
  const [wide, high] = [bar * 9.4, bar * 13];
  addBlock(plate, matrix, [wide, high, thick], { radius: thick * 0.42, steps: count(5, detail, 1), bulge: thick * 0.08 });
  boss(metal, wall.clone().addScaledVector(out, -thick * 0.3), out, [[2.9, 0], [2.85, 0.55], [2.3, 0.95], [1.7, 1.5], [1.45, 2.3], [1.1, 2.9]].map(([r, h]) => [r! * bar, h! * bar] as const), count(36, detail, 7));
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
    const bolt = wall.clone().addScaledVector(x, a * wide * 0.33).addScaledVector(y, b * high * 0.37).addScaledVector(out, -thick * 0.3);
    boss(metal, bolt, out, [[1.12, 0], [1.12, 0.42], [1, 0.72], [0.72, 0.98], [0.36, 1.1]].map(([r, h]) => [r! * bar, h! * bar] as const), count(20, detail, 5));
  }
}

/** A cast mooring post with a wide foot and a round head that keeps the line on it. */
export function addPost(skin: Skin, { x, z, radius, height }: { x: number; z: number; radius: number; height: number }, detail: number): void {
  const head = height * 0.2;
  const turned: [number, number][] = [[1.75, -0.02], [1.78, 0.02], [1.74, 0.09], [1.6, 0.13], [1.3, 0.17], [1.1, 0.27], [1.02, 0.42], [1, 0.6]].map(([r, y]) => [r! * radius, y! * radius]);
  const steps = count(6, detail, 1);
  for (let i = 1; i <= steps; i++) turned.push([radius, radius * 0.6 + ((height - head - radius * 0.65) * i) / steps]);
  turned.push([radius * 1.04, height - head * 0.92], [radius * 1.16, height - head * 0.78]);
  const cap = count(12, detail, 3);
  for (let i = 0; i <= cap; i++) {
    const angle = -0.35 + (i / cap) * (Math.PI / 2 + 0.3);
    turned.push([radius * (0.42 + 0.94 * Math.cos(angle)), height - head * 0.52 + Math.sin(angle) * head * 0.52]);
  }
  skin.lathe(vec(x, 0, z), vec(0, 1, 0), turned, { sides: count(72, detail, 10), crease: 60 });
}

/** What a theme puts around the line: a clamp with a housing, a band with beads, or an old binding of twine is in `rope.ts`. */
export function addClamp(skin: Skin, at: V, along: V, radius: number, { housing, beads, detail }: { housing: boolean; beads: boolean; detail: number }): void {
  const sides = count(40, detail, 8);
  const half = radius * (housing ? 1.1 : 0.75);
  const ridge = beads ? 1.22 : 1.08;
  const profile = [[0.85, -half], [1.1, -half], [ridge, -half * 0.88], [ridge, -half * 0.62], [1.08, -half * 0.5], [1.06, -half * 0.2], [beads ? 1.3 : 1.06, 0], [1.06, half * 0.2], [1.08, half * 0.5], [ridge, half * 0.62], [ridge, half * 0.88], [1.1, half], [0.85, half]].map(([r, y]) => [r! * radius, y!] as const);
  skin.lathe(at, along, profile, { sides, crease: 50 });
  if (!housing) return;
  const up = Math.abs(along.y) > 0.8 ? vec(0, 0, 1) : vec(0, 1, 0);
  up.addScaledVector(along, -up.dot(along)).normalize();
  const matrix = new MATHS.Matrix4().makeBasis(along, up, along.clone().cross(up)).setPosition(at.clone().addScaledVector(up, radius * 1.5));
  addBlock(skin, matrix, [radius * 1.7, radius * 1.25, radius * 1.35], { radius: radius * 0.2, steps: count(5, detail, 1), bulge: radius * 0.02 });
}
