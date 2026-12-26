import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export interface LinkForm {
  /** Outer length of a link, and radius of its wire. */
  long: number;
  wire: number;
  /** From the middle of the link to the middle of its long side. */
  reach: number;
  stud: boolean;
  weld: number;
  wear: number;
  /** Triangles for one link. */
  budget: number;
}
/** The plane and the place of one link, for what hangs in it. */
export interface Placed {
  middle: MATHS.Vector3;
  along: MATHS.Vector3;
  wide: MATHS.Vector3;
  across: MATHS.Vector3;
}

/** How each link is turned about the line. On the ground they lean at 45 degrees, left and right in turn. */
function rolls(points: readonly MATHS.Vector3[], hangs: boolean, leans: boolean, ends: readonly [number | null, number | null], radius: number): number[] {
  const count = points.length - 1;
  const quarter = Math.PI / 2;
  const base = (i: number) => ((count - 1 - i) % 2) * quarter;
  const offset = Array.from({ length: count }, (_, i) => (hangs || (!leans && points[i]!.y > radius * 4) ? 0 : quarter / 2));
  const nearest = (i: number, wanted: number) => {
    const off = (((wanted - base(i)) % Math.PI) + Math.PI) % Math.PI;
    return off > quarter * 1.5 ? off - Math.PI : off;
  };
  if (hangs && ends[0] !== null) return offset.map((_, i) => base(i) + nearest(0, ends[0]!));
  if (ends[0] !== null) offset[0] = nearest(0, ends[0]);
  if (ends[1] !== null) offset[count - 1] = nearest(count - 1, ends[1]);
  const most = 0.2;
  for (let i = 1; i < count - 1; i++) offset[i] = Math.min(Math.max(offset[i]!, offset[i - 1]! - most), offset[i - 1]! + most);
  for (let i = count - 2; i > 0; i--) offset[i] = Math.min(Math.max(offset[i]!, offset[i + 1]! - most), offset[i + 1]! + most);
  return offset.map((value, i) => value + base(i));
}

export function addLinks(skin: Skin, points: readonly MATHS.Vector3[], form: LinkForm, pose: { hangs: boolean; leans: boolean; ends: readonly [number | null, number | null]; up: MATHS.Vector3 }, rng: Rng): Placed[] {
  const { long, wire, reach, stud, weld, wear } = form;
  const budget = form.budget * (stud ? 0.8 : 1);
  const sides = Math.min(Math.max(Math.round(Math.sqrt(budget / 4.8)), 4), 14);
  const bend = Math.max(Math.round((budget / sides / 2 - 5) / 2), 4);
  const fine = bend >= 6;
  const turned = rolls(points, pose.hangs, pose.leans, pose.ends, reach + wire);
  const straight = long / 2 - wire - reach;
  let up = pose.up.clone();
  return points.slice(1).map((next, i) => {
    const [from, own] = [points[i]!, rng.fork(`link ${i}`)];
    const along = next.clone().sub(from).normalize();
    const wish = pose.up.clone().addScaledVector(along, -pose.up.dot(along));
    up.addScaledVector(along, -up.dot(along)).normalize();
    if (wish.length() > 0.5) up = up.lerp(wish.normalize(), 0.6).addScaledVector(along, -up.dot(along)).normalize();
    const isEnd = (i === 0 && pose.ends[0] !== null) || (i === points.length - 2 && pose.ends[1] !== null);
    const roll = turned[i]! + (isEnd ? 0 : own.range(-1, 1) * (pose.hangs ? 0.05 : 0.13));
    const side = up.clone().cross(along);
    const wide = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll));
    const across = along.clone().cross(wide);
    const middle = from.clone().add(next).multiplyScalar(0.5);
    const spot = (x: number, y: number) => middle.clone().addScaledVector(wide, x).addScaledVector(along, y);
    const ends = [1, -1].flatMap((end) => Array.from({ length: bend + 1 }, (_, k) => {
      const angle = (k / bend) * Math.PI;
      return spot(Math.cos(angle) * reach * end, end * (straight + Math.sin(angle) * reach));
    }));
    const bump = Math.min(wire * 0.75, straight * 0.6);
    const near = fine ? [0.45, 1].map((share) => bump * share) : [];
    const path = [spot(reach, 0), ...near.map((y) => spot(reach, y)), ...ends, ...near.toReversed().map((y) => spot(reach, -y)), spot(reach, 0)];
    const swell = (t: number) => {
      const seam = Math.min(t, 1 - t) * (4 * straight + 2 * Math.PI * reach);
      return wire * (1 + (fine ? weld * 0.2 * Math.exp(-((seam / bump) ** 2) * 2) : 0));
    };
    // Links rub each other in their round ends, and rust stays between them.
    const own1 = own.range(0.9, 1.08);
    const tint = (point: Readonly<MATHS.Vector3>): Tint => {
      const [x, y] = [point.clone().sub(middle).dot(wide), Math.abs(point.clone().sub(middle).dot(along))];
      const inner = MATHS.MathUtils.smoothstep(y, long / 2 - wire * 3.2, long / 2 - wire * 1.2) * (1 - MATHS.MathUtils.smoothstep(Math.abs(x), 0, reach));
      const light = own1 * (1 + inner * (wear * 0.45 - 0.16));
      return [light, light * (1 - inner * 0.02), light * (1 - inner * 0.04)];
    };
    const shift = [own.range(0, 1), own.range(0, 1)] as const;
    // Round wire, also with five sides.
    skin.tube(path, swell, { sides, up: across, ends: [false, false], tint, shift, crease: 180 });
    if (stud) skin.tube(Array.from({ length: fine ? 9 : 3 }, (_, k) => spot(((k / (fine ? 8 : 2)) * 2 - 1) * reach, 0)), (t) => wire * (0.62 + 0.42 * Math.abs(t * 2 - 1) ** 2.2), { sides: Math.max(sides - 4, 4), up: across, tint, shift });
    return { middle, along, wide, across };
  });
}
