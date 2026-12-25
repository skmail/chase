/** The ground on top of a piece. At the back it ends in a straight line for the next tile of ground, and in front the rock comes through it. */
import * as MATHS from "../../../maths/index.ts";
import { GROUNDS, type Kind as GroundKind } from "../../ground/generator.ts";
import { clamp, cloud, mix, step } from "./noise.ts";
import type { Run } from "./run.ts";
import type { Bent, Spot, Triple } from "./skin.ts";

/** What a colour is multiplied with to come nearer to another one. */
export type Towards = (share: number) => Triple;
export function towards(from: string, to: string): Towards {
  const [a, b] = [new MATHS.Color(from), new MATHS.Color(to)];
  const ratio = (["r", "g", "b"] as const).map((c) => clamp(b[c] / Math.max(a[c], 1e-3), 0.25, 4)) as Triple;
  return (share) => ratio.map((value) => value ** share) as Triple;
}
export const colorOf = (kind: GroundKind) => GROUNDS[kind].color;

export interface Turf {
  geometry: MATHS.BufferGeometry;
  /** Where plants can stand near the edge. */
  spots: Spot[];
}
interface Look {
  start: number;
  tone: number;
  rock: Towards;
  detail: number;
}

/** Places across the ground, from its back edge to its front: closer where it bends down. */
const ACROSS = [0, 0.1, 0.28, 0.5, 0.7, 0.85, 1] as const;

export function turfOf(run: Run, bent: Bent, { start, tone, rock, detail }: Look): Turf {
  const { length, isRidge, angle } = run.settings;
  const columns = Math.max(Math.round((length / 0.42) * clamp(detail, 0.35, 1) * 0.5), 3) * 2;
  const placeOf = (i: number, share: number): [number, number] => {
    const s = i === 0 ? -length / 2 : i === columns ? length / 2 : (i / columns - 0.5) * length;
    const [from, to] = run.ground(s);
    return [s, from + (to - from) * share];
  };
  const heightAt = (s: number, z: number) => {
    const [from, to] = run.ground(s);
    // It bends down over at most the outer half metre, and on a narrow strip less deep.
    const wide = Math.min(0.45, (to - from) * (isRidge ? 0.5 : 0.9));
    const edge = Math.min(0.24, wide * 0.5) * (step(to - wide, to, z) + (isRidge ? step(from + wide, from, z) : 0));
    // At an end that runs out it goes under the ground together with the rock.
    const low = run.crest(s) < 0.25 ? 0.03 * step(0.25, 0, run.crest(s)) * step(from, from + 0.3, z) : 0;
    return run.crest(s) + run.swell(s, z) * (isRidge ? 1 : step(from, from + 0.7, z)) - edge - low - 0.3 * run.steep(s);
  };
  const list = { position: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[] };
  const corner = (i: number, share: number) => {
    const [s, z] = placeOf(i, share);
    const isEnd = i === 0 || i === columns;
    const [ds, dz] = [isEnd ? 0 : (heightAt(s + 0.05, z) - heightAt(s - 0.05, z)) / 0.1, (heightAt(s, z + 0.03) - heightAt(s, z - 0.03)) / 0.06];
    const turned = bent.turn(s);
    const n = new MATHS.Vector3(-ds, 1, share === 0 ? 0 : -dz).normalize().applyAxisAngle(new MATHS.Vector3(0, 1, 0), turned);
    const to = run.ground(s)[1];
    const [light, warm] = [cloud(s + start, 5, z, 2.4, 91) * run.free(s), cloud(s + start, 9, z, 3.7, 92) * run.free(s)];
    const all = (1 + light * 0.1 + tone * 0.24) * (1 - 0.1 * step(to - 0.5, to, z));
    const heat = warm * 0.05 + tone * 0.05;
    const near = rock(0.42 * step(to - 0.55, to, z));
    return { at: bent.point(s, heightAt(s, z), z), n, uv: [start + s, acrossOf(s, z)] as const, color: [all * (1 + heat) * near[0], all * near[1], all * (1 - heat * 1.3) * near[2]] as const };
  };
  /** Round a corner and on a slope a metre of the picture is as much ground as elsewhere. On the ends themselves it is just the place. */
  const acrossOf = (s: number, z: number) => {
    const slope = Math.hypot(1, (run.crest(s + 0.05) - run.crest(s - 0.05)) / 0.1);
    const round = Math.max(1 + (z * angle) / length / 2, 0.3);
    return -z * mix(1, slope * round, step(0, Math.min(0.35, length * 0.04), length / 2 - Math.abs(s)));
  };
  type Corner = ReturnType<typeof corner>;
  const add = (...corners: Corner[]) => {
    for (const { at, n, uv, color } of corners) {
      list.position.push(...at.toArray());
      list.normal.push(...n.toArray());
      list.uv.push(...uv);
      list.color.push(...color);
    }
  };
  const spots: Spot[] = [];
  const isWall = Math.abs(run.settings.left.height - run.settings.right.height) > 2.7 * length;
  for (let i = 0; i < columns; i++) {
    // No ground stays on a slope of more than 70 degrees: the rock is bare there.
    const [here, next] = [placeOf(i, 0)[0], placeOf(i + 1, 0)[0]];
    if (isWall || Math.abs(run.crest(next) - run.crest(here)) > 2.7 * (next - here)) continue;
    for (let k = 0; k + 1 < ACROSS.length; k++) {
      const [a, b, c, d] = [corner(i, ACROSS[k]!), corner(i + 1, ACROSS[k]!), corner(i + 1, ACROSS[k + 1]!), corner(i, ACROSS[k + 1]!)];
      add(a, d, c, a, c, b);
    }
    // Plants stand just behind the place where it bends down.
    const [s, z] = placeOf(i + 0.5, 0.86 - 0.36 * step(1.6, 0.6, run.ground(((i + 0.5) / columns - 0.5) * length)[1] - run.ground(((i + 0.5) / columns - 0.5) * length)[0]));
    spots.push({ s, z, y: heightAt(s, z), area: 0.3 });
    if (isRidge) continue;
    // A small wall under the back edge closes what the next tile leaves open.
    const [a, b] = [corner(i, 0), corner(i + 1, 0)];
    // It leans in, so it does not lie on the back of the rock.
    const down = (one: Corner, k: number): Corner => {
      const [s, z] = placeOf(k, 0);
      return { ...one, at: bent.point(s, one.at.y - 0.12, z + 0.03), uv: [one.uv[0], one.uv[1] + 0.12] };
    };
    const back = (one: Corner, k: number): Corner => ({ ...one, n: new MATHS.Vector3(0, 0, -1).applyAxisAngle(new MATHS.Vector3(0, 1, 0), bent.turn(placeOf(k, 0)[0])) });
    const [e, f, g, h] = [back(a, i), back(b, i + 1), back(down(b, i + 1), i + 1), back(down(a, i), i)];
    add(e, f, g, e, g, h);
  }
  const geometry = new MATHS.BufferGeometry();
  for (const [key, width] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]] as const) geometry.setAttribute(key, new MATHS.Float32BufferAttribute(list[key], width));
  return { geometry, spots };
}
