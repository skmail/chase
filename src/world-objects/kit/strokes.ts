/**
 * Strokes as plain data. A `Draw` is a function and cannot be sent to another worker, but what it does on a canvas can: it is recorded once here, and
 * played there. So the other worker needs nothing of the object that the drawing belongs to.
 */
import type { Draw } from "./draw.ts";

type Context = OffscreenCanvasRenderingContext2D;
/** `call` a word of the canvas, `set` one of its values, or make a gradient. A gradient is known by its number. */
type Stroke = readonly ["call", string, readonly unknown[]] | readonly ["set", string, unknown] | readonly ["gradient", string, readonly number[]] | readonly ["stop", number, number, string];
export type Strokes = readonly Stroke[];

/** What gives nothing back, so it can be done later. */
const WORDS = new Set([
  "save", "restore", "beginPath", "closePath", "moveTo", "lineTo", "arc", "arcTo", "ellipse", "rect", "roundRect", "quadraticCurveTo", "bezierCurveTo", "fill", "stroke", "clip", "fillRect",
  "strokeRect", "clearRect", "fillText", "strokeText", "translate", "rotate", "scale", "transform", "setLineDash",
]);
/** The values that a drawing finds when it begins. */
const FIRST = { globalAlpha: 1, lineWidth: 1, fillStyle: "#000000", strokeStyle: "#000000", globalCompositeOperation: "source-over" };
class Gradient {
  readonly number: number;
  private readonly strokes: Stroke[];
  constructor(number: number, strokes: Stroke[]) {
    [this.number, this.strokes] = [number, strokes];
  }
  addColorStop(at: number, color: string): void {
    this.strokes.push(["stop", this.number, at, color]);
  }
}
/** The drawing wants to know something that only a real canvas knows. */
class Unknown extends Error {}

/** Null when a drawing cannot be recorded, because it reads the canvas or puts pictures on it. */
export function record(draw: Draw, ...given: Parameters<Draw> extends [unknown, ...infer Rest] ? Rest : never): Strokes | null {
  const strokes: Stroke[] = [];
  let gradients = 0;
  let values: Record<string, unknown> = { ...FIRST };
  const before: Record<string, unknown>[] = [];
  const get = (_: object, name: string | symbol) => {
    const word = String(name);
    if (word === "createLinearGradient" || word === "createRadialGradient" || word === "createConicGradient") return (...args: number[]) => { strokes.push(["gradient", word, args]); return new Gradient(gradients++, strokes); };
    if (WORDS.has(word)) return (...args: unknown[]) => {
      if (args.some((arg) => typeof arg === "object" && !Array.isArray(arg))) throw new Unknown(word);
      if (word === "save") before.push({ ...values });
      if (word === "restore") values = before.pop() ?? values;
      strokes.push(["call", word, args]);
    };
    if (word in values) return values[word];
    throw new Unknown(word);
  };
  const set = (_: object, name: string | symbol, value: unknown) => {
    values[String(name)] = value;
    strokes.push(["set", String(name), value instanceof Gradient ? { gradient: value.number } : value]);
    return true;
  };
  try {
    draw(new Proxy({}, { get, set }) as Context, ...given);
    return strokes;
  } catch (error) {
    if (error instanceof Unknown) return null;
    throw error;
  }
}

/** The same drawing again. It takes its numbers from the recording, and asks for nothing. */
export const play = (strokes: Strokes): Draw => (ctx) => {
  const gradients: CanvasGradient[] = [];
  const own = ctx as unknown as Record<string, unknown> & Record<string, (...args: readonly unknown[]) => unknown>;
  for (const [kind, name, one, color] of strokes) {
    if (kind === "call") own[name]!(...(one as readonly unknown[]));
    else if (kind === "gradient") gradients.push(own[name]!(...(one as readonly number[])) as CanvasGradient);
    else if (kind === "stop") gradients[name]!.addColorStop(one as number, color!);
    else (own as Record<string, unknown>)[name] = typeof one === "object" && one !== null && "gradient" in one ? gradients[Number(one.gradient)] : one;
  }
};
