/** The skeleton of a frog in its pose. The length from the snout to the end of the back is 1, x goes ahead, z to the right. */
import { clamp, mix, type V3, vec } from "../../../kit/animal.ts";

export const POSES = ["sitting", "alert", "flat", "crawling"] as const;
export const SNOUTS = ["round", "pointed", "blunt", "shovel"] as const;
export interface Body {
  pose: (typeof POSES)[number]; upright: number; fat: number; paunch: number; hips: number; hump: number; waist: number;
  headWide: number; headLong: number; headHigh: number; snout: (typeof SNOUTS)[number]; look: number;
  thigh: number; shank: number; foot: number; legThick: number; calf: number; arm: number; armThick: number; stance: number; knees: number;
}
/** The middle line of the body at one place, with its two axes. */
export interface Section { at: V3; along: V3; up: V3; over: number; under: number; half: number }
const TABLE = [
  // from the end of the back to the snout: place, over, under, half
  [0, 0.028, 0.03, 0.045], [0.04, 0.06, 0.06, 0.085], [0.12, 0.112, 0.105, 0.138], [0.26, 0.162, 0.152, 0.188], [0.42, 0.182, 0.188, 0.218], [0.56, 0.154, 0.168, 0.208],
  [0.67, 0.125, 0.135, 0.188], [0.78, 0.118, 0.1, 0.19], [0.86, 0.105, 0.082, 0.168], [0.93, 0.084, 0.07, 0.126], [0.972, 0.066, 0.056, 0.095], [1, 0.042, 0.038, 0.062],
] as const;
/** Widths of the last three rows for each kind of snout, and how far it goes ahead. */
const NOSE: Record<Body["snout"], readonly [wide: number, high: number, ahead: number]> = { round: [1, 1, 0], pointed: [0.68, 0.86, 0.035], blunt: [1.32, 1.2, -0.02], shovel: [1.05, 0.62, 0.03] };
export const NECK = 0.67;
/** How steep trunk and head stand, and how high the end of the back is. */
const STAND: Record<Body["pose"], readonly [trunk: number, head: number, height: number]> = { sitting: [0.44, 0.02, 0.09], alert: [0.88, 0.32, 0.075], flat: [0.12, 0.05, 0.115], crawling: [0.3, 0.12, 0.13] };

export interface Limb { root: V3; joint: V3; end: V3; palm: V3; way: V3 }
export interface Frame { sections: Section[]; at: (t: number) => Section; hind: readonly [Limb, Limb]; front: readonly [Limb, Limb]; lengths: { thigh: number; shank: number; tarsus: number; upper: number; fore: number } }

/** Two bones between two places. Too far apart, the end comes nearer. */
export function bend(root: V3, end: V3, first: number, second: number, pole: V3): { joint: V3; end: V3 } {
  const way = end.clone().sub(root);
  const far = clamp(way.length(), Math.abs(first - second) + 0.02, (first + second) * 0.985);
  way.normalize();
  const along = (far * far + first * first - second * second) / (2 * far);
  const out = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
  return { joint: root.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(first * first - along * along, 0))), end: root.clone().addScaledVector(way, far) };
}

function sectionsOf(p: Body): Section[] {
  const [trunk, head, height] = STAND[p.pose];
  const steep = clamp(trunk * mix(0.5, 1.5, p.upright), 0, 1.15);
  const nose = NOSE[p.snout];
  const place = vec(-0.5 * Math.cos(steep), height, 0);
  let last = 0;
  return TABLE.map(([t, over, under, half], i) => {
    const isHead = t > NECK;
    const tip = clamp((t - 0.86) / 0.1, 0, 1);
    const pitch = mix(steep, mix(head * mix(0.6, 1.4, p.upright) + p.look * 0.5, steep, 0.25), clamp((t - 0.5) / 0.25, 0, 1));
    const along = vec(Math.cos(pitch), Math.sin(pitch), 0);
    const step = (t - last) * (isHead ? p.headLong : 1) + (i === TABLE.length - 1 ? nose[2] : 0);
    last = t;
    place.addScaledVector(along, step);
    const middle = Math.exp(-(((t - 0.42) / 0.24) ** 2));
    const back = Math.exp(-(((t - 0.28) / 0.14) ** 2));
    const wide = isHead ? p.headWide * mix(1, nose[0], tip) : mix(mix(p.hips, p.headWide, clamp((t - 0.3) / 0.37, 0, 1)), p.fat, middle) * (1 - p.waist * 0.3 * Math.exp(-(((t - 0.18) / 0.1) ** 2)));
    return { at: place.clone(), along, up: vec(-along.y, along.x, 0), half: half * wide, over: over * (isHead ? p.headHigh * mix(1, nose[1], tip) : mix(1, p.fat, 0.4 * middle)) * (1 + 0.3 * p.hump * back), under: under * (isHead ? p.headHigh * mix(1, nose[1], tip) : 1 + (p.fat * mix(0.7, 1.35, p.paunch) - 1) * middle) };
  });
}

/** `luck` from -1 to 1 for each limb: no frog sets its four feet down in a mirror. */
export function frameOf(p: Body, luck: readonly number[] = [0, 0, 0, 0]): Frame {
  const sections = sectionsOf(p);
  // The place of a row is the same share of the way, however long the head is.
  const at = (t: number): Section => {
    const i = Math.max(TABLE.findIndex(([own]) => own >= t), 1);
    const [a, b] = [sections[i - 1]!, sections[i]!];
    const u = clamp((t - TABLE[i - 1]![0]) / (TABLE[i]![0] - TABLE[i - 1]![0]), 0, 1);
    return { at: a.at.clone().lerp(b.at, u), along: a.along.clone().lerp(b.along, u).normalize(), up: a.up.clone().lerp(b.up, u).normalize(), over: mix(a.over, b.over, u), under: mix(a.under, b.under, u), half: mix(a.half, b.half, u) };
  };
  // The belly of a fat frog lies on the ground and not under it.
  const low = Math.min(...sections.slice(0, 8).map(({ at: { y }, under, up }) => y - under * up.y));
  for (const section of sections) section.at.y += Math.max(0.012 - low, 0);
  const lengths = { thigh: 0.43 * p.thigh, shank: 0.45 * p.shank, tarsus: 0.24 * p.foot, upper: 0.2 * p.arm, fore: 0.23 * p.arm };
  const [hip, chest] = [at(0.13), at(0.6)];
  const thick = 0.03 * p.legThick;
  const hindOf = (side: 1 | -1): Limb => {
    const root = hip.at.clone().addScaledVector(hip.up, 0.01).add(vec(0, 0, side * hip.half * 0.62));
    const climbs = p.pose === "crawling" ? 1 : 0;
    // The heel lies behind and beside the hip, so the knee stands out of the flank and the thigh is seen.
    const room = 1 + 1.1 * Math.max(p.legThick - 1, 0);
    const wide = side * (hip.half * 0.62 + 0.12 * room + 0.08 * p.stance + climbs * 0.08);
    const wish = vec(root.x - 0.1 * room - climbs * 0.12 * side, thick * 0.9 + 0.012, wide);
    const solved = bend(root, wish, lengths.thigh, lengths.shank, vec(0.85, 0.02 + 0.6 * p.knees, side * (0.75 + 0.5 * p.stance)));
    solved.end.y = Math.max(solved.end.y, thick * 0.9 + 0.012);
    const turn = 0.45 + 0.3 * p.stance + 0.13 * luck[side > 0 ? 0 : 1]!;
    const way = vec(Math.cos(turn), 0, side * Math.sin(turn));
    return { root, ...solved, palm: solved.end.clone().addScaledVector(way, lengths.tarsus).setY(0.016), way };
  };
  const frontOf = (side: 1 | -1): Limb => {
    const root = chest.at.clone().addScaledVector(chest.up, -chest.under * 0.35).add(vec(0, 0, side * chest.half * 0.74));
    const reach = lengths.upper + lengths.fore;
    const down = Math.max(root.y - 0.02, 0);
    const out = Math.sqrt(Math.max((reach * 0.86) ** 2 - down * down, 0.0025));
    const wish = vec(root.x + out * 0.55 + 0.02, 0.02, root.z + side * out * (0.35 + 0.5 * p.stance));
    const solved = bend(root, wish, lengths.upper, lengths.fore, vec(-0.7, 0.2, side * 0.9));
    const way = vec(0.8, 0, side * (0.1 - 0.35 * (1 - p.stance)) + 0.12 * luck[side > 0 ? 2 : 3]!).normalize();
    // A short arm of an upright frog does not come to the ground: then its hand hangs.
    const low = solved.end.y < 0.05;
    return { root, ...solved, palm: solved.end.clone().addScaledVector(way, 0.035).setY(low ? 0.014 : solved.end.y - 0.02), way };
  };
  return { sections, at, hind: [hindOf(1), hindOf(-1)], front: [frontOf(1), frontOf(-1)], lengths };
}
