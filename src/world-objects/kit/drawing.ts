/**
 * A small library to draw textures. A drawing is written once, with words such as `x.over(8).fract()` and `noise.fbm(x, y, …)`, and it is painted on the
 * graphics card, or on the processor where there is no card. Every surface of every object can take it, and so can a game alone.
 *
 *   export const stripes = drawing(({ x, y, base: [r, g, b] }) => {
 *     const line = x.over(64).fract().soft(0.4, 0.6);
 *     const light = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 }).times(0.1).plus(1);
 *     return [r.times(light), g.times(light), b.times(line), line.times(0.5)];
 *   });
 *   surface({ name: "cloth", color: "#884422", texture: { pixel: stripes, … } });
 */
import type { Pixel, TextureVars } from "./draw.ts";
import { forCard, forProcessor, givenOf, wallsOf } from "./drawing/code.ts";
import { chanceOf, type Drawn, type Given, graphOf, markOf, type Setting } from "./drawing/num.ts";
import { masonry } from "./masonry.ts";
import type { Noise } from "./noise.ts";

export { chance, chanceOf, hypot, noise, num, pick, settings, table, topmost, when, type Drawn, type Given, type Num, type Value } from "./drawing/num.ts";
export { stonesOf } from "./drawing/stones.ts";

type Base = readonly [number, number, number];
type Numbers = Uint8ClampedArray | Float32Array | Float64Array;
/** The points of one row, `step` apart from each other: colours by fours, and one height for each. */
export interface Row {
  from: number;
  step: number;
  count: number;
  y: number;
  colors: Numbers;
  heights: Numbers;
  start: number;
}
type PaintRow = (row: Row, noise: Noise, base: Base, vars: TextureVars) => void;
/** A drawing as plain data. It can go to another worker, which then needs nothing of the object that it belongs to. */
export interface Recipe {
  /** Two drawings with the same mark paint the same. */
  mark: string;
  /** For the processor, and for the graphics card. */
  code: string;
  card: string;
  /** The settings that it reads, and what they are when the surface does not say it. */
  settings: readonly Setting[];
  tables: readonly Float32Array[];
  /** Where each table begins in the numbers for the card, and how many numbers there are. */
  starts: readonly number[];
  length: number;
  /** How its walls of laid stones are laid, as code that gets `vars`, and where the card looks for them. */
  walls: string | null;
  wallsAt: number;
  shapes: readonly object[];
}
/** It is a `Pixel`, so it goes wherever one goes, and its two faster ways are used by whoever knows them. */
export interface Drawing extends Pixel {
  /** The same drawing as a part of another one: `const wood = woodPixel.with(given)`. */
  with: (given: Given) => Drawn;
  recipe: Recipe;
  row: PaintRow;
}
export const isDrawing = (pixel: Pixel): pixel is Drawing => "recipe" in pixel;

function write(draw: (given: Given) => Drawn): Recipe {
  const graph = graphOf(draw);
  const { row, first, steps, held, point, outs, lists, shapes } = forProcessor(graph);
  const code = [
    ...graph.tables.map((_, i) => `const T${i} = tables[${i}];`), ...shapes.map((_, i) => `const S${i} = shapes[${i}];`),
    ...lists.map(([name, count]) => `const ${name} = new Float64Array(${count});`),
    "return ({ from, step, count, y, colors, heights, start }, noise, base, vars) => {", ...row, ...held,
    "for (let column = 0; column < count; column++) {", "const x = from + column * step;", ...(steps.length > 0 ? ["let isNew = false;", ...first, "if (isNew) {", ...steps, "}"] : first), ...point,
    "const at = start + column;", ...outs.slice(0, 3).map((out, i) => `colors[at * 4 + ${i}] = ${out};`), "colors[at * 4 + 3] = 255;", `heights[at] = ${outs[3]};`, "}", "};",
  ].join("\n");
  return { mark: `drawing ${markOf(graph, code)}`, code, card: forCard(graph), settings: graph.settings, tables: graph.tables.map(({ values }) => values), ...givenOf(graph), walls: wallsOf(graph), shapes };
}

/** For an old drawing that asks for single points of a new one. Rows are much faster. */
function pointOf(draw: (given: Given) => Drawn): Pixel {
  const graph = graphOf(draw);
  const { point, outs, shapes } = forProcessor(graph, false);
  const code = [...graph.tables.map((_, i) => `const T${i} = tables[${i}];`), ...shapes.map((_, i) => `const S${i} = shapes[${i}];`), "return (x, y, noise, base, vars) => {", ...point, `return [${outs.join(", ")}];`, "};"];
  return new Function("tables", "shapes", "chance", "masonry", code.join("\n"))(graph.tables.map(({ values }) => values), shapes, chanceOf, masonry) as Pixel;
}

function drawingFrom(find: () => Recipe, draw?: (given: Given) => Drawn): Drawing {
  let recipe: Recipe | undefined;
  let made: PaintRow | undefined;
  const known = () => (recipe ??= find());
  // The steps are made into one plain function, because the engine makes that as fast as code by hand.
  const row: PaintRow = (...all) => (made ??= new Function("tables", "shapes", "chance", "masonry", known().code)(known().tables, known().shapes, chanceOf, masonry) as PaintRow)(...all);
  const [colors, heights] = [new Float64Array(4), new Float64Array(1)];
  let point: Pixel | undefined;
  const pixel: Pixel = (x, y, noise, base, vars) => {
    if (draw) return (point ??= pointOf(draw))(x, y, noise, base, vars);
    row({ from: x, step: 1, count: 1, y, colors, heights, start: 0 }, noise, base, vars);
    return [colors[0]!, colors[1]!, colors[2]!, heights[0]!];
  };
  // Textures are known by the source of their drawing, see `drawingKey`. All drawings of this library share one source, so each one says its mark.
  return Object.defineProperties(pixel, { recipe: { get: known }, with: { value: draw }, row: { value: row }, toString: { value: () => known().mark } }) as Drawing;
}
/** Many drawings are loaded, and few of them are painted. So nothing is worked out before somebody asks. */
export const drawing = (draw: (given: Given) => Drawn): Drawing => drawingFrom(() => write(draw), draw);
export const drawingOf = (recipe: Recipe): Drawing => drawingFrom(() => recipe);
