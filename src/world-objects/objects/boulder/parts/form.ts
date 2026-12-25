/** The fracture planes that cut a boulder out of the bedrock. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { clamp, mix } from "./field.ts";

/** The rock is where `normal . point <= reach`. */
export interface Joint {
  normal: MATHS.Vector3;
  reach: number;
}
export interface Form {
  joints: Joint[];
  /** Each pair takes away the corner that lies outside both planes: a block that fell off. */
  ledges: [Joint, Joint][];
}
export interface FormSettings {
  width: number;
  height: number;
  depth: number;
  joints: number;
  irregular: number;
  taper: number;
  ledges: number;
  /** 0 to 1: how far the foot turns in under the widest place. */
  undercut: number;
  weathering: number;
  /** 0 to 1: the top is one level break. */
  flatTop?: number;
}

/** How closely the rock follows its planes. A low number rounds edges and corners away. */
export const sharpnessOf = (weathering: number) => mix(64, 3.7, weathering ** 0.42);

const TURN = Math.PI * 2;
const facing = (around: number, up: number) => new MATHS.Vector3(Math.cos(around) * Math.cos(up), Math.sin(up), Math.sin(around) * Math.cos(up));

/** Distance from the centre at which the weathered rock ends, along a direction. */
export function reachAlong({ joints, ledges }: Form, sharpness: number, { x, y, z }: MATHS.Vector3): number {
  const pull = ({ normal, reach }: Joint) => (normal.x * x + normal.y * y + normal.z * z) / reach;
  const pulls = [...joints.map(pull), ...ledges.map(([a, b]) => Math.min(pull(a), pull(b)))];
  const most = Math.max(...pulls, 1e-6);
  return 1 / (most * pulls.reduce((sum, value) => sum + Math.max(value / most, 0) ** sharpness, 0) ** (1 / sharpness));
}

/** Moves the planes so that the rock has exactly the size that was asked for, from y = 0 up. */
function fit(form: Form, { width, height, depth, weathering }: FormSettings, middle: number): void {
  const size = new MATHS.Vector3(width, height, depth);
  for (let pass = 0; pass < 2; pass++) {
    const [low, high] = [new MATHS.Vector3(Infinity, Infinity, Infinity), new MATHS.Vector3(-Infinity, -Infinity, -Infinity)];
    const point = new MATHS.Vector3();
    for (let i = 0; i < 900; i++) {
      const up = 1 - (2 * (i + 0.5)) / 900;
      const around = i * 2.399963;
      const flat = Math.sqrt(1 - up * up);
      point.set((flat * Math.cos(around) * width) / 2, (up * height) / 2, (flat * Math.sin(around) * depth) / 2);
      point.multiplyScalar(reachAlong(form, sharpnessOf(weathering), point));
      // What is under the ground does not count.
      if (point.y < -middle) point.multiplyScalar(-middle / point.y);
      low.min(point);
      high.max(point);
    }
    const all = [...form.joints, ...form.ledges.flat()];
    const wanted = size.clone().divide(new MATHS.Vector3(high.x - low.x, high.y + middle, high.z - low.z));
    const shift = new MATHS.Vector3((high.x + low.x) / 2, 0, (high.z + low.z) / 2);
    for (const joint of all) {
      // Put the middle in the middle, then stretch. Up is measured from the ground.
      joint.reach -= joint.normal.dot(shift);
      const ground = joint.reach + joint.normal.y * middle;
      joint.normal.divide(wanted);
      const length = joint.normal.length();
      joint.normal.divideScalar(length);
      joint.reach = Math.max(ground / length - joint.normal.y * middle, 0.06 * Math.min(width, height, depth));
    }
  }
}

/** `middle` is the height of the centre above the ground. Every plane is measured from there. */
export function createForm(settings: FormSettings, middle: number, rng: Rng): Form {
  const { width, height, depth, irregular, taper, undercut, flatTop = 0 } = settings;
  const half = { x: width / 2, y: height / 2, z: depth / 2 };
  const support = (n: MATHS.Vector3) => Math.hypot(half.x * n.x, half.y * n.y, half.z * n.z) + n.y * (half.y - middle);
  const sides = Math.max(4, Math.round(settings.joints * 0.55));
  const others = Math.max(1, settings.joints - sides);
  const joints: Joint[] = [];

  const turn = rng.range(0, TURN);
  for (let i = 0; i < sides; i++) {
    const around = turn + ((i + rng.range(-0.38, 0.38) * irregular) / sides) * TURN;
    const up = taper * rng.range(0.22, 0.62) + irregular * rng.range(-0.16, 0.2);
    const normal = facing(around, up);
    joints.push({ normal, reach: support(normal) * (1 - irregular * rng.range(0, 0.24)) });
  }
  const topTurn = rng.range(0, TURN);
  for (let i = 0; i < others; i++) {
    const around = topTurn + (i * 2.4 + rng.range(-0.5, 0.5)) * 1;
    // The first plane is the roof. The others cut the shoulders between it and the sides.
    const lean = i === 0 ? (irregular * rng.range(0.08, 0.3) + taper * 0.55) * (1 - flatTop) : rng.range(0.5, 0.95) + irregular * rng.range(-0.15, 0.2);
    const normal = facing(around, Math.PI / 2 - lean);
    joints.push({ normal, reach: support(normal) * (i === 0 ? 0.96 * (1 - 0.34 * flatTop) : rng.range(0.86, 1.06)) });
  }
  const underTurn = rng.range(0, TURN);
  for (let i = 0; i < 5; i++) {
    const normal = facing(underTurn + ((i + rng.range(-0.3, 0.3)) / 5) * TURN, -rng.range(0.45, 0.85));
    joints.push({ normal, reach: support(normal) * mix(1.5, rng.range(0.8, 0.96), undercut) });
  }

  const ledges: [Joint, Joint][] = [];
  const first = rng.range(0, TURN);
  for (let i = 0; i < Math.round(settings.ledges); i++) {
    const side = facing(first + i * 2.1 + rng.range(-0.4, 0.4), rng.range(-0.06, 0.12) + taper * 0.25);
    const top = facing(rng.range(0, TURN), Math.PI / 2 - rng.range(0.03, 0.2));
    // Well above the centre, or the grid meets the ledge at too flat an angle.
    const level = clamp(rng.range(0.6, 0.86) * height - middle, height * 0.2, height);
    ledges.push([
      { normal: side, reach: support(side) * rng.range(0.5, 0.82) },
      { normal: top, reach: level },
    ]);
  }
  const form = { joints, ledges };
  fit(form, settings, middle);
  return form;
}
