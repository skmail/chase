/** Where the mushrooms of a group stand, so no cap grows through another one. */
import type { Rng } from "../../../kit/rng.ts";
import { clamp, mix } from "./form.ts";

export interface Member {
  /** Size as a part of the main one. */
  scale: number;
  /** Middle of the cap and of the foot. */
  x: number;
  z: number;
  footX: number;
  footZ: number;
}
export interface Shape {
  /** Of the main one: radius of cap and foot, height, and lowest place of the cap. */
  cap: number;
  foot: number;
  height: number;
  low: number;
}

export function groupOf(count: number, spread: number, least: number, shape: Shape, rng: Rng): Member[] {
  const members: Member[] = [{ scale: 1, x: 0, z: 0, footX: 0, footZ: 0 }];
  const start = rng.range(0, 6.28);
  for (let i = 1; i <= count; i++) {
    const scale = clamp(mix(1, least, ((i - 0.3) / count) ** 0.6) * rng.range(0.86, 1.1), 0.12, 1);
    const angle = start + i * 2.39996 + rng.range(-0.35, 0.35);
    const far = (shape.foot * 2 + shape.cap * (0.35 + spread) * Math.sqrt(i)) * rng.range(0.9, 1.15);
    members.push({ scale, x: Math.cos(angle) * far, z: Math.sin(angle) * far, footX: 0, footZ: 0 });
  }
  for (let round = 0; round < 90; round++) {
    let moved = false;
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const [a, b] = [members[i]!, members[j]!];
        const [high, low] = a.scale > b.scale ? [a, b] : [b, a];
        // A small one may stand below the cap of a large one, beside its stem.
        const isBelow = low.scale * shape.height < high.scale * shape.low * 0.94;
        const need = (isBelow ? low.scale * shape.cap + high.scale * shape.foot * 1.25 : (a.scale + b.scale) * shape.cap * 1.05) * (1 + spread * 0.35);
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const far = Math.hypot(dx, dz) || 1e-6;
        if (far >= need) continue;
        moved = true;
        const push = (need - far) * 0.55;
        const share = i === 0 ? 0 : 0.5;
        a.x -= (dx / far) * push * share;
        a.z -= (dz / far) * push * share;
        b.x += (dx / far) * push * (1 - share);
        b.z += (dz / far) * push * (1 - share);
      }
    }
    if (!moved) break;
  }
  for (const member of members) {
    // Close together they grow from one foot and lean out.
    const lean = mix(0.42, 0.97, spread);
    const far = Math.hypot(member.x, member.z);
    const most = member.scale * shape.height * mix(0.5, 0.2, spread);
    const share = far > 0 ? Math.max(lean, 1 - most / far) : 1;
    [member.footX, member.footZ] = [member.x * share, member.z * share];
  }
  return members;
}

export interface Bracket {
  scale: number;
  /** Around the trunk, and height as a part of the trunk. */
  angle: number;
  up: number;
}
/** Brackets in tiers on the front of a trunk. */
export function bracketsOf(count: number, spread: number, least: number, shape: { cap: number; trunk: number; height: number }, rng: Rng): Bracket[] {
  const all: Bracket[] = [{ scale: 1, angle: Math.PI / 2 - 0.25, up: 0.62 }];
  const wide = mix(0.75, 2.9, spread);
  for (let i = 1; i <= count; i++) {
    const wanted = mix(1, least, ((i - 0.3) / count) ** 0.7) * rng.range(0.88, 1.08);
    let best = { room: -1, angle: 0, up: 0 };
    for (let k = 0; k < 40; k++) {
      const [angle, up] = [Math.PI / 2 + rng.range(-wide, wide), rng.range(0.24, 0.84)];
      let room = Infinity;
      for (const other of all) {
        const side = Math.abs(Math.atan2(Math.sin(angle - other.angle), Math.cos(angle - other.angle))) * shape.trunk;
        const above = Math.abs(up - other.up) * shape.height;
        // Two of them are free when they are side by side, or one far enough above the other.
        room = Math.min(room, Math.max(side / 1.1, above / 0.42) / shape.cap - other.scale * 0.95);
      }
      if (room > best.room && (room < wanted * 1.6 || best.room < wanted)) best = { room, angle, up };
    }
    if (best.room > 0.16) all.push({ scale: Math.min(wanted, best.room), angle: best.angle, up: best.up });
  }
  return all;
}
