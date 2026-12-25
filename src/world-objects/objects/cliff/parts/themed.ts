/** What people and time leave on a cliff: a climbing way of iron steps, a carved sign, dead roots. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { Skin } from "../../../kit/shape.ts";
import { opened } from "./form.ts";
import { clamp, mix } from "./noise.ts";
import { frontOf } from "./placed.ts";
import type { Rock } from "./rock.ts";
import type { Bent } from "./skin.ts";

/** A place along the face that has rock behind it, away from an opening. */
function freeAt(rock: Rock, side: number): number {
  const { length, opening, openingWidth, openingAt } = rock.settings;
  const s = side * length * 0.27;
  if (opening === "none" || Math.abs(opened(rock.settings, s, 0.1, 0)) > 0.8 && opened(rock.settings, s, 0.1, 0) > 0) return s;
  return clamp(openingAt + side * (openingWidth / 2 + 0.9), -length * 0.42, length * 0.42);
}

/** Thick rock, not the edge of a thin plate. */
const holds = (rock: Rock, s: number, y: number, z: number) => [0.35, 0.7, 1.1].every((deep) => [0.25, 0, -0.35, -0.8].every((up) => rock.solid(s, y + up, z - deep) < 0));

/** Bent iron steps in a row up the face, as on a climbing way. */
export function ironWay(rock: Rock, bent: Bent, amount: number, detail: number, rng: Rng): Skin {
  const skin = new Skin();
  const { height, depth, length, opening, openingWidth } = rock.settings;
  // Beside a wide opening in a short cliff there is only a thin pillar left, or nothing.
  if (opening !== "none" && length - openingWidth < 2) return skin;
  const s = freeAt(rock, 1);
  const apart = mix(0.6, 0.32, amount);
  const wide = 0.2;
  const out = 0.16;
  for (let y = 0.35 + rock.ground(s, 0.2); y < height * (depth < 1.3 ? 0.55 : 0.9); y += apart) {
    const along = s + rng.range(-0.02, 0.02);
    const fronts = [-wide, wide].map((side) => frontOf(rock, along + side, y));
    if (fronts[0] === null || fronts[1] === null) continue;
    const [left, right] = fronts as [number, number];
    const front = Math.max(left, right) + out;
    if (front - Math.min(left, right) > 0.8 || !holds(rock, along - wide, y, left) || !holds(rock, along + wide, y, right)) continue;
    const path = [[-wide, left - 0.35], [-wide, front - 0.04], [-wide + 0.04, front], [wide - 0.04, front], [wide, front - 0.04], [wide, right - 0.35]] as const;
    skin.tube(path.map(([side, z]) => bent.point(along + side, y, z)), () => 0.012, { sides: Math.max(5, Math.round(8 * detail)) });
  }
  return skin;
}

/** A ring and rays, cut proud of the rock around it. It follows the face. */
export function carving(rock: Rock, bent: Bent, amount: number, detail: number): Skin {
  const skin = new Skin();
  const { height, length } = rock.settings;
  const s = freeAt(rock, -1);
  const radius = clamp(Math.min(height * 0.16, length * 0.12) * (0.8 + amount * 0.5), 0.18, 0.8);
  const middle = clamp(1.7, height * 0.45, height * 0.62);
  const line = (points: readonly (readonly [number, number])[], thick: number) => {
    const path = points.flatMap(([a, b]) => {
      const z = frontOf(rock, s + a * radius, middle + b * radius);
      return z === null || !holds(rock, s + a * radius, middle + b * radius, z) ? [] : [bent.point(s + a * radius, middle + b * radius, z - thick * 0.15)];
    });
    if (path.length > 2) skin.tube(path, () => thick, { sides: Math.max(5, Math.round(8 * detail)) });
  };
  const around = Math.max(12, Math.round(30 * detail));
  const ring = (size: number, turns: number) => Array.from({ length: Math.round(around * turns) + 1 }, (_, i) => {
    const angle = (i / around) * Math.PI * 2;
    const far = size * (turns > 1 ? i / (around * turns) : 1);
    return [Math.cos(angle) * far, Math.sin(angle) * far] as const;
  });
  line(ring(0.62, 2.5).slice(2), Math.max(radius * 0.06, 0.028));
  line(ring(1, 1), Math.max(radius * 0.07, 0.032));
  return skin;
}

/** Roots of a tree that died at the edge. They hang down over the face. */
export function deadRoots(rock: Rock, bent: Bent, amount: number, detail: number, rng: Rng): Skin {
  const skin = new Skin();
  const { height, depth } = rock.settings;
  const s = freeAt(rock, -1);
  const count = 2 + Math.round(amount * 4);
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`root ${i}`);
    const thick = own.range(0.025, 0.055) * clamp(height / 3, 0.5, 1.4);
    let along = s + (i - count / 2) * 0.16;
    const path: MATHS.Vector3[] = [];
    const deep = Math.min(depth * 0.5, 1.2);
    // It starts in the rock behind the edge, and follows the face from there.
    const start = height * own.range(0.66, 0.84);
    const first = frontOf(rock, along, start);
    if (first === null || !holds(rock, along, start, first)) continue;
    path.push(bent.point(along, start, first - Math.min(deep, 0.3)));
    const long = height * own.range(0.25, 0.5);
    for (let k = 0; k <= 9; k++) {
      along += own.range(-0.09, 0.09);
      const y = start - (k / 9) * long;
      const z = frontOf(rock, along, y);
      if (z === null || y < 0.1) break;
      path.push(bent.point(along, y, z + thick * 0.5));
    }
    if (path.length > 3) skin.tube(path, (t) => thick * (1 - 0.8 * t), { sides: Math.max(5, Math.round(9 * detail)) });
  }
  return skin;
}
