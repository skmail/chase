/** Writes the steps of a drawing down as code, once for the processor and once for the graphics card. */
import type { Graph, Loop, Num } from "./num.ts";
import { HEADER, SPEC, STONES } from "./stones.ts";

/** How a language says it. */
interface Language {
  /** What is the same in a whole row is worked out once for the row. A graphics card has no rows. */
  hasRows: boolean;
  fixed: (value: number) => string;
  say: (step: Num, args: readonly string[]) => string;
  /** A name for a number that changes, and for one that does not. */
  open: (name: string, value: string) => string;
  keep: (name: string, value: string) => string;
  each: (item: string, count: string | number) => string;
}
interface Item {
  row: string[];
  point: string[];
  done: Set<Num>;
  /** Worked out for a whole row, and needed at each point. */
  stored: Set<Num>;
}
export interface Written {
  /** Once for a row. */
  row: string[];
  /** What says that the steady numbers changed, what is worked out then, and what must live from point to point for it. */
  first: string[];
  steps: string[];
  held: string[];
  /** For each point. */
  point: string[];
  outs: string[];
  /** The lists that keep the numbers of the items for a row, and how long each one is. */
  lists: [name: string, count: number][];
}

/** Steps that both languages write in the same way. */
const PLAIN = new Map([["+", "+"], ["-", "-"], ["*", "*"], ["/", "/"], ["<", "<"], ["and", "&&"], ["or", "||"], ["is", "=="], ["rest", "%"]]);
const isPlain = (op: string) => PLAIN.has(op) || op === "not";
const sayPlain = (op: string, [a, b]: readonly string[]) => (op === "not" ? `(!${a})` : `(${a} ${PLAIN.get(op)} ${b})`);

export function write({ outs }: Graph, language: Language): Written {
  const { hasRows, say, open, keep, each } = language;
  const [row, first, steps, held, point]: string[][] = [[], [], [], [], []] as [string[], string[], string[], string[], string[]];
  /** The steady numbers are worked out before everything else at a point. */
  let isFirst = 0;
  const done = new Set<Num>();
  const names = new Map<Num, string>();
  const lists: Written["lists"] = [];
  let item: Item | null = null;
  const nameOf = (one: Num) => names.get(one) ?? (names.set(one, `n${names.size}`), names.get(one)!);
  const isPoint = (one: Num) => !hasRows || one.byX || one.op === "steady";
  const placeOf = (one: Num) => (isPoint(one) ? (isFirst > 0 ? first! : point!) : one.bySteps ? steps! : row!);

  /** What needs no line of its own. */
  const noStep = (one: Num, forPoint: boolean): string | null => {
    if (one.op === "fixed") return language.fixed(one.more.value!);
    if (one.op === "x" || one.op === "y") return one.op;
    if (one.op === "kept") return need(one.args[0]!, forPoint) + `_${one.more.field}`;
    return one.op === "steady" && !hasRows ? need(one.args[0]!, forPoint) : null;
  };
  const need = (one: Num, forPoint: boolean): string => {
    const known = noStep(one, forPoint);
    if (known) return known;
    const [name, own] = [nameOf(one), one.byItem ? item! : { row: placeOf(one), point: placeOf(one), done, stored: null }];
    const here = isPoint(one);
    if (!own.done.has(one)) {
      own.done.add(one);
      if (one.op === "steady") writeSteady(name, one.args[0]!);
      else if (one.more.loop) writeLoop(name, one.more.loop, placeOf(one));
      else if (one.op !== "item") writeStep(name, one, here ? own.point : own.row);
    }
    if (own.stored && forPoint && !here && !own.stored.has(one)) {
      own.stored.add(one);
      own.point.push(keep(name, `q${name}[j]`));
    }
    return name;
  };
  const writeSteady = (name: string, value: Num): void => {
    isFirst++;
    const now = need(value, true);
    isFirst--;
    held!.push(`let ${name};`);
    first!.push(`if (${name} !== ${now}) { ${name} = ${now}; isNew = true; }`);
  };
  const writeStep = (name: string, one: Num, into: string[]): void => {
    const said = say(one, one.args.map((arg) => need(arg, isPoint(one))));
    if (!one.byItem && one.bySteps && isFirst > 0) {
      // The next steady number follows from this one, so it cannot wait for the steps.
      first!.push(keep(name, said));
      return;
    }
    if (one.byItem || isPoint(one) || !one.bySteps) {
      into.push(keep(name, said));
      return;
    }
    held!.push(`let ${name};`);
    steps!.push(`${name} = ${said};`);
  };
  const writeLoop = (name: string, { count, index, tests, high, kept, from }: Loop, into: string[]): void => {
    const own: Item = { row: [], point: [], done: new Set(), stored: new Set() };
    item = own;
    const isIn = (test: Num) => { const text = need(test, isPoint(test)); (isPoint(test) ? own.point : own.row).push(`if (!${text}) { continue; }`); };
    tests.filter((test) => !isPoint(test)).forEach(isIn);
    tests.filter(isPoint).forEach(isIn);
    const top = need(high, true);
    own.point.push(`if (${top} > ${name}_0) {`, `${name}_0 = ${top};`);
    // What only the item on top must know is worked out here, unless another step needed it before.
    const last = kept.map((one, i) => `${name}_${i + 1} = ${need(one, true)};`);
    own.point.push(...last, "}");
    item = null;
    const start = [open(`${name}_0`, language.fixed(0)), ...from.map((value, i) => open(`${name}_${i + 1}`, language.fixed(value)))];
    const itemName = nameOf(index);
    if (!hasRows) {
      into.push(...start, each(itemName, count), ...own.point, "}");
      return;
    }
    // Only the items that this row has, one after the other.
    for (const one of own.stored) lists.push([`q${nameOf(one)}`, count]);
    // The items are gone through again when a number changes that they follow from.
    const inSteps = [index, high, ...tests, ...kept].some((one) => own.done.has(one)) && [...own.done].some((one) => one.bySteps && !one.byX);
    if (inSteps) held!.push(`let live${name} = 0;`);
    (inSteps ? steps! : row!).push(inSteps ? `live${name} = 0;` : `let live${name} = 0;`, each(itemName, count), ...own.row, ...[...own.stored].map((one) => `q${nameOf(one)}[live${name}] = ${nameOf(one)};`), `live${name}++;`, "}");
    into.push(...start, `for (let j = 0; j < live${name}; j++) {`, ...own.point, "}");
  };
  return { outs: outs.map((one) => need(one, true)), row: row!, first: first!, steps: steps!, held: held!, point: point!, lists };
}

const MATHS = new Set(["min", "max", "pow", "floor", "sqrt", "abs", "sin", "cos", "exp", "atan2", "sign"]);
/** For the processor. `T` are the tables and `S` the kinds of noise. */
export function forProcessor(graph: Graph, hasRows = true): Written & { shapes: object[] } {
  const shapes: object[] = [];
  const shapeOf = (shape: object) => (shapes.push(shape), `S${shapes.length - 1}`);
  const written = write(graph, {
    hasRows,
    fixed: (value) => (value < 0 ? `(${value})` : `${value}`),
    open: (name, value) => `let ${name} = ${value};`,
    keep: (name, value) => `const ${name} = ${value};`,
    each: (item, count) => `for (let ${item} = 0; ${item} < ${count}; ${item}++) {`,
    say: ({ op, more }, args) => {
      if (isPlain(op)) return sayPlain(op, args);
      if (MATHS.has(op)) return `Math.${op}(${args.join(", ")})`;
      const [a, b, c] = args;
      switch (op) {
        case "fract": return `(${a} - Math.floor(${a}))`;
        case "wrap": return `(((${a} % ${b}) + ${b}) % ${b})`;
        case "when": return `(${a} ? ${b} : ${c})`;
        case "chance": return `chance(${args.join(", ")})`;
        case "stones": return `masonry(${a}, ${b}, noise, { ${SPEC.map((name, i) => `${name}: ${args[i + 2]}`).join(", ")} })`;
        case "base": return `base[${more.field}]`;
        case "setting": return `Number(vars[${JSON.stringify(graph.settings[Number(more.field)]![0])}] ?? ${graph.settings[Number(more.field)]![1]})`;
        case "read": return `T${graph.tables.indexOf(more.table!)}[${a}]`;
        case "cells": return `noise.cells(${a}, ${b}, ${more.shape!.across}, ${more.shape!.up})`;
        case "of": return `${a}.${more.field}`;
        case "fbm": case "ridged": return `noise.${op}(${a}, ${b}, ${shapeOf(more.shape!)})`;
        default: throw new Error(`A drawing has no step "${op}"`);
      }
    },
  });
  return { ...written, shapes };
}

const decimal = (value: number) => { const text = `${Math.fround(value) === value ? value : Number(value.toPrecision(9))}`; return /[.e]/.test(text) ? text : `${text}.0`; };
/** Where the colour, the settings and each table begin in the numbers that the card gets. */
export function givenOf({ settings, tables, walls }: Graph): { starts: number[]; wallsAt: number; length: number } {
  let length = 3 + settings.length;
  const starts = tables.map(({ values }) => { const start = length; length += values.length; return start; });
  // The stones of the walls follow after everything else, because how many there are depends on the settings.
  return { starts, wallsAt: length, length: length + walls.length * HEADER };
}
/** What says how each wall of a drawing is laid, out of the settings of its surface. Null when it has none. */
export function wallsOf(graph: Graph): string | null {
  if (graph.walls.length === 0) return null;
  const specs = graph.walls.map(({ args }) => args.slice(2));
  const { point, outs } = forProcessor({ ...graph, outs: specs.flat() as unknown as Graph["outs"] }, false);
  return [...point, `return [${specs.map((_, i) => `[${outs.slice(i * SPEC.length, (i + 1) * SPEC.length).join(", ")}]`).join(", ")}];`].join("\n");
}
/** A number below 0 has only whole powers, and the card would not know them. */
const cardPower = (a: string, b: string) => (b === "2.0" ? `(${a} * ${a})` : /^\(?-?\d+\.0\)?$/.test(b) ? `whole_power(${a}, ${b})` : `power(${a}, ${b})`);
export function forCard(graph: Graph): string {
  const { starts, wallsAt } = givenOf(graph);
  const { point, outs } = write(graph, {
    hasRows: false,
    fixed: (value) => (value < 0 ? `(${decimal(value)})` : decimal(value)),
    open: (name, value) => `var ${name} = ${value};`,
    keep: (name, value) => `let ${name} = ${value};`,
    each: (item, count) => `for (var i${item} = 0u; i${item} < ${count}u; i${item}++) { let ${item} = f32(i${item});`,
    say: (step, args) => {
      const { op, more } = step;
      if (isPlain(op)) return sayPlain(op, args);
      const [a, b, c] = args;
      switch (op) {
        case "stones": return `stones(vec2f(${a}, ${b}), ${wallsAt + graph.walls.indexOf(step) * HEADER}u)`;
        case "pow": return cardPower(a!, b!);
        case "wrap": return `wrapped(${a}, ${b})`;
        case "when": return `select(${c}, ${b}, ${a})`;
        case "base": return `given[${more.field}]`;
        case "setting": return `given[${3 + Number(more.field)}]`;
        case "read": return `given[${starts[graph.tables.indexOf(more.table!)]}u + u32(${a})]`;
        case "cells": return `cells(vec2f(${a}, ${b}), vec2i(${more.shape!.across}, ${more.shape!.up}))`;
        case "of": return `${a}.${step.args[0]!.op === "stones" ? more.field : more.field === "edge" ? "x" : "y"}`;
        case "fbm": case "ridged": return `${op}(vec2f(${a}, ${b}), vec2i(${more.shape!.across}, ${more.shape!.up}), ${more.shape!.octaves})`;
        default: return `${op}(${args.join(", ")})`;
      }
    },
  });
  return `${HEAD}${graph.walls.length > 0 ? STONES : ""}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) at: vec3u) {
  if (at.x >= work.size || at.y >= work.rows) { return; }
  let x = (f32(at.x) + 0.5) / f32(work.size) * 1024.0;
  let y = (f32(at.y + work.first) + 0.5) / f32(work.size) * 1024.0;
  ${point.join("\n  ")}
  let place = at.y * work.size + at.x;
  picture[place] = pack4x8unorm(vec4f(${outs.slice(0, 3).join(", ")}, 255.0) / 255.0);
  picture[work.size * work.rows + place] = bitcast<u32>(clamp(${outs[3]}, 0.0, 1.0) * 255.0);
}
`;
}

/** The noise is that of noise.ts, with the same whole numbers, so both sides draw the same picture. */
const HEAD = `struct Work { size: u32, first: u32, rows: u32, seed: u32 }
@group(0) @binding(0) var<uniform> work: Work;
@group(0) @binding(1) var<storage, read> given: array<f32>;
@group(0) @binding(2) var<storage, read_write> picture: array<u32>;

fn whole_power(a: f32, b: f32) -> f32 { let size = power(abs(a), b); return select(size, -size, a < 0.0 && fract(b * 0.5) > 0.25); }
fn power(a: f32, b: f32) -> f32 { return select(0.0, pow(max(a, 1e-30), b), a > 0.0); }
fn wrapped(a: f32, b: f32) -> f32 { let r = a - b * floor(a / b); return select(select(r, r + b, r < 0.0), r - b, r >= b); }
/** The same as chanceOf in num.ts. */
fn chance(a: f32, b: f32, c: f32) -> f32 {
  let at = bitcast<vec3u>(vec3i(floor(vec3f(a, b, c) + 0.5)));
  var h = ((at.x + 7u) * 374761393u) ^ ((at.y + 13u) * 668265263u) ^ (at.z * 1103515245u);
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32(h ^ (h >> 16u)) / 4294967296.0;
}
fn around(a: vec2i, b: vec2i) -> vec2u { return vec2u(((a % b) + b) % b); }
fn random_at(at: vec2u, seed: u32) -> f32 {
  var h = (at.x * 374761393u) ^ (at.y * 668265263u) ^ (seed * 1274126177u);
  h = (h ^ (h >> 13u)) * 1103515245u;
  return f32(h ^ (h >> 16u)) / 4294967296.0;
}
fn slope(at: vec2i, grid: vec2i, seed: u32, way: vec2f) -> f32 {
  let angle = random_at(around(at, grid), seed) * 6.283185307;
  return dot(vec2f(cos(angle), sin(angle)), way);
}
fn gradient(at: vec2f, grid: vec2i, seed: u32) -> f32 {
  let field = floor(at);
  let d = at - field;
  let cell = vec2i(field);
  let s = d * d * d * (d * (d * 6.0 - 15.0) + 10.0);
  let left = mix(slope(cell, grid, seed, d), slope(cell + vec2i(0, 1), grid, seed, d - vec2f(0.0, 1.0)), s.y);
  let right = mix(slope(cell + vec2i(1, 0), grid, seed, d - vec2f(1.0, 0.0)), slope(cell + vec2i(1, 1), grid, seed, d - vec2f(1.0, 1.0)), s.y);
  return mix(left, right, s.x) * 1.5;
}
fn layered(at: vec2f, shape: vec2i, octaves: i32, crests: bool) -> f32 {
  let finest = max(shape.x, shape.y);
  let pixels = i32(work.size);
  let limit = select(0, pixels / 2, pixels > 1024 && (finest << u32(octaves - 1)) >= 200);
  var sum = 0.0;
  var total = 0.0;
  var weight = 1.0;
  for (var i = 0; i < octaves || (finest << u32(i)) <= limit; i++) {
    let too_fine = i > 0 && (min(shape.x, shape.y) << u32(i)) > pixels;
    if (!too_fine) {
      let grid = vec2i(shape.x << u32(i), shape.y << u32(i));
      let own = gradient(at / 1024.0 * vec2f(grid), grid, work.seed ^ u32(i));
      sum += select(own, 1.0 - min(abs(own) * 1.6, 1.0), crests) * weight;
    }
    if (too_fine || i < octaves) { total += weight; }
    weight *= 0.5;
  }
  return sum / total;
}
fn fbm(at: vec2f, shape: vec2i, octaves: i32) -> f32 { return layered(at, shape, octaves, false); }
fn ridged(at: vec2f, shape: vec2i, octaves: i32) -> f32 { return layered(at, shape, octaves, true); }
/** The distance to the border of the plate, and its number. */
fn cells(at: vec2f, grid: vec2i) -> vec2f {
  let place = at / 1024.0 * vec2f(grid);
  let cell = vec2i(floor(place));
  var first = 1e9;
  var second = 1e9;
  var id = 0.0;
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let one = cell + vec2i(i, j);
      let own = around(one, grid);
      let d = vec2f(one) + vec2f(random_at(own, work.seed ^ 101u), random_at(own, work.seed ^ 202u)) - place;
      let far = dot(d, d);
      if (far < first) { second = first; first = far; id = random_at(own, work.seed ^ 303u); } else { second = min(second, far); }
    }
  }
  return vec2f(sqrt(second) - sqrt(first), id);
}
`;
