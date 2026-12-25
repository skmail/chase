/** Colours. They are linear inside, and sRGB where a person writes them. */
import { clamp, euclideanModulo } from "./numbers.ts";
import type { Numbers } from "./vectors.ts";

export const SRGBColorSpace = "srgb";
export const LinearSRGBColorSpace = "srgb-linear";
type Space = typeof SRGBColorSpace | typeof LinearSRGBColorSpace;
export interface HSL {
  h: number;
  s: number;
  l: number;
}

const toLinear = (c: number) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
const toSrgb = (c: number) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);

function part(p: number, q: number, hue: number): number {
  const t = hue < 0 ? hue + 1 : hue > 1 ? hue - 1 : hue;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t);
  return p;
}

const byte = (value: number) => Math.round(clamp(value * 255, 0, 255));

export type ColorRepresentation = Color | string | number;

export class Color {
  declare readonly isColor: true;
  r = 1;
  g = 1;
  b = 1;
  constructor(r?: ColorRepresentation, g?: number, b?: number) {
    if (r !== undefined && g !== undefined && b !== undefined) this.setRGB(r as number, g, b);
    else if (r !== undefined) this.set(r);
  }
  set(value: ColorRepresentation): this {
    if (typeof value === "number") return this.setHex(value);
    return typeof value === "string" ? this.setStyle(value) : this.copy(value);
  }
  setScalar(value: number): this {
    return this.setRGB(value, value, value);
  }
  setRGB(r: number, g: number, b: number, space: Space = LinearSRGBColorSpace): this {
    const change = space === SRGBColorSpace ? toLinear : (value: number) => value;
    [this.r, this.g, this.b] = [change(r), change(g), change(b)];
    return this;
  }
  setHex(hex: number, space: Space = SRGBColorSpace): this {
    const whole = Math.floor(hex);
    return this.setRGB(((whole >> 16) & 255) / 255, ((whole >> 8) & 255) / 255, (whole & 255) / 255, space);
  }
  setStyle(text: string, space: Space = SRGBColorSpace): this {
    const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(text)?.[1];
    if (hex?.length === 6) return this.setHex(parseInt(hex, 16), space);
    if (hex) return this.setRGB(parseInt(hex[0]!, 16) / 15, parseInt(hex[1]!, 16) / 15, parseInt(hex[2]!, 16) / 15, space);
    const [r, g, b] = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(text)?.slice(1).map(Number) ?? [];
    if (b !== undefined) return this.setRGB(r! / 255, g! / 255, b / 255, space);
    const [h, s, l] = /^hsla?\(\s*([\d.+-]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/.exec(text)?.slice(1).map(Number) ?? [];
    if (l !== undefined) return this.setHSL(h! / 360, s! / 100, l / 100, space);
    if (text === "white") return this.setHex(0xffffff, space);
    if (text === "black") return this.setHex(0, space);
    throw new Error(`"${text}" is not a colour. Write it as #rrggbb`);
  }
  setHSL(hue: number, saturation: number, lightness: number, space: Space = LinearSRGBColorSpace): this {
    const [h, s, l] = [euclideanModulo(hue, 1), clamp(saturation, 0, 1), clamp(lightness, 0, 1)];
    if (s === 0) return this.setRGB(l, l, l, space);
    const p = l <= 0.5 ? l * (1 + s) : l + s - l * s;
    const q = 2 * l - p;
    return this.setRGB(part(q, p, h + 1 / 3), part(q, p, h), part(q, p, h - 1 / 3), space);
  }
  getRGB(target: { r: number; g: number; b: number }, space: Space = LinearSRGBColorSpace): { r: number; g: number; b: number } {
    const change = space === SRGBColorSpace ? toSrgb : (value: number) => value;
    return Object.assign(target, { r: change(this.r), g: change(this.g), b: change(this.b) });
  }
  getHSL(target: HSL, space: Space = LinearSRGBColorSpace): HSL {
    const { r, g, b } = this.getRGB({ r: 0, g: 0, b: 0 }, space);
    const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    const l = (low + high) / 2;
    if (low === high) return Object.assign(target, { h: 0, s: 0, l });
    const delta = high - low;
    const s = l <= 0.5 ? delta / (high + low) : delta / (2 - high - low);
    const h = high === r ? (g - b) / delta + (g < b ? 6 : 0) : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    return Object.assign(target, { h: h / 6, s, l });
  }
  getHex(space: Space = SRGBColorSpace): number {
    const { r, g, b } = this.getRGB({ r: 0, g: 0, b: 0 }, space);
    return byte(r) * 65536 + byte(g) * 256 + byte(b);
  }
  getHexString(space: Space = SRGBColorSpace): string {
    return `000000${this.getHex(space).toString(16)}`.slice(-6);
  }
  getStyle(): string {
    return `#${this.getHexString()}`;
  }
  offsetHSL(h: number, s: number, l: number): this {
    const now = this.getHSL({ h: 0, s: 0, l: 0 });
    return this.setHSL(now.h + h, now.s + s, now.l + l);
  }
  clone(): Color {
    return new Color(this.r, this.g, this.b);
  }
  copy({ r, g, b }: Color): this {
    [this.r, this.g, this.b] = [r, g, b];
    return this;
  }
  add({ r, g, b }: Color): this {
    return this.setRGB(this.r + r, this.g + g, this.b + b);
  }
  addScalar(s: number): this {
    return this.setRGB(this.r + s, this.g + s, this.b + s);
  }
  multiply({ r, g, b }: Color): this {
    return this.setRGB(this.r * r, this.g * g, this.b * b);
  }
  multiplyScalar(s: number): this {
    return this.setRGB(this.r * s, this.g * s, this.b * s);
  }
  lerp({ r, g, b }: Color, t: number): this {
    return this.setRGB(this.r + (r - this.r) * t, this.g + (g - this.g) * t, this.b + (b - this.b) * t);
  }
  lerpColors(from: Color, to: Color, t: number): this {
    return this.copy(from).lerp(to, t);
  }
  convertSRGBToLinear(): this {
    return this.setRGB(this.r, this.g, this.b, SRGBColorSpace);
  }
  convertLinearToSRGB(): this {
    return this.setRGB(toSrgb(this.r), toSrgb(this.g), toSrgb(this.b));
  }
  fromBufferAttribute(list: Numbers, i: number): this {
    return this.setRGB(list.getX(i), list.getY(i), list.getZ(i));
  }
  fromArray(list: ArrayLike<number>, at = 0): this {
    return this.setRGB(list[at]!, list[at + 1]!, list[at + 2]!);
  }
  toArray(): [number, number, number];
  toArray<T extends { [k: number]: number }>(list: T, at?: number): T;
  toArray(list: { [k: number]: number } = [], at = 0): unknown {
    [list[at], list[at + 1], list[at + 2]] = [this.r, this.g, this.b];
    return list;
  }
  equals({ r, g, b }: Color): boolean {
    return r === this.r && g === this.g && b === this.b;
  }
  *[Symbol.iterator](): Generator<number> {
    yield this.r;
    yield this.g;
    yield this.b;
  }
}
Object.assign(Color.prototype, { isColor: true });
