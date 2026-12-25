/** The heads as flat shapes, from which their picture is taken: they grow along +x, spread along z, and y is up. */
import type { Rng } from "../../../kit/rng.ts";
import type { Pressed } from "../../../kit/spray.ts";
import type { Kind } from "./kinds.ts";

type Rgb = readonly [number, number, number];
interface Flat { position: number[]; color: number[] }
interface Blade { x: number; z: number; y: number; turn: number; long: number; half: number; bend: number; tint: Rgb; steps?: number; /** 0 is a thread of even width, 1 a grain. */ round: number }

/** One thin thing with a soft tip: a thread, a branch or a grain. Returns points along it. */
function addBlade({ position, color }: Flat, { x, z, y, turn, long, half, bend, tint, steps = 5, round }: Blade): (t: number) => { x: number; z: number; turn: number } {
  const at = (t: number) => {
    const angle = turn + bend * t * 0.5;
    return { x: x + Math.cos(angle) * long * t, z: z + Math.sin(angle) * long * t, turn: turn + bend * t };
  };
  const row = (i: number) => {
    const t = i / steps;
    const p = at(t);
    const w = half * (round > 0.5 ? Math.sin(Math.PI * Math.min(0.12 + t * 0.88, 0.985)) ** 0.8 : 1 - 0.55 * t);
    const [sin, cos] = [Math.sin(p.turn) * w, Math.cos(p.turn) * w];
    return [[p.x + sin, y, p.z - cos], [p.x, y + half, p.z], [p.x - sin, y, p.z + cos]] as const;
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [row(i), row(i + 1)];
    const light = 0.88 + (0.24 * i) / steps;
    for (const k of [0, 1] as const) {
      for (const corner of [a[k], b[k], b[k + 1]!, a[k], b[k + 1]!, a[k + 1]!]) {
        position.push(...corner);
        for (const part of tint) color.push(part * light * (k === 0 ? 0.95 : 1.04));
      }
    }
  }
  return at;
}
const shade = ([r, g, b]: Rgb, by: number): Rgb => [r * by, g * by, b * by];

/** A plume: thin branches that all sweep forwards, with hundreds of silky spikelets. Air stays between them. */
function plume(made: Flat, long: number, wide: number, tint: Rgb, rng: Rng): void {
  const axis = addBlade(made, { x: 0, z: 0, y: 0, turn: 0, long: long * 0.9, half: long * 0.004, bend: 0.04, tint: shade(tint, 0.85), steps: 10, round: 0 });
  const branches = 38;
  for (let i = 0; i < branches; i++) {
    const t = i / branches;
    const side = i % 2 === 0 ? 1 : -1;
    const from = axis(0.02 + t * 0.95);
    const reach = Math.min(long * wide * (0.55 + 0.95 * Math.sin(Math.PI * (0.12 + 0.72 * t))) * rng.range(0.6, 1.05), long * 0.99 - from.x);
    const turn = side * rng.range(0.22, 0.5) * (1 - 0.45 * t);
    const branch = addBlade(made, { ...from, y: rng.range(0, long * 0.03), turn, long: reach, half: long * 0.0014, bend: -side * rng.range(0, 0.45), tint: shade(tint, 0.85), round: 0 });
    const grains = Math.round(5 + 11 * (reach / (long * wide)));
    for (let k = 0; k < grains; k++) {
      const p = branch(0.2 + (0.8 * k) / grains);
      addBlade(made, { x: p.x, z: p.z, y: rng.range(long * 0.01, long * 0.06), turn: p.turn + rng.range(-0.4, 0.4), long: Math.min(long * rng.range(0.03, 0.065), long * 1.02 - p.x), half: long * rng.range(0.0018, 0.0034), bend: rng.range(-0.5, 0.5), tint: shade(tint, rng.range(0.8, 1.2)), steps: 4, round: 1 });
    }
  }
}

/** Brown oval spikelets, some at the stem and some on branches of their own. */
function cluster(made: Flat, long: number, wide: number, tint: Rgb, rng: Rng): void {
  const count = 11;
  for (let i = 0; i < count; i++) {
    const turn = ((i + 0.5) / count - 0.5) * 2 * Math.atan(wide * 0.46) + rng.range(-0.02, 0.02);
    const reach = long * (i % 2 === 0 ? rng.range(0.5, 0.74) : rng.range(0.12, 0.4));
    const branch = addBlade(made, { x: 0, z: 0, y: 0, turn, long: reach, half: long * 0.0045, bend: rng.range(-0.08, 0.08), tint: shade(tint, 0.95), round: 0 });
    const p = branch(0.98);
    const size = long * rng.range(0.16, 0.21);
    const y = long * rng.range(0.03, 0.2);
    const body = addBlade(made, { x: p.x, z: p.z, y, turn: p.turn, long: size, half: size * 0.11, bend: 0, tint: shade(tint, 0.62), steps: 7, round: 1 });
    // Scales like those of a tiny cone.
    for (let k = 0; k < 16; k++) {
      const q = body(0.02 + (k / 16) * 0.8);
      const off = ((k % 3) - 1) * size * 0.055;
      addBlade(made, { x: q.x, z: q.z + off, y: y + size * 0.2 + (16 - k) * size * 0.01, turn: q.turn + ((k % 3) - 1) * 0.12, long: size * 0.2, half: size * 0.036, bend: 0, tint: shade(tint, rng.range(0.85, 1.2)), steps: 3, round: 1 });
    }
  }
}

/** Slim spikes of seeds that sit on the upper stem and nod. */
function spikes(made: Flat, long: number, wide: number, tint: Rgb, rng: Rng): void {
  const axis = addBlade(made, { x: 0, z: 0, y: 0, turn: 0, long: long * 0.8, half: long * 0.007, bend: 0.03, tint: shade(tint, 0.9), steps: 8, round: 0 });
  for (let i = 0; i < 6; i++) {
    const from = axis(i / 5);
    const side = i % 2 === 0 ? 1 : -1;
    const turn = i === 5 ? 0 : side * rng.range(0.25, 0.42);
    const [size, start] = [long * rng.range(0.2, 0.27), i === 5 ? 0 : long * wide * 0.12];
    const stalk = addBlade(made, { ...from, y: 0, turn, long: Math.max(start, long * 0.01), half: long * 0.005, bend: 0, tint: shade(tint, 0.9), round: 0 });
    const foot = stalk(1);
    const middle = addBlade(made, { ...foot, y: long * 0.01, turn, long: size, half: long * 0.016, bend: side * 0.25, tint: shade(tint, 0.75), steps: 6, round: 1 });
    for (let k = 0; k < 26; k++) {
      const p = middle(0.04 + (k / 26) * 0.88);
      addBlade(made, { x: p.x, z: p.z, y: rng.range(long * 0.02, long * 0.04), turn: p.turn + (k % 2 === 0 ? 1 : -1) * rng.range(0.3, 0.8), long: long * 0.034, half: long * 0.0075, bend: 0, tint: shade(tint, rng.range(0.75, 1.25)), steps: 3, round: 1 });
    }
  }
}

/** A part of the umbrella: long green threads from one point, each with a few brown grains near its end. */
function threads(made: Flat, long: number, wide: number, green: Rgb, tint: Rgb, rng: Rng): void {
  const count = 21;
  for (let i = 0; i < count; i++) {
    const turn = ((i + 0.5) / count - 0.5) * 2 * Math.atan(wide * 0.4) + rng.range(-0.01, 0.01);
    const reach = long * rng.range(0.8, 0.985);
    const thread = addBlade(made, { x: 0, z: 0, y: rng.range(0, long * 0.03), turn, long: reach, half: long * 0.0036, bend: rng.range(-0.05, 0.05), tint: shade(green, rng.range(0.85, 1.18)), steps: 9, round: 0 });
    for (let k = 0; k < 1 + (i % 2); k++) {
      const p = thread(rng.range(0.66, 0.86));
      addBlade(made, { x: p.x, z: p.z, y: long * 0.03, turn: p.turn + rng.range(-0.5, 0.5), long: long * 0.035, half: long * 0.005, bend: 0, tint: shade(tint, rng.range(0.85, 1.15)), steps: 3, round: 1 });
    }
  }
}

/** One head as a picture. `long` is a little less than the length of the picture, so its tips stay inside. */
export function pressHead(head: Kind["head"], long: number, wide: number, brown: Rgb, rng: Rng): Pressed[] {
  const [own, green]: Flat[] = [{ position: [], color: [] }, { position: [], color: [] }];
  if (head === "plume") plume(own!, long, wide, brown, rng);
  else if (head === "cluster") cluster(own!, long, wide, brown, rng);
  else if (head === "spikes") spikes(own!, long, wide, brown, rng);
  else if (head === "umbrella") threads(green!, long, wide, [1, 1, 1], [1.12, 0.88, 1], rng);
  return [{ ...own!, own: true }, green!];
}
