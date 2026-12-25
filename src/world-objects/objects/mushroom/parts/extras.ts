/** Moss at the foot, and what other worlds add: probes and a collar, hanging beads, mould. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Rng } from "../../../kit/rng.ts";
import { type Cap, clamp, shade, smooth } from "./form.ts";
import { addSheet, type Corner } from "./sheet.ts";
import { frameAt, type Stem } from "./stem.ts";

/** A bed of moss cushions that the stems push through. */
export function addMoss(skin: Skin, reach: number, foot: number, amount: number, detail: number, rng: Rng): void {
  const [columns, rows] = [Math.round(clamp(84 * detail, 12, 84)), Math.round(clamp(24 * detail, 5, 24))];
  const wide = reach * (1.35 + amount * 0.5);
  const cushions = Array.from({ length: 90 }, (_, i) => {
    const far = Math.sqrt((i + 0.5) / 90) * wide * 0.86;
    const angle = i * 2.39996 + rng.range(-0.3, 0.3);
    return { x: Math.cos(angle) * far, z: Math.sin(angle) * far, size: wide * rng.range(0.1, 0.22), tall: rng.range(0.5, 1), tone: rng.range(0.82, 1.12) };
  });
  const [a, b] = [rng.range(0, 6.28), rng.range(0, 6.28)];
  const rings: Corner[][] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    rings.push(Array.from({ length: columns }, (_, k) => {
      const angle = (k / columns) * Math.PI * 2;
      const far = wide * t * (1 + 0.1 * Math.sin(angle * 2 + a) + 0.07 * Math.sin(angle * 5 + b));
      const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
      let [up, tone, all] = [0, 0, 1e-6];
      for (const cushion of cushions) {
        const near = 1 - ((x - cushion.x) ** 2 + (z - cushion.z) ** 2) / cushion.size ** 2;
        if (near <= 0) continue;
        up = Math.max(up, Math.sqrt(near) * cushion.tall);
        tone += cushion.tone * near;
        all += near;
      }
      const edge = 1 - smooth(0.42, 1, t);
      const tall = foot * amount * (0.15 + 0.5 * up + 0.4 * (1 - t * t)) * edge - foot * 0.08 * (1 - edge);
      const light = (all > 0.001 ? tone / all : 1) * (0.68 + 0.36 * up);
      return { at: new MATHS.Vector3(x, tall, z), uv: [x, z], tint: [light, light, light] };
    }));
  }
  addSheet(skin, rings);
}

/** The fine white threads in the soil that join the feet of a group. They are one living thing. */
export function addThreads(skin: Skin, feet: readonly MATHS.Vector3[], height: number): void {
  const [first, ...others] = feet;
  others.forEach((foot, i) => {
    const deep = height * (0.009 + 0.004 * ((i * 0.618) % 1));
    const [from, to] = [first!.clone().setY(-deep), foot.clone().setY(-deep)];
    const middle = from.clone().lerp(to, 0.5).add(new MATHS.Vector3((to.z - from.z) * 0.12, 0, (from.x - to.x) * 0.12));
    skin.tube([from, middle, to], height * 0.0035, { sides: 5 });
  });
}

export interface Crowned {
  cap: Cap;
  place: MATHS.Matrix4;
  stem: Stem | null;
}

const widestOf = (cap: Cap) => Array.from({ length: 41 }, (_, i) => i / 40).reduce((best, s) => (cap.reachAt(s, 0) > cap.reachAt(best, 0) + cap.radius * 0.002 ? s : best), 0);

/** Beads on threads below the edge of a cap. */
export function addBeads(skin: Skin, { cap, place, stem }: Crowned, amount: number, detail: number, rng: Rng): void {
  const count = Math.round(5 + amount * 5);
  const s = widestOf(cap);
  const [thread, bead] = [cap.radius * 0.011, cap.radius * 0.05];
  const sides = Math.round(clamp(16 * detail, 5, 16));
  for (let i = 0; i < count; i++) {
    // A bracket has its free edge only in front.
    const angle = stem ? ((i + rng.range(-0.2, 0.2)) / count) * Math.PI * 2 : ((i + 0.5) / count - 0.5) * 2.4;
    const own = cap.along(s, angle);
    const from = cap.at(own, angle, cap.thick(own) * 0.6).applyMatrix4(place);
    const long = Math.min(cap.radius * rng.range(0.28, 0.6), from.y * 0.6);
    const to = from.clone().add(new MATHS.Vector3(0, -long, 0));
    skin.tube([from, from.clone().lerp(to, 0.5), to], thread, { sides: Math.max(4, Math.round(sides / 2)), tint: () => [0.6, 0.56, 0.5] });
    const size = Math.min(bead * rng.range(0.8, 1.15), long * 0.35);
    const profile = [[0.12, 0], [0.5, 0.12], [0.86, 0.45], [1, 0.9], [0.92, 1.35], [0.6, 1.8], [0.3, 2.15], [0.2, 2.4]] as const;
    skin.lathe(to.clone().add(new MATHS.Vector3(0, -size * 1.9, 0)), new MATHS.Vector3(0, 1, 0), profile.map(([r, y]) => [r * size, y * size] as const), { sides, crease: 60 });
  }
}

/** Measuring probes in the cap, with a collar on the stem and its cable. */
export function addProbes(skin: Skin, { cap, place, stem }: Crowned, amount: number, detail: number, rng: Rng): void {
  const count = Math.round(2 + amount * 3);
  const sides = Math.round(clamp(20 * detail, 6, 20));
  const middle = new MATHS.Vector3();
  for (let i = 0; i < count; i++) {
    const angle = stem ? 0.6 + (i / count) * Math.PI * 2 + rng.range(-0.3, 0.3) : ((i + 0.5) / count - 0.5) * 2;
    const s = cap.along(0.42 + 0.2 * (i % 2), angle);
    const from = cap.at(s, angle, cap.thick(s) * 0.4).applyMatrix4(place);
    const axis = cap.at(s, angle, -cap.radius * 0.2).applyMatrix4(place).sub(from).normalize().add(new MATHS.Vector3(0, 0.6, 0)).normalize();
    const [long, thin] = [cap.radius * rng.range(0.3, 0.46), cap.radius * 0.014];
    const profile = [[1, 0], [1, 0.62], [2.6, 0.64], [3.4, 0.68], [3.4, 0.86], [2.7, 0.9], [1.2, 0.92], [1, 0.99], [0.5, 1]] as const;
    skin.lathe(from, axis, profile.map(([r, y]) => [r * thin, y * long] as const), { sides, crease: 35 });
  }
  if (!stem) return;
  const frame = frameAt(stem, 0.42);
  const [r, tall] = [stem.radiusAt(frame.t) * 1.12, Math.min(stem.settings.radius * 0.9, stem.length * 0.12)];
  const band = [[0.7, 0], [1, 0.02], [1.1, 0.1], [1.12, 0.3], [1.05, 0.36], [1.05, 0.64], [1.12, 0.7], [1.1, 0.9], [1, 0.98], [0.7, 1]] as const;
  skin.lathe(frame.at.clone().addScaledVector(frame.along, -tall / 2), frame.along, band.map(([out, y]) => [out * r, y * tall] as const), { sides: sides * 3, crease: 35 });
  const out = frame.side.clone().setY(0).normalize();
  const start = middle.copy(frame.at).addScaledVector(frame.side, r).clone();
  const far = Math.max(stem.foot * 2.1, r * 2.4);
  const path = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    const sag = start.clone().addScaledVector(out, (far - r * 0.4) * (1 - (1 - t) ** 2.2));
    sag.y = start.y * (1 - t ** 1.7) + stem.path[0]!.y * 0.6 * t;
    return sag;
  });
  skin.tube(path, r * 0.09, { sides: Math.max(5, Math.round(sides / 2)), tint: () => [0.45, 0.45, 0.47] });
}

/** Colour of mould: the gills, much darker. */
export const mouldOf = (gill: Tint): Tint => shade(gill, 0.2);
