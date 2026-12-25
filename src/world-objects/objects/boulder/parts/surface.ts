/** Where the surface of a piece of rock lies, for any direction from its centre. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Field } from "./field.ts";
import { clamp, mix, step } from "./field.ts";
import type { Warp } from "./warp.ts";
import { sharpnessOf, type Form, type Joint } from "./form.ts";

export interface Crack extends Joint {
  width: number;
  depth: number;
  phase: number;
}
/** A round hollow that wind and water ate out of the rock. */
export interface Scoop {
  at: MATHS.Vector3;
  radius: number;
  depth: number;
}
/** Hard and soft beds, one over the other. */
export interface Beds {
  normal: MATHS.Vector3;
  /** Height of one bed in metres. */
  thick: number;
  /** 0 to 1: how far the hard ones stand out. */
  amount: number;
  phase: number;
}
export interface SurfaceSettings {
  scoops: readonly Scoop[];
  beds: Beds;
  /** Size of the bumps as a factor. */
  bumps: number;
  warp: Warp;
  form: Form;
  field: Field;
  /** 0 = just broken, 1 = round. */
  weathering: number;
  roughness: number;
  peel: number;
  cracks: readonly Crack[];
  /** The middle of this piece, inside the form, and the plane that cut it off. */
  centre: MATHS.Vector3;
  cut: Joint | null;
  /** 1 or -1. What stands out on the break of one half is a hollow in the other. */
  half: number;
  /** From the form, with its centre at 0, to the world. */
  place: MATHS.Matrix4;
  /** How far the flat bottom lies under the ground. */
  sink: number;
  /** Decides the size of dents, steps and cracks, in metres. */
  size: number;
}
/** What is known about one point of the surface. */
export interface Spot {
  /** In the world. */
  at: MATHS.Vector3;
  normal: MATHS.Vector3;
  /** In the form, where the drawing and the noise are. */
  local: MATHS.Vector3;
  /** The plane it belongs to. */
  joint: number;
  /** 0 in the middle of a face, 1 on an edge. */
  edge: number;
  /** 0 to 1: how deep in a crack. */
  crack: number;
  /** 0 to 1: how soft the bed is. */
  bed: number;
  /** On the face where the rock split in two. */
  inGap: boolean;
}
export interface Face {
  /** normal / reach, as seen from the centre of this piece. */
  pull: MATHS.Vector3;
  normal: MATHS.Vector3;
  u: MATHS.Vector3;
  v: MATHS.Vector3;
  shift: [number, number];
}
export interface RockSurface {
  faces: Face[];
  /** From the centre to the flat bottom. */
  depth: number;
  /** Distance to the planes, before the weather. */
  far(x: number, y: number, z: number): number;
  /**
   * With a `snap` angle the direction may move onto an edge or a crack that is nearer than that, so both are clean lines.
   * Below 0 it leaves out the weather.
   */
  evaluate(dir: MATHS.Vector3, snap: number): Spot;
}

function createFaces({ form, centre, cut, size }: SurfaceSettings, bottom: Joint, rng: Rng) {
  const face = ({ normal }: Joint, from: number): Face => {
    const u = new MATHS.Vector3(normal.z, normal.x, normal.y).cross(normal).normalize().applyAxisAngle(normal, rng.range(0, 6.28));
    return { pull: normal.clone().divideScalar(Math.max(from, size * 0.02)), normal, u, v: normal.clone().cross(u), shift: [rng.range(0, 3), rng.range(0, 3)] };
  };
  const seen = (joint: Joint) => face(joint, joint.reach - joint.normal.dot(centre));
  const plain = [...form.joints, ...(cut ? [cut] : [])].map(seen);
  return { faces: [...plain, ...form.ledges.flat().map(seen), face(bottom, bottom.reach)], plain: plain.length };
}

/** How soft the bed at a place is, 0 to 1, with short steps from one to the next. */
function bedAt({ normal, thick, phase }: Beds, field: Field, p: MATHS.Vector3): number {
  const level = normal.dot(p) / thick + phase + field.smooth(p.x, p.y, p.z, thick * 5) * 0.35;
  const softness = (i: number) => (Math.sin(i * 127.1 + phase * 3.7) * 43758.5453) % 1;
  const [from, to] = [Math.abs(softness(Math.floor(level) - 1)), Math.abs(softness(Math.floor(level)))];
  return mix(from, to, step(0, 0.3, level - Math.floor(level)));
}

/** How deep the hollows are at a place. Where two meet, the deeper one counts. */
function scooped(scoops: readonly Scoop[], p: MATHS.Vector3): number {
  let deepest = 0;
  for (const { at, radius, depth } of scoops) {
    const far = at.distanceToSquared(p) / (radius * radius);
    if (far < 1) deepest = Math.max(deepest, depth * (1 - far) ** 2);
  }
  return deepest;
}

/** The skin moves in or out only on the line from the centre, so it can never cross itself. */
interface Push {
  dir: MATHS.Vector3;
  along: number;
  edge: number;
  cut: boolean;
  snap: number;
}

/** Everything that happened to the rock after it broke. */
function createWeather({ half, field, weathering, roughness, peel, cracks, size, scoops, beds, bumps }: SurfaceSettings) {
  const fresh = (1 - weathering) ** 1.5;
  const limit = mix(0.42, -0.2, peel);
  const thick = size * (0.014 + 0.014 * peel);
  const slide = new MATHS.Vector3();

  /** How deep in a crack the point is, and the deepest push. Moves the point onto the bottom of a crack. */
  const open = (p: MATHS.Vector3, normal: MATHS.Vector3, snap: number): [number, number] => {
    let [deepest, push] = [0, 0];
    for (const { normal: side, reach, width, depth, phase } of cracks) {
      const straight = side.dot(p) - reach;
      if (Math.abs(straight) > width + size * 0.05) continue;
      const off = straight + field.rough(p.x + phase, p.y, p.z - phase, size * 0.34, 3) * size * 0.05;
      if (Math.abs(off) > width + snap) continue;
      const gape = step(-0.42, 0.05, field.smooth(p.x - phase, p.y + phase, p.z, size * 0.45));
      if (gape === 0) continue;
      let away = off;
      if (Math.abs(off) < snap) {
        slide.copy(side).addScaledVector(normal, -side.dot(normal));
        const steep = slide.lengthSq();
        if (steep > 0.4) {
          p.addScaledVector(slide, -off / steep);
          away = 0;
        }
      }
      const inside = Math.max(1 - Math.abs(away) / Math.max(width, snap * 1.7), 0) * gape;
      deepest = Math.max(deepest, inside);
      push = Math.min(push, -depth * inside);
    }
    return [deepest, push];
  };

  return (p: MATHS.Vector3, normal: MATHS.Vector3, { dir, along, edge, cut, snap }: Push): { crack: number; bed: number } => {
    const [deepest, gap] = open(p, normal, snap);
    const { x, y, z } = p;
    const swell = field.smooth(x, y, z, size * 0.42 * bumps) * mix(0.008, 0.013, weathering) + field.rough(x + 3, y, z, size * 0.2 * bumps, 3) * mix(0.01, 0.012, weathering);
    let push = gap + swell * size * roughness * (cut ? 0.6 * half : 1);
    // Fresh rock breaks in steps. Weather wears them down.
    if (fresh > 0.02) {
      const steps = (field.rough(x, y + 7, z, size * 0.36, 2) + 1) * 3;
      push += ((Math.floor(steps) + step(0.8, 0.96, steps % 1)) / 3 - 1) * size * 0.055 * roughness * fresh * (cut ? half : 1);
    }
    // Edges lose chips.
    if (edge > 0) push -= edge * Math.max(field.rough(x - 5, y, z, size * 0.1, 2) + 0.05, 0) * size * 0.05 * roughness * (1 - weathering * 0.6);
    if (peel > 0 && !cut) {
      const sheet = -field.rough(x, y * 1.3 + 21, z, size * 0.5, 3);
      push -= thick * (step(limit - 0.015, limit + 0.015, sheet) + 0.7 * step(limit + 0.3, limit + 0.33, sheet));
    }
    const bed = beds.amount > 0 ? bedAt(beds, field, p) : 0;
    push -= bed * beds.amount * Math.min(beds.thick * 0.55, size * 0.07);
    push -= scooped(scoops, p);
    p.addScaledVector(dir, Math.max(push / Math.max(normal.dot(dir), 0.55), -0.45 * along));
    return { crack: deepest, bed };
  };
}

export function createRockSurface(settings: SurfaceSettings, rng: Rng): RockSurface {
  const { field, weathering, centre, cut, place, sink, warp } = settings;
  const down = new MATHS.Vector3(0, -1, 0).transformDirection(place.clone().invert());
  const depth = centre.clone().applyMatrix4(place).y + sink;
  const { faces, plain } = createFaces(settings, { normal: down, reach: depth }, rng);
  const weather = createWeather(settings);
  const cutAt = cut ? plain - 1 : -1;
  const sharpness = sharpnessOf(weathering);
  // Plain numbers in a row: this is worked out for tens of thousands of directions.
  const pulls = new Float64Array(faces.flatMap(({ pull }) => pull.toArray()));
  const bottom = faces.length - 1;
  const count = plain + (bottom - plain) / 2;
  const [values, active] = [new Float64Array(count), new Int32Array(count)];
  let [first, second, a, b] = [0, 0, 0, 0];
  const pullOf = (i: number, x: number, y: number, z: number) => pulls[i * 3]! * x + pulls[i * 3 + 1]! * y + pulls[i * 3 + 2]! * z;

  const strongest = (x: number, y: number, z: number) => {
    [first, second, a, b] = [1e-9, 1e-9, 0, 0];
    for (let i = 0; i < count; i++) {
      let value: number;
      let face = i;
      let rival = -1;
      let other = 0;
      if (i < plain) value = pullOf(i, x, y, z);
      else {
        // A ledge: the corner outside both planes is gone, so the nearer plane counts.
        face = plain + (i - plain) * 2;
        value = pullOf(face, x, y, z);
        other = pullOf(face + 1, x, y, z);
        rival = face + 1;
        if (other < value) [value, other, face, rival] = [other, value, rival, face];
      }
      values[i] = value;
      active[i] = face;
      if (value > first) {
        [second, b, first, a] = [first, a, value, face];
        // The inner corner of the ledge is an edge too.
        if (rival >= 0 && other - value < value - second) [second, b] = [2 * value - other, rival];
      } else if (value > second) [second, b] = [value, face];
    }
  };

  const evaluate = (dir: MATHS.Vector3, snap: number): Spot => {
    strongest(dir.x, dir.y, dir.z);
    let left = snap;
    if (snap > 0 && second > first * 0.6) {
      const edge = faces[a]!.pull.clone().sub(faces[b]!.pull);
      const away = dir.dot(edge) / edge.lengthSq();
      if (Math.abs(away) * edge.length() < snap) {
        dir.addScaledVector(edge, -away).normalize();
        strongest(dir.x, dir.y, dir.z);
        left = 0;
      }
    }
    const worn = clamp(1 + mix(0.85, 0.12, weathering) * field.smooth(dir.x * 2 + 9, dir.y * 2, dir.z * 2, 1), 0.4, 1.8);
    const power = a === cutAt ? Math.max(sharpness * worn, 26) : sharpness * worn;
    const least = Math.exp(-7 / power);
    const normal = new MATHS.Vector3();
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const share = values[i]! / first;
      if (share < least) continue;
      const weight = share ** power;
      sum += weight;
      normal.addScaledVector(faces[active[i]!]!.pull, weight * share);
    }
    normal.normalize();
    const edge = step(0.86, 1, second / first);
    const along = 1 / (first * sum ** (1 / power));
    const under = 1 / Math.max(pullOf(bottom, dir.x, dir.y, dir.z), 1e-6);
    const local = dir.clone().multiplyScalar(Math.min(along, under)).add(centre);
    if (under <= along) return { at: warp.on(local.clone().applyMatrix4(place)), normal: new MATHS.Vector3(0, -1, 0), local, joint: bottom, edge: 0, crack: 0, bed: 0, inGap: false };
    const worked = snap < 0 ? { crack: 0, bed: 0 } : weather(local, normal, { dir, along, edge, cut: a === cutAt, snap: left * along });
    const at = warp.on(local.clone().applyMatrix4(place));
    return { at, normal: normal.transformDirection(place), local, joint: a, edge, ...worked, inGap: a === cutAt };
  };
  const far = (x: number, y: number, z: number) => {
    strongest(x, y, z);
    return 1 / first;
  };
  return { faces, depth, far, evaluate };
}
