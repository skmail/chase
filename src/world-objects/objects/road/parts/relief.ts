import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";
import type { Height, Shade } from "./ground.ts";
import { rise, type Plan } from "./plan-kit.ts";

export interface ReliefSettings {
  ground: string;
  thickness: number;
  crown: number;
  gutter: number;
  dirt: number;
  ruts: number;
  /** Where the wheels run, across the road, and how deep they have cut in, in metres. */
  tracks: readonly number[];
  rut: number;
  age: number;
  hard: boolean;
}

const arch = (across: number, half: number) => Math.max(0, 1 - (across / half) ** 2);

/** The height and the tone of the road at every spot. At the open ends only the cross section is left, so pieces fit. */
export function reliefOf(plan: Plan, p: ReliefSettings, rng: Rng): { height: Height; shade: Shade; wave(u: number, v: number, size: number): number } {
  const { half, open } = plan;
  const [a, b, c, d] = [1, 2, 3, 4].map((i) => rng.fork(`${i}`).range(0, 6.28)) as [number, number, number, number];
  const wave = (u: number, v: number, size: number) =>
    (Math.sin((u * 1.1 + v * 0.7) / size + a) + Math.sin((v * 1.3 - u * 0.6) / size + b) + Math.sin(((u + v) * 2.3) / size + c) * 0.6 + Math.sin(((v - u) * 3.7) / size + d) * 0.4) / 3;
  const track = (across: number) => p.tracks.reduce((most, u) => (Math.abs(across - u) < 0.26 ? Math.max(most, 1 - rise(0.03, 0.26, Math.abs(across - u))) : most), 0);
  const loose = p.ground === "dirt" ? 0.03 : p.ground === "gravel" ? 0.018 : 0.006 + p.age * 0.012;
  const rough = Math.min(loose * (0.4 + p.age), p.thickness * 0.2);

  const height: Height = (u, v) => {
    const branch = open.left ? 1 : open.right ? rise(-half, half * 0.4, u) : 0;
    const crown = p.crown * Math.min((arch(u, half) ** 4 + (arch(v, half) * branch) ** 4) ** 0.25, 1);
    const isArm = (open.right && u > half - 0.3) || (open.left && u < 0.3 - half);
    const wheels = p.rut > 0 ? Math.max(track(u), isArm ? track(v) : 0) : 0;
    const calm = plan.calm([u, v]);
    const worn = wheels * p.rut * (1 + calm * wave(v * 0.6, u * 0.2, 0.9) * 0.4);
    return Math.max(p.thickness + crown - worn + calm * wave(u, v, 1.1) * rough, 0.02);
  };
  const shade: Shade = ([u, v]): Tint => {
    const calm = plan.calm([u, v]);
    const cross = plan.cross([u, v]);
    const edge = rise(half - 0.75, half - p.gutter * 0.5, cross) * p.dirt * (0.8 + 0.4 * calm * wave(u, v, 0.8));
    const worn = track(cross === Math.abs(u) ? u : v);
    const light = 1 + calm * wave(u, v, 1.9) * 0.07 + worn * (p.hard ? 0.05 : -0.1 - p.ruts * 0.12) - edge * 0.16;
    return [light, light * (1 - edge * 0.07), light * (1 - edge * 0.22)];
  };
  return { height, shade, wave };
}
