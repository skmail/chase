/** Where each frond of the crown goes, and what carries it. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Sprays } from "../../../kit/spray.ts";
import { cutLeaf, type Cut } from "./blade.ts";

export interface Frond {
  /** From its root to its tip. */
  path: MATHS.Vector3[];
  /** The leaf begins at this point of the path. */
  first: number;
  across: MATHS.Vector3;
  thick: number;
  tint: Tint;
  row: number;
}
export interface Habit {
  root: MATHS.Vector3;
  /** Direction seen from above, in radians. */
  way: number;
  long: number;
  /** Bare part, 0 to 1. */
  stalk: number;
  /** Angle over the ground at the foot, and how much it falls towards the tip, in radians. */
  rise: number;
  fall: number;
  /** Height that no part goes under. */
  floor: number;
  steps: number;
}

/** An arch that gets flatter towards its tip, with a slight turn to one side. */
export function arch({ root, way, long, stalk, rise, fall, floor, steps }: Habit, rng: Rng): { path: MATHS.Vector3[]; first: number; across: MATHS.Vector3 } {
  const swing = rng.range(-0.35, 0.35);
  const first = Math.max(Math.round(steps * stalk), 1);
  const path = [root.clone()];
  for (let i = 1; i <= steps; i++) {
    const t = (i - 0.5) / steps;
    const up = rise - fall * t ** 1.5;
    const turn = way + swing * t * t;
    const next = path[i - 1]!.clone().add(new MATHS.Vector3(Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)).multiplyScalar(long / steps));
    // The tip of a long leaf lies on the ground.
    const low = floor + long * 0.02;
    if (next.y < low) next.set(path[i - 1]!.x + (Math.cos(turn) * long) / steps, low, path[i - 1]!.z + (Math.sin(turn) * long) / steps);
    path.push(next);
  }
  return { path, first, across: new MATHS.Vector3(-Math.sin(way + swing * 0.4), 0, Math.cos(way + swing * 0.4)) };
}

export function addStalk(skin: Skin, { path, first, thick, tint }: Frond, detail: number, isWhole: boolean): void {
  const part = path.slice(0, isWhole ? undefined : -1).map((p, i) => p.clone().setY(p.y - thick * 0.55 * (1 - (0.72 * i) / path.length)));
  part[0]!.y -= Math.max(thick * 2, 0.007);
  const bare = first / path.length;
  skin.tube(part, (t) => thick * (t < bare ? 1 - (0.3 * t) / bare : 0.7 - (0.52 * (t - bare)) / (1 - bare)), { sides: detail > 0.5 ? 5 : 3, crease: 80, ends: [false, true], tint: (_, t) => [tint[0] * (0.75 + 0.15 * t), tint[1] * (0.65 + 0.6 * t), tint[2] * (0.62 + 0.2 * t)] });
}

/** The leaf as a picture on a bent card. */
export function addCard(cards: Sprays, { path, first, across, tint, row }: Frond, metres: number, middle: MATHS.Vector3, fold: number): void {
  const part = path.slice(first);
  const long = part.reduce((sum, p, i) => (i === 0 ? 0 : sum + p.distanceTo(part[i - 1]!)), 0);
  cards.add({
    path: part, across, row, tint, fold, sheets: 1, scale: long / metres, foot: [tint[0] * 0.66, tint[1] * 0.68, tint[2] * 0.66],
    normal: (p) => p.clone().sub(middle).setY(0).normalize().multiplyScalar(0.55).add(new MATHS.Vector3(0, 1, 0)),
  });
}

/** The leaf as solid straps, for styles without such pictures. */
export function addSolid(skin: Skin, { path, first, across, tint }: Frond, cut: Cut, detail: number, rng: Rng): void {
  const part = path.slice(first);
  const long = part.reduce((sum, p, i) => (i === 0 ? 0 : sum + p.distanceTo(part[i - 1]!)), 0);
  const { green } = cutLeaf({ ...cut, wide: Math.max(cut.wide, 0.26), pairs: Math.min(cut.pairs, 5 + 9 * detail) }, long, 0, rng);
  const place = (n: number) => {
    const [x, y, z] = [green.position[n * 3]!, green.position[n * 3 + 1]!, green.position[n * 3 + 2]!];
    const at = Math.min(Math.max((x / long) * (part.length - 1), 0), part.length - 1.001);
    const i = Math.floor(at);
    const along = part[i + 1]!.clone().sub(part[i]!).normalize();
    const up = across.clone().cross(along).normalize();
    return part[i]!.clone().lerp(part[i + 1]!, at - i).addScaledVector(across, z).addScaledVector(up.multiplyScalar(up.y < 0 ? -1 : 1), y * 2);
  };
  for (let n = 0; n < green.position.length / 3; n += 3) {
    const corners = [place(n), place(n + 1), place(n + 2)] as const;
    const uv = (k: number) => [green.position[(n + k) * 3]!, green.position[(n + k) * 3 + 2]!] as const;
    skin.triangle(corners, [uv(0), uv(1), uv(2)], { tints: [0, 1, 2].map((k) => [0, 1, 2].map((c) => green.color[(n + k) * 3 + c]! * tint[c]!) as [number, number, number]) });
  }
}

/** A young frond, still rolled up like the scroll of a violin. Its folded leaflets make the outer side rough. */
export function addCurl(skin: Skin, root: MATHS.Vector3, { way, high, thick, detail }: { way: number; high: number; thick: number; detail: number }, rng: Rng): void {
  const out = new MATHS.Vector3(Math.cos(way), 0, Math.sin(way));
  const [turns, size] = [rng.range(1.7, 2.3), Math.max(high * rng.range(0.13, 0.18), thick * 4)];
  const lean = rng.range(0.05, 0.22);
  const path: MATHS.Vector3[] = [];
  const [stem, coil] = [Math.max(Math.round(7 * detail), 3), Math.max(Math.round(26 * detail), 8)];
  const top = root.clone().addScaledVector(out, high * lean).setY(root.y + high - size);
  for (let i = 0; i < stem; i++) path.push(root.clone().lerp(top, i / stem).addScaledVector(out, -Math.sin((i / stem) * Math.PI) * high * 0.07));
  const middle = top.clone().addScaledVector(out, size);
  for (let i = 0; i <= coil; i++) {
    const t = i / coil;
    const angle = Math.PI - t * turns * Math.PI * 2;
    const reach = size * (1 - t * 0.86);
    path.push(middle.clone().addScaledVector(out, Math.cos(angle) * reach).add(new MATHS.Vector3(0, Math.sin(angle) * reach, 0)));
  }
  const side = new MATHS.Vector3(-out.z, 0, out.x);
  const from = stem / (stem + coil);
  skin.tube(path, (t) => thick * (t < from ? 1 : 1.15 - 0.75 * ((t - from) / (1 - from))), {
    sides: detail > 0.5 ? 8 : 5, crease: 75, ends: [false, true], up: side, shape: (t, angle) => 1 + (t > from ? 0.45 * Math.abs(Math.cos(angle)) * (0.8 + 0.2 * Math.sin(t * 150)) : 0), tint: (_, t) => [1.05 + 0.1 * t, 0.85 + 0.35 * t, 0.75 + 0.1 * t],
  });
}
