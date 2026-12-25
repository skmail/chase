/** What a hand can take on an object: a window, a tower, a horn. The generator tells where they are, and a blueprint keeps what the hand did. */
import * as MATHS from "../maths/index.ts";

export type Point3 = readonly [number, number, number];
export interface Grip {
  /** The name in the blueprint. */
  name: string;
  /** The list of the blueprint that it is in. */
  list: "parts" | "openings";
  kind: string;
  /** For an opening its corners on the wall, from the lower left one, seen from outside. For a part its plan, at its foot. */
  ring: readonly Point3[];
  /** How high a part rises over its plan. An opening is flat. */
  high: number;
  /** What the sidebar shows of it: `{ wide: 1.2, high: 1.5 }`. */
  facts: Record<string, number>;
}
/** All of them, in the metres of the blueprint. */
export interface Grips {
  /** Where the zero of the blueprint is on the finished object, which stands in its own middle. */
  origin: Point3;
  all: readonly Grip[];
}
export const NO_GRIPS: Grips = { origin: [0, 0, 0], all: [] };
export interface Hit {
  grip: Grip;
  /** Where the hand holds it, in the metres of the blueprint. */
  point: MATHS.Vector3;
}

const vec = ([x, y, z]: Point3) => new MATHS.Vector3(x, y, z);
export const axesOf = ({ ring }: Grip) => {
  const right = vec(ring[1]!).sub(vec(ring[0]!)).normalize();
  const up = vec(ring[3]!).sub(vec(ring[0]!)).normalize();
  return { right, up, out: right.clone().cross(up) };
};

function hitFlat(ray: MATHS.Ray, grip: Grip): MATHS.Vector3 | null {
  const { right, up, out } = axesOf(grip);
  if (ray.direction.dot(out) >= 0) return null;
  const point = ray.intersectPlane(new MATHS.Plane().setFromNormalAndCoplanarPoint(out, vec(grip.ring[0]!)), new MATHS.Vector3());
  if (!point) return null;
  const from = point.clone().sub(vec(grip.ring[0]!));
  const [x, y] = [from.dot(right), from.dot(up)];
  return x >= 0 && y >= 0 && x <= vec(grip.ring[1]!).distanceTo(vec(grip.ring[0]!)) && y <= vec(grip.ring[3]!).distanceTo(vec(grip.ring[0]!)) ? point : null;
}

/** The point at which a ray enters the space over a convex plan. */
function hitPart({ origin, direction }: MATHS.Ray, { ring, high }: Grip): MATHS.Vector3 | null {
  const [mx, mz] = [0, 2].map((k) => ring.reduce((sum, point) => sum + point[k]!, 0) / ring.length) as [number, number];
  const low = ring[0]![1];
  const planes = ring.map(([x, , z], i) => {
    const [bx, , bz] = ring[(i + 1) % ring.length]!;
    const normal = new MATHS.Vector3(bz - z, 0, x - bx).normalize();
    if (normal.x * (mx - x) + normal.z * (mz - z) > 0) normal.negate();
    return { normal, reach: normal.x * x + normal.z * z };
  });
  planes.push({ normal: new MATHS.Vector3(0, 1, 0), reach: low + high }, { normal: new MATHS.Vector3(0, -1, 0), reach: -low });
  let [enter, leave] = [0, Infinity];
  for (const { normal, reach } of planes) {
    const [height, speed] = [normal.dot(origin) - reach, normal.dot(direction)];
    if (Math.abs(speed) < 1e-9) {
      if (height > 0) return null;
    } else if (speed < 0) enter = Math.max(enter, -height / speed);
    else leave = Math.min(leave, -height / speed);
  }
  return enter < leave ? origin.clone().addScaledVector(direction, enter) : null;
}

/** What the hand is over: an opening before the part it is in, and the nearest part otherwise. */
export function pick(ray: MATHS.Ray, grips: readonly Grip[]): Hit | null {
  const hits = (list: Grip["list"]) =>
    grips
      .filter((grip) => grip.list === list)
      .flatMap((grip) => {
        const point = list === "openings" ? hitFlat(ray, grip) : hitPart(ray, grip);
        return point ? [{ grip, point, far: point.distanceTo(ray.origin) }] : [];
      })
      .sort((a, b) => a.far - b.far)[0];
  const [opening, part] = [hits("openings"), hits("parts")];
  // A window stands a little behind or before the plan of its part, and a roof reaches over it.
  return opening && (!part || opening.far < part.far + 0.8) ? opening : (part ?? null);
}

/** How far a hand has moved something: right and up on a wall, or right and to the front on the ground. */
export function dragged(ray: MATHS.Ray, { grip, point }: Hit): [number, number] | null {
  const isFlat = grip.list === "openings";
  const { right, up, out } = isFlat ? axesOf(grip) : { right: new MATHS.Vector3(1, 0, 0), up: new MATHS.Vector3(0, 0, 1), out: new MATHS.Vector3(0, 1, 0) };
  const now = ray.intersectPlane(new MATHS.Plane().setFromNormalAndCoplanarPoint(out, point), new MATHS.Vector3());
  if (!now) return null;
  const way = now.sub(point);
  return [way.dot(right), way.dot(up)];
}

/** The lines around it, as closed loops and single edges. */
export function linesOf({ ring, high }: Grip): MATHS.Vector3[][] {
  const low = ring.map(vec);
  if (high === 0) return [[...low, low[0]!]];
  const top = low.map((point) => point.clone().setY(point.y + high));
  // A round plan shows a few of its edges only.
  const step = Math.ceil(ring.length / 4);
  return [[...low, low[0]!], [...top, top[0]!], ...low.flatMap((point, i) => (i % step === 0 ? [[point, top[i]!]] : []))];
}
