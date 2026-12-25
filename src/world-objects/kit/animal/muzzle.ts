/** Eyes with lids in the sockets of a predator's head, and the line between its lips. The head itself is in skull.ts. */
import type { Skin, Tint } from "../shape.ts";
import { lit } from "./face.ts";
import { clamp, mix, smooth, type Spine, type V3 } from "./skin.ts";
import type { SkullForm, Socket } from "./skull.ts";
import type { Animal } from "./species.ts";

/** The skin under a point of the socket, seen from the front of the eye: metres along the opening and up from its middle. */
function underEye(spine: Spine, { middle, along, up }: Socket, start: readonly [number, number]): (x: number, y: number) => { at: V3; key: number; level: number } {
  let [key, angle] = start;
  const flat = (p: Readonly<V3>): [number, number] => {
    const rel = p.clone().sub(middle);
    return [rel.dot(along), rel.dot(up)];
  };
  return (x, y) => {
    for (let i = 0; i < 9; i++) {
      const [a, b] = flat(spine.at(key, angle));
      if (Math.hypot(a - x, b - y) < 2e-5) break;
      const [c, d] = flat(spine.at(key + 0.03, angle));
      const [e, f] = flat(spine.at(key, angle + 0.01));
      const [ka, kb, ta, tb] = [(c - a) / 0.03, (d - b) / 0.03, (e - a) / 0.01, (f - b) / 0.01];
      const det = ka * tb - ta * kb || 1e-9;
      key += clamp(((x - a) * tb - (y - b) * ta) / det, -0.6, 0.6);
      angle += clamp(((y - b) * ka - (x - a) * kb) / det, -0.2, 0.2);
    }
    return { at: spine.at(key, angle), key, level: -Math.cos(angle) };
  };
}

export interface LidLook {
  /** The coat at a place of the head, and the bare edge of the lids. */
  fur: (key: number, level: number) => Tint;
  rim: Tint;
  sides: number;
  /** 1 for a real eye, more for a drawn one. */
  big: number;
  /** For a calm look: the upper lid lies over a part of the iris, and the ball lies deeper in the head. */
  calm?: Calm;
}
export interface Calm {
  /** How far the upper lid comes down, as a part of the half height of the opening. */
  cover: number;
  /** Half the width of iris and pupil, as parts of the half width of the opening. */
  iris: number;
  pupil: number;
  /** How dark the line around the iris is, 0 to 1. A pale iris needs it most. */
  ring: number;
  /** For the level pupil of goat and sheep, a bar with round ends: half its height, as a part of the half width of the opening. */
  slit?: number;
}

/** The row of the iris where a level pupil ends. */
const SLIT = 0.54;

/** A ball in its socket. The lids lie on the ball, and flow out into the skin. +z is 1 and -z is -1. */
export function addLidEye(coat: Skin, eye: Skin, animal: Animal, skull: SkullForm, left: number, { fur, rim, sides, big, calm }: LidLook): void {
  const { spine, species, headKey } = animal;
  const { half, high } = species.skull!.eye;
  const socket = skull.socket(left);
  const { middle, out, along, up } = socket;
  const size = skull.size * big;
  const [a, b] = [half * size, high * size];
  const ball = a * 1.22;
  const centre = middle.clone().addScaledVector(out, -ball * (calm ? 0.7 : 0.62));
  const place = (x: number, y: number, z: number) => centre.clone().addScaledVector(along, x).addScaledVector(up, y).addScaledVector(out, z);
  const onBall = (x: number, y: number, lift: number) => place(x, y, Math.sqrt(Math.max(ball * ball - x * x - y * y, (ball * 0.2) ** 2)) + lift);
  const skin = underEye(spine, socket, [headKey(species.eye.at), Math.PI - left * species.eye.turn]);
  // An almond: the upper lid is a higher arch than the lower one, and the inner corner is drawn out a little.
  const opening = (turn: number): [number, number] => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    // A lid that hangs over the iris is flatter in its middle, and falls to the outer corner.
    if (calm && s > 0) return [a * c * (c < 0 ? 1.1 : 1), b * (1.06 - calm.cover) * s ** 0.85 * (1 - 0.1 * c) - (c < 0 ? b * 0.16 * c * c : 0)];
    return [a * c * (c < 0 ? 1.1 : 1), b * (s > 0 ? 1.06 : 0.9) * Math.sign(s) * Math.abs(s) ** 1.12 * (1 - 0.12 * c * c) - (c < 0 ? b * 0.16 * c * c : 0)];
  };
  // Lines run once around, counter-clockwise seen from outside, on both sides of the head.
  const way = along.clone().cross(up).dot(out) > 0 ? 1 : -1;
  const turns = Array.from({ length: sides }, (_, i) => (i / sides) * Math.PI * 2 * way);
  const tintOf = new Map<V3, Tint>();
  const dyed = (p: V3, tint: Tint) => {
    tintOf.set(p, tint);
    return p;
  };
  const ringsOf = sides > 10 ? [2.3, 2.05, 1.85, 1.66, 1.48, 1.32, 1.18, 1.07, 1, 0.955] : [2.1, 1.4, 1];
  const thick = a * 0.1;
  coat.loft(ringsOf.map((r) =>
    turns.map((turn) => {
      const [x0, y0] = opening(turn);
      const upper = smooth(-0.3, 0.7, Math.sin(turn));
      // Rings grow by the same distance to all sides, so they are rounder than the opening.
      const more = (r - 1) * a;
      const [x, y] = [x0 + Math.cos(turn) * more, y0 + Math.sin(turn) * more * 0.92];
      const lid = onBall(x, y, thick * mix(0.75, 1.15, upper) * smooth(0.95, 1.06, r));
      const { at: under, key, level } = skin(x, y);
      const own = fur(key, level);
      // The lid lies on the ball as far as the ball stands out, and then on the skin.
      const [high0, high1] = [lid.clone().sub(middle).dot(out), under.clone().sub(middle).dot(out) + a * mix(0.06, -0.06, smooth(2, 2.3, r))];
      const share = clamp(0.5 + (high1 - high0) / (0.5 * a));
      const height = r < 1.1 ? high0 : mix(high0, high1, share) + 0.1 * a * share * (1 - share);
      const shade = smooth(1.1, mix(mix(1.34, 1.62, upper), 1.6, Math.max(-Math.cos(turn), 0)), r);
      const tint: Tint = [mix(rim[0], own[0], shade), mix(rim[1], own[1], shade), mix(rim[2], own[2], shade)];
      return dyed(lid.addScaledVector(out, height - high0), r < 1 ? lit(rim, 0.5) : tint);
    })
  ), { crease: 80, ends: [false, false], tint: (p) => tintOf.get(p as V3) ?? rim });

  // The iris nearly fills the opening. Its upper part lies in the shadow of the lid.
  const [iris, pupil] = calm ? [a * calm.iris, a * calm.pupil] : [Math.min(b * 1.3, a * 0.8), b * 0.66];
  // Both eyes look at the same thing ahead, and not straight out of their sockets.
  const inward = -0.17 * a;
  const rows = sides > 10 ? [1.3, 1.1, 0.98, 0.85, 0.72, 0.62, 0.54, 0.46, 0.38, 0.24, 0.1] : calm?.slit ? [1.3, 0.8, SLIT, 0.2] : [1.3, 0.8, 0.4];
  eye.loft(rows.map((r) =>
    turns.map((turn) => {
      const white = smooth(0.98, 1.3, r);
      const [x0, y0] = opening(turn);
      const wide = mix(iris * Math.min(r, 1), Math.max(iris, Math.hypot(x0, y0) * 1.1), white);
      if (calm?.slit && r < 1) {
        // Rows inside follow the bar, and those outside go over into the round edge of the iris.
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const bar = [Math.sign(c) * Math.abs(c) ** 0.6 * pupil, Math.sign(s) * Math.abs(s) ** 0.6 * a * calm.slit] as const;
        const out = clamp((r - SLIT) / (1 - SLIT));
        const part = Math.min(r / SLIT, 1);
        const [x, y] = [mix(bar[0] * part, c * iris, out) + inward, mix(bar[1] * part, s * iris, out)];
        const tone = r <= SLIT ? 0.045 : mix(mix(0.5, 0.86, smooth(0.05, 0.4, out)), 0.24 * (1 - calm.ring), smooth(0.7, 1, out));
        const base = tone * (1 - 0.6 * smooth(-0.2 * b, (1.06 - calm.cover) * b, y));
        return dyed(onBall(x, y, 0), [base, base * 0.95, base * 0.9]);
      }
      const [x, y] = [Math.cos(turn) * wide + inward * (1 - white), Math.sin(turn) * wide];
      const inside = 1 - smooth(pupil * 0.92, pupil * 1.1, wide);
      const line = calm ? mix(mix(1.12, 0.8, smooth(pupil, iris * 0.7, wide)), 0.24 * (1 - calm.ring), smooth(iris * 0.66, iris * 0.97, wide)) : mix(1.05, 0.24, smooth(iris * 0.78, iris, wide));
      const base = mix(line, 0.05, inside) * (1 - (calm ? 0.72 * smooth(-0.35 * b, (1.06 - calm.cover) * b, y) : 0.5 * smooth(-0.1 * b, 0.9 * b, y)));
      return dyed(onBall(x, y, 0), [base, base * 0.95, base * 0.9]);
    })
  ), { crease: 80, ends: [false, true], tint: (p) => tintOf.get(p as V3) ?? [0.05, 0.05, 0.05] });
  if (sides <= 10) return;
  if (calm) {
    // The light of the sky is soft: it fades into the iris.
    const glint = (r: number) => turns.filter((_, i) => i % 3 === 0).map((turn) => onBall(inward - way * iris * 0.3 + Math.cos(turn) * r * iris, b * 0.2 + Math.sin(turn) * r * iris * 0.8, a * 0.01));
    const lights = [0.4, 0.62, 1.7, 2.6] as const;
    eye.loft([0.2, 0.15, 0.1, 0.05].map(glint), { crease: 80, ends: [false, true], tint: (_, t) => { const light = lights[Math.min(Math.round(t * 3), 3)]!; return [light, light * 1.12, light * 1.3]; } });
    return;
  }
  // One small light of the sky, on the same side of both eyes.
  const spot = (r: number) => turns.filter((_, i) => i % 3 === 0).map((turn) => onBall(inward - way * iris * 0.34 + Math.cos(turn) * r * iris, b * 0.36 + Math.sin(turn) * r * iris * 0.85, a * 0.012));
  eye.loft([spot(0.15), spot(0.08)], { crease: 80, ends: [false, true], tint: () => [2.6, 3.2, 4] });
}

/** The dark line under the edge of the upper lip: from the corner of the mouth to the front, over the middle, and back on the other side. */
export function addLips(coat: Skin, { spine, species, keys: { poll, nose } }: Animal, skull: SkullForm, tint: Tint): V3 {
  const seam = (9.45 / 28) * Math.PI;
  const from = poll + 1 + species.skull!.corner;
  const count = 15;
  const { size } = skull;
  const side = (left: number) => Array.from({ length: count }, (_, i) => spine.at(mix(from, nose, (i / (count - 1)) ** 0.8), left * seam, mix(-0.0014, 0.0005, smooth(count - 4, count - 1, i)) * size));
  const [right, near] = [side(-1), side(1).reverse()];
  const [a, b] = [right.at(-1)!, near[0]!];
  const { top, bottom } = spine.section(nose);
  const middle = a.clone().add(b).multiplyScalar(0.5).addScaledVector(top.clone().sub(bottom).normalize(), 0.005 * size).addScaledVector(top.clone().sub(spine.section(nose - 1).top).normalize(), 0.0012 * size);
  const line = [...right, middle, ...near];
  const last = line.length - 1;
  coat.tube(line, (t) => 0.0016 * size * (0.35 + 0.65 * clamp(Math.min(t, 1 - t) * last * 0.4)) * (1 - 0.45 * smooth(0.13, 0.02, Math.abs(t - 0.5))), { sides: 6, tint: () => tint });
  return middle;
}
