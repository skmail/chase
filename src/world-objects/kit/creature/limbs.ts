/** Paws and tails in clay. */
import type { Clay } from "../clay.ts";
import type { Skin } from "../shape.ts";
import type { Animal, Leg } from "../animal/species.ts";
import { mix, type V3, vec } from "../animal/skin.ts";

const Z = vec(0, 0, 1);

/** The paw below a leg. `f` is the scale of the paw and `s` that of the animal. */
export function addPad(clay: Clay, leg: Leg, f: number, s: number): void {
  // A round paw: the palm, and four toes in front of it.
  const fore = vec(Math.cos(leg.tip), Math.sin(leg.tip));
  const up = vec(-fore.y, fore.x);
  const foot = (x: number, y: number, z: number) => leg.coronet.clone().addScaledVector(fore, x * f).addScaledVector(up, y * f).addScaledVector(Z, z * f);
  clay.ball(foot(0.012, -0.012, 0), [0.05 * f, 0.034 * f, 0.046 * f], { axes: [fore, up, Z], melt: 0.035 * s });
  for (const [x, z] of [[0.062, 0.0165], [0.062, -0.0165], [0.046, 0.042], [0.046, -0.042]] as const) {
    clay.ball(foot(x, -0.02, z), [0.036 * f, 0.029 * f, 0.0185 * f], { axes: [fore, up, Z], melt: 0.008 * s });
  }
}

/** Toes of a bear, from the inside to the outside: across the paw, and how far back from the longest one. */
const BEAR_TOES = [[-0.062, 0.02], [-0.032, 0.004], [0, 0], [0.032, 0.007], [0.062, 0.026]] as const;
/** Bears turn their paws in a little. The hind one is a whole sole with a heel, the front one a broad palm. */
function bearPaw({ coronet, tip, isFront }: Leg, wide: number, s: number) {
  const inward = -Math.sign(coronet.z);
  const turn = isFront ? 0.2 : 0.08;
  const level = vec(Math.cos(tip), Math.sin(tip));
  const fore = level.clone().multiplyScalar(Math.cos(turn)).addScaledVector(Z, inward * Math.sin(turn));
  const up = vec(-level.y, level.x);
  const side = Z.clone().multiplyScalar(Math.cos(turn)).addScaledVector(level, -inward * Math.sin(turn));
  const at = (x: number, y: number, z: number) => coronet.clone().addScaledVector(fore, x * s).addScaledVector(up, y * s).addScaledVector(side, -inward * z * wide * s);
  return { at, axes: [fore, up, side] as const, reach: isFront ? 0.088 : 0.142 };
}
/** The paw of a bear, as broad as its leg. `wide` is 1 for a brown bear. */
export function addBearPad(clay: Clay, leg: Leg, wide: number, s: number): void {
  const { at, axes, reach } = bearPaw(leg, wide, s);
  const ball = (x: number, y: number, z: number, [a, b, c]: readonly [number, number, number], melt: number) => clay.ball(at(x, y, z), [a * s, b * s, c * wide * s], { axes, melt: melt * s });
  ball(0.012, -0.008, 0, [0.07, 0.041, 0.076], 0.04);
  if (!leg.isFront) {
    ball(-0.024, -0.012, 0, [0.05, 0.037, 0.056], 0.03);
    ball(0.075, -0.014, 0, [0.075, 0.035, 0.074], 0.03);
  }
  for (const [z, back] of BEAR_TOES) ball(reach - back, -0.018, z, [0.038, 0.031, 0.0195], 0.006);
}
/** Five long claws, bent a little, that touch the ground with their ends. */
export function addBearClaws(skin: Skin, leg: Leg, wide: number, s: number): void {
  const { at, reach } = bearPaw(leg, wide, s);
  const long = leg.isFront ? 0.056 : 0.04;
  for (const [z, back] of BEAR_TOES) {
    const x = reach - back + 0.026;
    skin.tube([[0, -0.012], [0.5, -0.014], [1, -0.041]].map(([t, y]) => at(x + long * t!, y!, z)), (t) => 0.0078 * s * (1 - 0.8 * t ** 1.6), { sides: 5 });
  }
}

/** The line of the tail: how far it is lifted, how far it rolls, and how much a tail that hangs swings up at its end. */
export function tailOf({ species, spine, scale, drop }: Animal, { length, raise, curl, swing = 1, thick }: { length: number; raise: number; curl: number; swing?: number; /** Half its thickness along it, for a tail that carries on the trunk. */ thick?: (t: number) => number }): (t: number) => V3 {
  const count = 48;
  const step = (length * scale) / count;
  const floorAt = (t: number) => (drop + Math.max(thick?.(t) ?? 0, 0.03) + 0.02) * scale;
  const line = [spine.at(species.tail.dock, Math.PI, -Math.max(thick?.(0) ?? 0, 0.045) * scale)];
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    // From straight back: down below 0.
    const first = mix(-1.5, -1.15, swing) + raise * mix(2.9, 2.55, swing);
    const own = first * Math.min(0.35 + t * 5, 1) + (1 - raise) * 1.5 * swing * Math.max(t - 0.3, 0) ** 1.4 + curl * 4 * Math.max(t - 0.35, 0) ** 1.3;
    const before = line[i - 1]!;
    const next = before.clone().add(vec(-Math.cos(own) * step, Math.sin(own) * step, 0));
    const floor = floorAt(t);
    if (next.y < floor) next.y = before.y + (floor - before.y) * 0.4;
    line.push(next);
  }
  return (t) => {
    const at = Math.min(Math.max(t, 0), 1) * count;
    const i = Math.min(Math.floor(at), count - 1);
    return line[i]!.clone().lerp(line[i + 1]!, at - i);
  };
}

/** `thick` 1 is the tail of a cat. A function gives it along the tail, for a brush. */
export function addTail(clay: Clay, { scale }: Animal, middle: (t: number) => V3, thick: number | ((t: number) => number), form: (t: number) => readonly [high: number, wide: number] = () => [1, 1]): number {
  const part = clay.part(0.04 * scale);
  const count = 28;
  clay.run(Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const way = middle(Math.min(t + 0.02, 1)).sub(middle(Math.max(t - 0.02, 0))).normalize();
    const up = vec(-way.y, way.x).normalize();
    const size = (typeof thick === "number" ? thick : thick(t)) * scale * (0.056 - 0.014 * t) * (t > 0.9 ? Math.sqrt(1 - ((t - 0.9) / 0.1) ** 2 * 0.75) : 1);
    const [high, wide] = form(t);
    return { at: middle(t), up, side: Z, over: size * high, under: size * high, half: size * wide };
  }));
  return part;
}
