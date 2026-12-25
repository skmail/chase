/** The form of one stone: worn planes that melt into each other, so it is round everywhere and still not an egg. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export interface Looks {
  /** Half of its length in metres. */
  half: number;
  /** 0 is a ball, 1 a flat disc. */
  flat: number;
  /** 0 is as wide as it is long, 1 is half as wide. */
  long: number;
  /** 0 is a broken block that has just begun to roll, 1 is worn quite round. */
  worn: number;
  uneven: number;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Where the drawing turns back, as an angle from the top: under the belly, where nobody sees it. */
const FOLD = 1.95;
/** The same for a stone of few triangles, which are too long for such a stretched drawing. */
const FOLD_ROUGH = 1.571;
const clamp = (value: number) => Math.min(Math.max(value, -1), 1);
const RAYS = octahedron(5);

/** Points of a ball with `8 * n * n` triangles, and the triangles. They are spread evenly, without poles. */
function octahedron(n: number): { points: MATHS.Vector3[]; faces: [number, number, number][] } {
  const [points, faces, known] = [[] as MATHS.Vector3[], [] as [number, number, number][], new Map<string, number>()];
  const bent = (value: number) => Math.sin((value / n) * (Math.PI / 2));
  const add = (x: number, y: number, z: number) => {
    const key = `${x + 0},${y + 0},${z + 0}`;
    const at = known.get(key) ?? points.push(new MATHS.Vector3(bent(x), bent(y), bent(z)).normalize()) - 1;
    known.set(key, at);
    return at;
  };
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    const corner = (i: number, k: number) => add(sx * i, sy * (n - i - k), sz * k);
    const face = (a: number, b: number, c: number) => faces.push(sx * sy * sz > 0 ? [a, b, c] : [a, c, b]);
    for (let i = 0; i < n; i++) for (let k = 0; k < n - i; k++) {
      face(corner(i + 1, k), corner(i, k), corner(i, k + 1));
      if (i + k < n - 1) face(corner(i + 1, k), corner(i, k + 1), corner(i + 1, k + 1));
    }
  }
  return { points, faces };
}
const balls = new Map<number, ReturnType<typeof octahedron>>();
const ballOf = (n: number) => balls.get(n) ?? balls.set(n, octahedron(n)).get(n)!;

/** The stone is where `pull` is at most 1. It grows evenly from the middle outwards. */
export class Stone {
  /** Normals of the planes, each divided by its distance from the middle: x, y, z in turn. */
  private planes: Float64Array;
  readonly axes: MATHS.Vector3;
  readonly at = new MATHS.Vector3();
  turned = new MATHS.Quaternion();
  readonly power: number;

  readonly looks: Looks;

  constructor(looks: Looks, rng: Rng) {
    this.looks = looks;
    const { half, flat, long, worn, uneven } = looks;
    this.power = mix(13, 3.1, worn ** 0.6);
    this.axes = new MATHS.Vector3(half, half * mix(0.94, 0.3, flat) * rng.range(1 - 0.18 * uneven, 1 + 0.18 * uneven), half * mix(0.96, 0.5, long) * rng.range(1 - 0.14 * uneven, 1 + 0.12 * uneven));
    const normals: MATHS.Vector3[] = [];
    const turn = rng.range(0, 6.28);
    // A top and a bottom, five sides, and the shoulders between them.
    for (const y of [1, -1]) normals.push(new MATHS.Vector3(rng.range(-0.3, 0.3) * uneven, y, rng.range(-0.3, 0.3) * uneven));
    for (let i = 0; i < 6; i++) {
      const angle = turn + ((i + rng.range(-0.36, 0.36) * uneven) / 6) * Math.PI * 2;
      normals.push(new MATHS.Vector3(Math.cos(angle), rng.range(-0.4, 0.4) * uneven, Math.sin(angle)));
    }
    for (let i = 0; i < 7; i++) {
      const angle = turn + 0.4 + i * 2.4 + rng.range(-0.4, 0.4) * uneven;
      normals.push(new MATHS.Vector3(Math.cos(angle), i % 2 ? rng.range(0.7, 1.2) : -rng.range(0.7, 1.2), Math.sin(angle)));
    }
    this.planes = new Float64Array(normals.flatMap((normal) => {
      const reach = 1 - uneven * rng.range(0, 0.3);
      return normal.normalize().divideScalar(reach).toArray();
    }));
    // Stretched until it has the size that was asked for.
    const most = new MATHS.Vector3();
    for (const ray of RAYS.points) {
      const reach = 1 / this.pull(ray.x, ray.y, ray.z);
      most.max(new MATHS.Vector3(Math.abs(ray.x), Math.abs(ray.y), Math.abs(ray.z)).multiplyScalar(reach));
    }
    for (let i = 0; i < this.planes.length; i++) this.planes[i]! *= most.getComponent(i % 3) / this.axes.getComponent(i % 3);
  }

  turn(by: MATHS.Quaternion): void {
    this.turned = by.clone().multiply(this.turned);
    const normal = new MATHS.Vector3();
    for (let i = 0; i < this.planes.length; i += 3) normal.fromArray(this.planes, i).applyQuaternion(by).toArray(this.planes, i);
  }

  /** 0 in the middle and 1 on the skin. With `slope` it also gives the direction in which it grows. */
  pull(x: number, y: number, z: number, slope?: MATHS.Vector3): number {
    const { planes, power } = this;
    let sum = 0;
    slope?.set(0, 0, 0);
    for (let i = 0; i < planes.length; i += 3) {
      const [a, b, c] = [planes[i]!, planes[i + 1]!, planes[i + 2]!];
      const near = a * x + b * y + c * z;
      if (near <= 0) continue;
      const part = near ** (power - 1);
      sum += part * near;
      if (slope) slope.set(slope.x + a * part, slope.y + b * part, slope.z + c * part);
    }
    const value = sum ** (1 / power);
    slope?.multiplyScalar(value / sum);
    return value;
  }

  /** The point on the skin in a direction from its middle, and the way out of it. */
  skinAt(ray: MATHS.Vector3): { point: MATHS.Vector3; normal: MATHS.Vector3 } {
    const normal = new MATHS.Vector3();
    const point = ray.clone().divideScalar(this.pull(ray.x, ray.y, ray.z, normal));
    return { point, normal: normal.normalize() };
  }

  /** Height of the skin over or under a point of the plan, or null beside the stone. */
  heightAt(x: number, z: number, side: 1 | -1): number | null {
    let y = side * this.looks.half * 1.3;
    const slope = new MATHS.Vector3();
    for (let i = 0; i < 9; i++) {
      const over = this.pull(x, y, z, slope) - 1;
      if (over < 0.004) return y;
      if (slope.y * side <= 0.02 / this.looks.half) return null;
      y -= over / slope.y;
    }
    return null;
  }

  /** Length of the way over the skin between two angles from the top, on the side of `ray`. */
  private wayTo(ray: MATHS.Vector3, from: number, to: number): number {
    const flat = Math.hypot(ray.x, ray.z);
    const place = (angle: number) => this.skinAt(new MATHS.Vector3((ray.x / flat) * Math.sin(angle), Math.cos(angle), (ray.z / flat) * Math.sin(angle)).multiply(this.axes).applyQuaternion(this.turned)).point;
    let [length, before] = [0, place(from)];
    for (const t of [0.25, 0.5, 0.75, 1]) {
      const next = place(mix(from, to, t));
      length += next.distanceTo(before);
      before = next;
    }
    return length;
  }

  /** Adds it to a skin with `8 * n * n` triangles. The drawing is laid over it from the top, and mirrored on its underside. */
  addTo(skin: Skin, n: number, shift: readonly [number, number], tint: (point: MATHS.Vector3, normal: MATHS.Vector3) => Tint): void {
    const { points, faces } = ballOf(n);
    const all = points.map((ray) => {
      const local = ray.clone().multiply(this.axes);
      const { point, normal } = this.skinAt(local.clone().applyQuaternion(this.turned));
      const flat = Math.hypot(ray.x, ray.z);
      const down = Math.acos(clamp(ray.y));
      const fold = n < 4 ? FOLD_ROUGH : FOLD;
      const isUnder = down > fold;
      const length = flat < 1e-6 ? 0 : isUnder ? (this.wayTo(ray, Math.PI, down) * this.wayTo(ray, 0, fold)) / this.wayTo(ray, Math.PI, fold) : this.wayTo(ray, 0, down);
      const around = Math.hypot(local.x, local.z) || 1;
      const place = point.add(this.at);
      return { place, normal, uv: [shift[0] + (local.x / around) * length, shift[1] + (local.z / around) * length] as const, tint: tint(place, normal) };
    });
    for (const face of faces) {
      const [a, b, c] = face.map((i) => all[i]!) as [(typeof all)[0], (typeof all)[0], (typeof all)[0]];
      skin.triangle([a.place, b.place, c.place], [a.uv, b.uv, c.uv], { normals: [a.normal, b.normal, c.normal], tints: [a.tint, b.tint, c.tint] });
    }
  }
}
