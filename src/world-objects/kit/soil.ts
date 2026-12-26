/** Mud and dust in the colours of the corners: dirt lies where it belongs on a thing, and its pictures stay clean, so clean and dirty things share them. */
import { BufferAttribute, BufferGeometry } from "../maths/index.ts";
import type { Tint } from "./shape.ts";

/** The place of a corner in metres, and where its surface looks. */
export interface Corner { x: number; y: number; z: number; nx: number; ny: number; nz: number }
/** How much of a corner is hidden, 0 to 1. */
export interface Dirt { mud: number; dust: number }
export type DirtAt = (corner: Readonly<Corner>, to: Dirt) => void;

/** Thick mud is still damp and dark, and its thin edges are dry and light. */
const MUD: Tint = [0.058, 0.04, 0.023];
const DRY: Tint = [0.19, 0.143, 0.092];
const DUST: Tint = [0.36, 0.285, 0.19];

const soft = (t: number) => t * t * (3 - 2 * t);
/** 0 to 1 between two values, which may also fall. */
export const between = (from: number, to: number, value: number) => soft(Math.min(Math.max((value - from) / (to - from), 0), 1));

function chance(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Soft clouds in space, 0 to 1, one cloud for each whole step. */
export function cloudAt(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [soft(x - i), soft(y - j), soft(z - k)];
  const row = (b: number, c: number) => chance(i, b, c) * (1 - u) + chance(i + 1, b, c) * u;
  return (row(j, k) * (1 - v) + row(j + 1, k) * v) * (1 - w) + (row(j, k + 1) * (1 - v) + row(j + 1, k + 1) * v) * w;
}
/** Patches as wide as a hand with smaller ones in them, 0 to 1. */
export const patchesAt = ({ x, y, z }: Readonly<Corner>): number => cloudAt(x * 11 + 40, y * 11, z * 11 + 7) * 0.62 + cloudAt(x * 27, y * 27 + 13, z * 27) * 0.38;

/** Dust that settles: most on what looks up, a little everywhere, never even. */
export const settled = (amount: number, share: number): DirtAt => (corner, to) => {
  to.mud = 0;
  to.dust = amount * share * (0.3 + 0.7 * Math.max(corner.ny, 0)) * between(0.22, 0.75, patchesAt(corner));
};

export interface SoilLook {
  /** The mean colour of the picture below, as light. A corner multiplies it. */
  base: Tint;
  /** The tints are folds and seams, which show through mud too. Otherwise they are the colours of the things. */
  isShade?: boolean;
  /** Multiplies all tints first, for a pale picture that many colours share. */
  color?: Tint;
}

/** Corners of neighbouring faces are the same, and most are found here again. */
const REMEMBERED = 1 << 14;

/** The same form with dirt on it. The old one stays as it is, and both share everything but the colours. */
export function soiled(geometry: BufferGeometry, dirtAt: DirtAt, { base, isShade = false, color = [1, 1, 1] }: SoilLook): BufferGeometry {
  const [places, normals, tints] = ["position", "normal", "color"].map((name) => geometry.getAttribute(name)?.array as Float32Array | undefined);
  const count = places!.length / 3;
  const made = new Float32Array(count * 3);
  const [known, hidden] = [new Int32Array(REMEMBERED).fill(-1), new Float32Array(REMEMBERED * 2)];
  const [corner, dirt]: [Corner, Dirt] = [{ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 }, { mud: 0, dust: 0 }];
  const isSame = (a: number, b: number) => places![a] === places![b] && places![a + 1] === places![b + 1] && places![a + 2] === places![b + 2] && normals![a] === normals![b] && normals![a + 1] === normals![b + 1] && normals![a + 2] === normals![b + 2];
  for (let at = 0; at < count * 3; at += 3) {
    const [x, y, z] = [places![at]!, places![at + 1]!, places![at + 2]!];
    const slot = (Math.imul(x * 1e5, 73856093) ^ Math.imul(y * 1e5, 19349663) ^ Math.imul(z * 1e5, 83492791)) & (REMEMBERED - 1);
    if (known[slot]! < 0 || !isSame(known[slot]!, at)) {
      [corner.x, corner.y, corner.z, corner.nx, corner.ny, corner.nz] = [x, y, z, normals![at]!, normals![at + 1]!, normals![at + 2]!];
      dirtAt(corner, dirt);
      known[slot] = at;
      hidden[slot * 2] = dirt.mud;
      hidden[slot * 2 + 1] = dirt.dust;
    }
    const [mud, dust] = [hidden[slot * 2]!, hidden[slot * 2 + 1]!];
    const [r, g, b] = tints ? [tints[at]!, tints[at + 1]!, tints[at + 2]!] : [1, 1, 1];
    const damp = between(0.2, 0.62, mud);
    const shade = isShade ? Math.min(Math.max((r + g + b) / 3, 0.6), 1.2) : 1;
    for (const [k, own] of [r, g, b].entries()) {
      const clean = own * color[k]! * base[k]!;
      const muddy = clean + ((DRY[k]! + (MUD[k]! - DRY[k]!) * damp) * shade - clean) * mud;
      made[at + k] = (muddy + (DUST[k]! * shade - muddy) * dust * (1 - mud * 0.85)) / base[k]!;
    }
  }
  const next = new BufferGeometry();
  for (const [name, list] of Object.entries(geometry.attributes)) if (name !== "color") next.setAttribute(name, list);
  next.setAttribute("color", new BufferAttribute(made, 3));
  return next;
}

/** The mean colour of a pattern: what lies below, and the share of the picture that each colour over it takes. */
export function meanOf(below: Tint, over: readonly (readonly [color: Tint, share: number])[]): Tint {
  const rest = 1 - over.reduce((sum, [, share]) => sum + share, 0);
  const mean = (k: 0 | 1 | 2) => over.reduce((sum, [color, share]) => sum + color[k] * share, below[k] * rest);
  return [mean(0), mean(1), mean(2)];
}
