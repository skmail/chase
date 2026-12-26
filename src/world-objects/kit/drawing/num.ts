/**
 * The words of a drawing. A drawing is written once with them, and the library makes it for the processor and for the graphics card.
 * A `Num` is not a number but a step of the way to it: `x.over(8).fract().times(2)`.
 */
import { hash } from "../rng.ts";
import type { NoiseShape } from "../noise.ts";

export type Value = Num | number;
/** Fixed numbers, worked out once: a column and a row give a cell with some fields. */
export interface Table {
  columns: number;
  fields: number;
  values: Float32Array;
}
/** Goes over the items of a list and keeps the numbers of the one that lies on top. */
export interface Loop {
  count: number;
  index: Num;
  tests: readonly Num[];
  high: Num;
  kept: readonly Num[];
  from: readonly number[];
}
interface More {
  value?: number;
  shape?: NoiseShape;
  table?: Table;
  loop?: Loop;
  /** Which field of a pair, a loop or the settings. */
  field?: number | string;
}
const TESTS = new Set(["<", "is", "and", "or", "not"]);
const fract = (value: number) => value - Math.floor(value);
/**
 * A random number from 0 to 1 that belongs to two or three whole numbers, such as the row and the column of a stone. It only calculates with whole
 * numbers, so the graphics card gets the same one. Things that a mesh and its drawing must agree on take it in both places.
 */
export function chanceOf(a: number, b = 0, c = 0): number {
  let h = Math.imul(Math.floor(a + 0.5) + 7, 374761393) ^ Math.imul(Math.floor(b + 0.5) + 13, 668265263) ^ Math.imul(Math.floor(c + 0.5), 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** What only depends on fixed numbers is worked out here and never again. */
const FIXED: Record<string, (...args: number[]) => number> = {
  "+": (a, b) => a! + b!, "-": (a, b) => a! - b!, "*": (a, b) => a! * b!, "/": (a, b) => a! / b!, min: Math.min, max: Math.max, pow: Math.pow,
  floor: Math.floor, fract, sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, exp: Math.exp, atan2: Math.atan2, sign: Math.sign, rest: (a, b) => a! % b!, chance: (a, b, c) => chanceOf(a!, b, c), wrap: (a, b) => ((a! % b!) + b!) % b!,
};

export class Num {
  readonly op: string;
  readonly args: readonly Num[];
  readonly more: More;
  /** What it changes with: the column of the picture, its row, or the item of a loop. */
  readonly byX: boolean;
  /** It changes with the column too, but stays the same for many of them, see `steady`. */
  readonly bySteps: boolean;
  readonly byY: boolean;
  readonly byItem: Num | null;

  constructor(op: string, args: readonly Num[] = [], more: More = {}) {
    [this.op, this.args, this.more] = [op, args, more];
    const inside = more.loop ? [more.loop.high, ...more.loop.kept, ...more.loop.tests] : [];
    const all = [...args, ...inside];
    this.byX = op === "x" || (op !== "steady" && all.some(({ byX }) => byX));
    this.bySteps = op === "steady" || all.some(({ bySteps }) => bySteps);
    this.byY = op === "y" || all.some(({ byY }) => byY);
    const items = new Set(args.flatMap(({ byItem }) => byItem ?? []));
    if (items.size > 1) throw new Error("A drawing cannot mix the items of two loops");
    this.byItem = op === "item" ? this : ([...items][0] ?? null);
  }
  get isTest(): boolean {
    return TESTS.has(this.op) || (this.op === "steady" && this.args[0]!.isTest);
  }

  plus = (b: Value) => step("+", this, b);
  minus = (b: Value) => step("-", this, b);
  times = (b: Value) => step("*", this, b);
  over = (b: Value) => step("/", this, b);
  min = (b: Value) => step("min", this, b);
  max = (b: Value) => step("max", this, b);
  pow = (b: Value) => step("pow", this, b);
  /** Always from 0 to `period`, also for numbers below 0. */
  wrap = (period: Value) => step("wrap", this, period);
  floor = () => step("floor", this);
  fract = () => step("fract", this);
  sqrt = () => step("sqrt", this);
  abs = () => step("abs", this);
  sin = () => step("sin", this);
  cos = () => step("cos", this);
  exp = () => step("exp", this);
  sign = () => step("sign", this);
  /** The angle of the way that goes `this` up and `across` to the side. */
  atan2 = (across: Value) => step("atan2", this, across);
  round = () => this.plus(0.5).floor();
  /** What is left of a division, below 0 for a number below 0. Mostly `wrap` is what you want. */
  rest = (b: Value) => step("rest", this, b);
  clamp = (low: Value = 0, high: Value = 1) => this.max(low).min(high);
  /** 0 below `from`, 1 above `to`, and a soft way between them. */
  soft = (from: Value, to: Value) => {
    const t = this.minus(from).over(num(to).minus(from)).clamp();
    return t.times(t).times(num(3).minus(t.times(2)));
  };
  /** From this number to another one. */
  mix = (to: Value, share: Value) => this.plus(num(to).minus(this).times(share));
  below = (b: Value) => new Num("<", [this, num(b)]);
  above = (b: Value) => new Num("<", [num(b), this]);
  is = (b: Value) => new Num("is", [this, num(b)]);
  and = (b: Num) => new Num("and", [this, b]);
  or = (b: Num) => new Num("or", [this, b]);
  not = () => new Num("not", [this]);
  /**
   * For a number that stays the same for many neighbours in a row, such as the number of a wide field. What follows from it is then worked out only when
   * it changes. It makes no other picture, only a faster one on the processor.
   */
  steady = () => new Num("steady", [this]);
}

export const num = (value: Value): Num => (value instanceof Num ? value : new Num("fixed", [], { value }));
function step(op: string, ...values: Value[]): Num {
  const args = values.map(num);
  if (args.every((arg) => arg.op === "fixed")) return num(FIXED[op]!(...args.map(({ more }) => more.value!)));
  return new Num(op, args);
}
/** One of two numbers. Both are worked out, so it is for short ways. */
export const when = (test: Num, yes: Value, no: Value): Num => new Num("when", [test, num(yes), num(no)]);
/** The same for a colour, or for a whole drawing. */
export const pick = <const Many extends readonly Value[]>(test: Num, yes: Many, no: { readonly [K in keyof Many]: Value }): { -readonly [K in keyof Many]: Num } =>
  yes.map((value, i) => when(test, value, no[i]!)) as { -readonly [K in keyof Many]: Num };
/** The same as `chanceOf` in a drawing. */
export const chance = (a: Value, b: Value = 0, c: Value = 0): Num => step("chance", a, b, c);
export const hypot = (a: Value, b: Value): Num => num(a).times(a).plus(num(b).times(b)).sqrt();

/** Noise of the picture: it repeats at the edge of the tile, and finer layers come with a larger picture. */
export const noise = {
  /** Clouds from about -1 to 1. */
  fbm: (x: Value, y: Value, shape: NoiseShape) => new Num("fbm", [num(x), num(y)], { shape }),
  /** Sharp crests with wide valleys, 0 to 1. */
  ridged: (x: Value, y: Value, shape: NoiseShape) => new Num("ridged", [num(x), num(y)], { shape }),
  /** Plates: `edge` is 0 at the border of two of them, and `id` a number for each. */
  cells: (x: Value, y: Value, across: number, up: number) => {
    const pair = new Num("cells", [num(x), num(y)], { shape: { across, up, octaves: 1 } });
    return { edge: new Num("of", [pair], { field: "edge" }), id: new Num("of", [pair], { field: "id" }) };
  },
};

/** Works out all cells of a table. The function that it gives reads one field of one cell. */
export function table(columns: number, rows: number, fields: number, work: (column: number, row: number) => readonly number[]): (column: Value, row: Value, field?: Value) => Num {
  const values = new Float32Array(columns * rows * fields);
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) values.set(work(column, row), (row * columns + column) * fields);
  const own: Table = { columns, fields, values };
  return (column, row, field = 0) => new Num("read", [num(row).times(columns).plus(column).times(fields).plus(field)], { table: own });
}

/**
 * Things that lie over each other, such as hairs: `each` gives the height of one of them and what one must know about it. An item that fails one of its
 * `tests` is not there. Put the test first that most items fail.
 */
export function topmost<Name extends string>(count: number, from: Record<Name, number>, each: (item: Num) => { tests?: readonly Num[]; high: Num; own: Record<Name, Num> }): Record<Name | "high", Num> {
  const index = new Num("item");
  const { tests = [], high, own } = each(index);
  const names = Object.keys(from) as Name[];
  const loop: Loop = { count, index, tests, high, kept: names.map((name) => own[name]), from: names.map((name) => from[name]) };
  const whole = new Num("loop", [], { loop });
  const of = (field: number) => new Num("kept", [whole], { field });
  return Object.fromEntries([["high", of(0)], ...names.map((name, i) => [name, of(i + 1)])]) as Record<Name | "high", Num>;
}

/** What a drawing gets: the point on the tile in units of 1024, the colour of its surface from 0 to 255, and the settings of the surface. */
export interface Given {
  x: Num;
  y: Num;
  base: readonly [Num, Num, Num];
  /** A number of the surface, or `otherwise` when it does not say it. */
  setting: (name: string, otherwise?: number) => Num;
}
/** Settings for a drawing that is a part of another one. */
export const settings = (all: Readonly<Record<string, Value>>): Given["setting"] => (name, otherwise = 0) => num(all[name] ?? otherwise);
/** Red, green and blue from 0 to 255, and the height from 0 to 1. */
export type Drawn = [Num, Num, Num, Num];
export type Setting = readonly [name: string, otherwise: number];
export interface Graph {
  outs: Drawn;
  /** The settings that it reads, and what they are when the surface does not say it. */
  settings: Setting[];
  tables: Table[];
  /** The walls of laid stones in it, see stones.ts. */
  walls: Num[];
}

/** Records the steps of a drawing. */
export function graphOf(draw: (given: Given) => Drawn): Graph {
  const settings: Setting[] = [];
  const outs = draw({
    x: new Num("x"), y: new Num("y"), base: [0, 1, 2].map((field) => new Num("base", [], { field })) as [Num, Num, Num],
    setting: (name, otherwise = 0) => {
      let at = settings.findIndex(([known, value]) => known === name && value === otherwise);
      if (at === -1) at = settings.push([name, otherwise]) - 1;
      return new Num("setting", [], { field: at });
    },
  });
  const tables = new Set<Table>();
  const seen = new Set<Num>();
  const visit = (one: Num) => {
    if (seen.has(one)) return;
    seen.add(one);
    const { table: own, loop } = one.more;
    if (own) tables.add(own);
    for (const next of [...one.args, ...(loop ? [...loop.tests, loop.high, ...loop.kept] : [])]) visit(next);
  };
  outs.forEach(visit);
  return { outs, settings, tables: [...tables], walls: [...seen].filter(({ op }) => op === "stones") };
}
/** Two drawings with the same steps and the same tables paint the same. */
export function markOf({ tables }: Graph, code: string): string {
  let h = hash(code);
  for (const { values } of tables) for (const bits of new Uint32Array(values.buffer)) h = Math.imul(h ^ bits, 16777619);
  return `${hash(code)} ${h >>> 0}`;
}
