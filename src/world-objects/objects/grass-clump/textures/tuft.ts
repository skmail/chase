import * as MATHS from "../../../maths/index.ts";
import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import { createRng, type Rng } from "../../../kit/rng.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";
import { pressed, pressedPixel, type Pressed } from "../../../kit/spray.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { addBlade } from "../parts/blade.ts";
import { addHead, HEAD_KINDS } from "../parts/head.ts";
import { mix, mixTint, scaleTint, Sheet, smooth } from "../parts/sheet.ts";

/** What the picture of a tuft needs to know. All lengths are in metres, and the red, green and blue parts are as on the screen. */
export interface TuftVars extends TextureVars {
  metres: number;
  /** Length of the longest blade. */
  long: number;
  width: number;
  tips: number;
  twist: number;
  broken: number;
  grazed: number;
  dry: number;
  /** Which kind of seed head, and its length. */
  kind: number;
  head: number;
  size: number;
  strawRed: number;
  strawGreen: number;
  strawBlue: number;
  seedRed: number;
  seedGreen: number;
  seedBlue: number;
}

/** Two green tufts, a dead one, and a stem with its seed head. */
export const TUFT_ROWS = 4;
export const DEAD_ROW = 2;
export const HEAD_ROW = 3;
const v = (x: number, y: number, z: number) => new MATHS.Vector3(x, y, z);

const shapeOf = (part: { geometry(): MATHS.BufferGeometry }, own?: Tint): Pressed => {
  const geometry = part.geometry();
  const color = Array.from(geometry.getAttribute("color").array);
  return { position: geometry.getAttribute("position").array, color: own ? color.map((value, i) => value * own[i % 3]!) : color, own: own !== undefined };
};

/** Blades from one foot, spread like a fan, with their own bends. */
function tuft(row: number, vars: TuftVars, rng: Rng): Pressed[] {
  const { metres, long, width, tips, twist, broken, grazed } = vars;
  const half = metres / TUFT_ROWS / 2;
  const isDead = row === DEAD_ROW;
  const straw: Tint = [vars.strawRed, vars.strawGreen, vars.strawBlue];
  const sheet = new Sheet();
  const count = isDead ? 9 : 12;
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`blade ${i}`);
    const reach = long * (i === 0 ? 0.98 : own.range(0.5, 0.97));
    const [from, to, bow] = [own.range(-0.3, 0.3) * Math.min(half, long * 0.12), ((i + 0.5) / count - 0.5) * 1.75 * Math.min(half, long * 0.4), own.range(-0.14, 0.14) * half];
    const snap = own.chance(broken) ? own.range(0.45, 0.8) : 2;
    const path = Array.from({ length: 13 }, (_, k) => {
      const t = k / 12;
      const past = Math.max(t - snap, 0);
      return v(metres - long + (t - past * 1.3) * reach, 0.0005 * i + 0.002 * t, Math.min(Math.max(mix(from, to, t ** 1.5) + bow * Math.sin(t * Math.PI) + past * reach * Math.sign(to), -half * 0.93), half * 0.93));
    });
    const light = own.range(0.72, 1.22);
    const hue = own.range(-1, 1);
    const green: Tint = [light * (1 + hue * 0.16), light, light * (1 - hue * 0.2)];
    const dry = 1 - tips * own.range(0.25, 1.05);
    addBlade(sheet, path, {
      width: width * own.range(0.8, 1.2), roll: own.range(-0.6, 0.6), twist: own.range(-1, 1) * twist * 2, fold: own.range(0.25, 0.6), lane: 0, start: own.range(0, 0.1), cut: own.chance(grazed), wave: 0.1,
      tint: (s, edge) => {
        const rib = 1.12 - 0.2 * edge;
        if (isDead) return scaleTint([light, light * (1 - hue * 0.03), light * (1 - hue * 0.12)], rib * mix(1, 0.72, smooth(0.8, 1, s)));
        // The end is straw: about this much more red and less green than the leaf.
        return scaleTint(mixTint(green, [light * 1.75, light * 1.15, light * 1.5], tips <= 0 ? 0 : smooth(dry - 0.05 - edge * 0.14 * tips, dry + 0.16, s)), rib);
      },
    });
  }
  return [shapeOf(sheet, isDead ? straw : undefined)];
}

/** A stem that ends in its head. The lower stem repeats, so a long one is only stretched a little. */
function culm(vars: TuftVars, rng: Rng): Pressed[] {
  const { metres, head, size, kind } = vars;
  const [husks, stems] = [new Sheet(), new Skin()];
  const end = metres * 0.985;
  const radius = Math.max(metres * 0.0016, 0.0009);
  stems.tube([v(0, 0, 0), v(end * 0.5, 0, metres * 0.006), v(end, 0, 0)], (t) => radius * (1.15 - 0.6 * t), { sides: 6, tint: (_, t) => [mix(0.62, 0.92, t), mix(0.64, 0.8, t), mix(0.36, 0.48, t)] });
  const axis = Array.from({ length: 7 }, (_, k) => v(mix(end - head, end, k / 6), 0, 0));
  addHead(husks, stems, axis, rng, { kind: HEAD_KINDS[kind]!, husks: 420, size, detail: 1, spent: 0, wind: v(0, 0, 0) });
  return [shapeOf(husks, [vars.seedRed, vars.seedGreen, vars.seedBlue]), shapeOf(stems, [1, 1, 1])];
}

const tuftPixel: Pixel = (x, y, noise, base, vars) => {
  const own = vars as TuftVars;
  return pressedPixel(pressed("grass", vars, own.metres, TUFT_ROWS, (row) => (row === HEAD_ROW ? culm(own, createRng(91)) : tuft(row, own, createRng(41 + row * 7)))), x, y, noise, base);
};

const none = () => {};
export const tuftTexture = (vars: TuftVars): TextureSpec => ({ metres: vars.metres, reliefDepth: vars.width * 0.12, strands: "leaves", tuning: { wear: 0.3, gaps: 0.5 }, pixel: tuftPixel, draw: none, relief: none, vars });
