/** The large form of the cliff before it breaks along its joints: face, top, ledges, gullies, openings, ends. */
import { chance, clamp, cloud, mix, remembered, step } from "./noise.ts";

/**
 * The cliff is built straight and bent afterwards: s runs along the face, y up, z out of the rock. The foot of the face
 * is near z = 0, the back lies at z = -depth.
 */
export interface FormSettings {
  length: number;
  height: number;
  depth: number;
  stack: boolean;
  joins: boolean;
  /** Metres outwards per metre up. */
  lean: number;
  undercut: number;
  uneven: number;
  gullies: number;
  ledges: number;
  ledgeDepth: number;
  opening: "none" | "cave" | "arch";
  openingWidth: number;
  openingHeight: number;
  /** Middle of the opening along the face. */
  openingAt: number;
  worn: number;
}
/** Metres to the surface, roughly: negative in the rock. */
export type Form = (s: number, y: number, z: number) => number;

/** The larger of two numbers, with a round corner where they are nearly the same. */
function softMax(a: number, b: number, round: number): number {
  const near = Math.max(round - Math.abs(a - b), 0) / round;
  return Math.max(a, b) + near * near * round * 0.25;
}

export function opened(f: FormSettings, s: number, y: number, z: number): number {
  const inward = clamp(-z / f.depth);
  const cave = f.opening === "cave";
  // A cave gets low and narrow inside, an arch is widest at both of its mouths.
  const size = cave ? 1 - 0.55 * inward * inward : 0.86 + 0.5 * (inward - 0.5) ** 2;
  const half = (f.openingWidth / 2) * size;
  const top = f.openingHeight * size;
  const across = (s - f.openingAt - (cave ? inward * half * 0.5 : 0)) / half;
  const up = Math.max(y / top, 0);
  const open = (Math.sqrt(across * across + up * up * (0.55 + 0.45 * up)) - 1) * Math.min(half, top);
  return cave ? Math.max(open, -z - f.depth * 0.78) : open;
}

/** `seed` moves everything that is random. With `joins`, ledges are at the same height in every piece. */
export function createForm(f: FormSettings, seed: number): Form {
  const { length, height, depth, uneven } = f;
  const fixed = f.joins ? 5 : seed;
  const ledges = Array.from({ length: f.ledges }, (_, i) => ({ at: (height * (i + 1 + 0.22 * chance(i, 1, 0, fixed))) / (f.ledges + 1), seed: fixed + i * 91 }));
  const room = length * (f.joins ? 0.7 : 0.8);
  const gullies = Array.from({ length: f.gullies }, (_, i) => ({ at: ((i + 0.5 + 0.28 * chance(i, 2, 0, seed)) / f.gullies - 0.5) * room, wide: 0.75 + 0.3 * chance(i, 3, 0, seed) }));
  const cutOf = (s: number, y: number) => {
    let most = 0;
    for (const { at, wide } of gullies) {
      const half = (wide * (0.55 + (0.75 * y) / height) * Math.min(height, 6)) / 4;
      most = Math.max(most, 1 - Math.abs(s - at - 0.35 * cloud(at, y, 0, 1.6, seed)) / Math.max(half, 0.3));
    }
    return most;
  };
  const deepest = Math.min(depth * 0.42, 2.2);
  const wave = Math.min(1, depth / 3, height / 3);
  const steps = Math.min(f.ledgeDepth, (depth * 0.45) / Math.max(f.ledges, 1));

  const reach = Math.max(length, height, depth) + 1;
  const faceAt = remembered((s, y) => {
    let z = uneven * wave * (0.75 * cloud(s, y * 0.55, 3, 4.2, seed) + 0.3 * cloud(s, y * 0.8, 9, 1.7, seed));
    z += f.lean * (y - height * 0.3);
    z -= f.undercut * Math.min(1.5, height * 0.24, depth * 0.4) * Math.exp(-((y / (height * 0.2 + 0.2)) ** 2));
    for (const ledge of ledges) {
      const edge = ledge.at + 0.3 * wave * cloud(s, 0, 5, 3.4, ledge.seed);
      if (y > edge - 0.1) z -= steps * step(edge - 0.1, edge + 0.1, y) * clamp(0.85 + 0.6 * cloud(s, 0, 8, 2.8, ledge.seed), 0.25, 1.2);
    }
    if (gullies.length > 0) z -= deepest * (0.35 + (0.65 * y) / height) * Math.max(cutOf(s, y), 0);
    return z;
  }, reach);
  const topAt = remembered((s, z) => {
    const drop = gullies.length > 0 ? Math.max(cutOf(s, height), 0) * 0.16 : 0;
    return height * (0.96 - drop) + uneven * Math.min(height * 0.12, 0.8) * cloud(s, 21, z, 3.1, seed) - (f.stack ? 0.04 * height * ((s / length) ** 2 * 4) : 0);
  }, reach);
  const round = 0.12 + f.worn * 0.55;

  return (s, y, z) => {
    let value;
    if (f.stack) {
      const rise = clamp(y / height, 0, 1.2);
      const waist = f.undercut * 0.42 * Math.min(1, (1.4 * Math.min(length, depth)) / height) * Math.exp(-(((rise - 0.16) / 0.16) ** 2));
      const wide = 0.94 - 0.26 * rise ** 1.4 - waist + clamp(f.lean, -0.5, 0.35) * (rise - 0.4) * 0.8;
      const [a, b] = [(length / 2) * wide, (depth / 2) * wide];
      const shift = 0.1 * length * cloud(1, y, 2, height * 0.6, seed) * rise;
      value = (Math.hypot((s - shift) / a, (z + depth / 2) / b) - 1) * Math.min(a, b);
      value -= uneven * Math.min(0.45, length * 0.12) * cloud(s, y * 0.6, z, 1.9, seed);
    } else {
      value = z - faceAt(s, y);
      if (!f.joins) {
        // The ends broke off too, more at the top than at the foot.
        const end = length / 2 - (0.04 + 0.1 * clamp(y / height) ** 2) * Math.min(length, height * 2) * (1 + 0.5 * Math.sign(s) * chance(4, 4, 4, seed)) + 0.45 * uneven * wave * (cloud(s > 0 ? 40 : 80, y, z, 1.9, seed) - 0.6);
        value = softMax(value, Math.abs(s) - end, mix(0.5, 1.4, f.worn));
      }
    }
    value = softMax(value, y - topAt(s, z), round);
    return f.opening === "none" ? value : Math.max(value, -opened(f, s, y, z));
  };
}
