/** Water that comes over the top, falls along its bed and stands in a small pool at the foot. */
import * as MATHS from "../../../maths/index.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { clamp, cloud, mix, step } from "./noise.ts";
import type { RunRock } from "./run.ts";
import type { Bent } from "./skin.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

const COLUMNS = 6;
/** Height of the rock at a place, seen from above. */
function topAt({ solid, run }: RunRock, s: number, z: number): number {
  const high = run.crest(s) + 0.3;
  for (let y = high; y > high - 1.6; y -= 0.05) if (solid(s, y, z) < 0) return y;
  return high - 1.6;
}
/** The face at a height, or -9 where there is none. */
function faceAt({ solid, front }: RunRock, s: number, y: number, from: number): number {
  for (let z = front + 2; z > from; z -= 0.05) if (solid(s, y, z) < 0) return z;
  return -9;
}

/** The line that the middle of the water follows: height, depth and how much it falls. */
function wayOf(rock: RunRock, half: number): [y: number, z: number, falls: number][] {
  const [from] = rock.run.ground(0);
  const way: [number, number, number][] = [];
  const across = [-0.5, 0, 0.5].map((side) => side * half);
  const lip = Math.max(...across.map((s) => faceAt(rock, s, rock.run.crest(0) - 0.75, from)));
  let y = rock.run.crest(0) - 0.01;
  for (let k = 0; k <= 5; k++) {
    const z = mix(from + 0.02, lip - 0.1, k / 5);
    y = Math.min(y, topAt(rock, 0, z) + 0.07);
    way.push([y, z, 0]);
  }
  // Once in the air it only goes further out.
  let z = lip + 0.05;
  const top = y - 0.12;
  for (let k = 0; k <= 11; k++) {
    const high = mix(top, 0.03, k / 11);
    const flight = 0.16 * Math.sqrt(Math.max(top - high, 0));
    z = Math.max(z, lip + 0.05 + flight, ...across.map((s) => faceAt(rock, s, high, from) + 0.06));
    way.push([high, z, 1]);
  }
  return way;
}

export function waterOf(rock: RunRock, bent: Bent, width: number): MATHS.BufferGeometry {
  const half = (width / 2) * 0.62;
  const way = wayOf(rock, half);
  const [position, uv, color, index] = [[] as number[], [] as number[], [] as number[], [] as number[]];
  let run = 0;
  way.forEach(([y, z, falls], row) => {
    if (row > 0) run += Math.hypot(y - way[row - 1]![0], z - way[row - 1]![1]);
    const down = clamp((row - 5) / (way.length - 6));
    for (let i = 0; i <= COLUMNS; i++) {
      const side = (i / COLUMNS) * 2 - 1;
      const s = side * half * (1 + 0.2 * down) + 0.07 * half * cloud(row, side * 2, 0, 2, 5) * (1 - side * side);
      const thick = (1 - side * side) * (falls > 0 ? 0.1 : 0.03) - Math.abs(side) ** 3 * 0.06;
      bent.point(s, y + (falls > 0 ? 0 : thick), z + (falls > 0 ? thick : 0)).toArray(position, position.length);
      uv.push(s, -run);
      const light = 0.86 + 0.2 * down + 0.1 * cloud(s * 3, row * 0.4, 0, 1, 6);
      color.push(light, light, light);
      if (row === 0 || i === 0) continue;
      const at = row * (COLUMNS + 1) + i;
      index.push(at - 1, at, at - COLUMNS - 1, at - COLUMNS - 1, at - 1 - COLUMNS - 1, at - 1);
    }
  });
  // The pool: a flat round sheet that thins out over the stones.
  const [first, foot] = [position.length / 3, way.at(-1)![1]];
  const around = 22;
  const middle = foot + half * 0.55;
  for (let ring = 0; ring < 3; ring++) {
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2;
      const far = (ring / 2) * half * (1.9 + 0.35 * cloud(Math.cos(angle) * 2, Math.sin(angle) * 2, 0, 1.1, 7));
      const [s, z] = [Math.cos(angle) * far * 1.25, middle + Math.sin(angle) * far * 0.8];
      bent.point(s, 0.055 - 0.035 * step(0.5, 1, ring / 2), z).toArray(position, position.length);
      uv.push(s, -z);
      const light = 0.95 - 0.16 * (ring / 2);
      color.push(light, light, light);
      if (ring === 0) continue;
      const [a, b] = [first + ring * around + i, first + ring * around + ((i + 1) % around)];
      if (ring > 1) index.push(a, a - around, b - around);
      index.push(a, ring > 1 ? b - around : first, b);
    }
  }
  const geometry = new MATHS.BufferGeometry();
  geometry.setAttribute("position", new MATHS.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new MATHS.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new MATHS.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Threads of falling water: they part and meet again, and none is a straight stripe. */
const falling = drawing(({ x, y, base: [r, g, b] }) => {
  const bend = noise.fbm(x, y, { across: 6, up: 2, octaves: 2 }).times(40);
  const thread = noise.fbm(x.plus(bend), y, { across: 26, up: 3, octaves: 3 });
  const torn = noise.fbm(x.plus(bend.times(0.5)), y, { across: 14, up: 9, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 210, up: 70, octaves: 2 });
  const white = thread.times(0.9).plus(0.4).plus(torn.times(0.6)).clamp();
  const light = white.times(0.26).plus(0.86).plus(fine.times(0.03));
  return [r.times(light), g.times(light), b.times(light), thread.times(0.25).plus(0.45).plus(torn.times(0.15)).plus(fine.times(0.012))];
});
const nothing = () => undefined;
export const waterTexture: TextureSpec = { metres: 2, reliefDepth: 0.02, pixel: falling, draw: nothing, relief: nothing, tuning: { wear: 0.1, gaps: 0.15 } };
