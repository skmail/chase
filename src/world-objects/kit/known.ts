/**
 * The fixed numbers of each tuft, curl or scale of a drawing. A picture asks for them millions of times, so they are worked out once,
 * when they are first needed. They must follow from the column and the row alone.
 */
export class Known {
  /** All fields of one cell lie beside each other, see `at`. */
  readonly values: Float64Array;
  private readonly columns: number;
  private readonly fields: number;
  private readonly work: (column: number, row: number) => readonly number[];

  constructor(columns: number, rows: number, fields: number, work: (column: number, row: number) => readonly number[]) {
    this.columns = columns;
    this.fields = fields;
    this.work = work;
    this.values = new Float64Array(columns * rows * fields).fill(NaN);
  }

  /** Where the first field of a cell is in `values`. Column and row are whole numbers inside the grid. */
  at(column: number, row: number): number {
    const at = (row * this.columns + column) * this.fields;
    if (Number.isNaN(this.values[at]!)) this.values.set(this.work(column, row), at);
    return at;
  }
}

/** A random number from 0 to 1 that belongs to three numbers. It costs a sine, so keep what does not change from point to point. */
export const chance = (a: number, b: number, c: number): number => {
  const value = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Works something out once for each set of settings, such as the colours in it. A drawing gets the same object for a whole strip of points. */
export function oncePer<V extends object, T>(work: (vars: V) => T): (vars: V) => T {
  let last: V | null = null;
  let known: T;
  return (vars) => {
    if (vars !== last) [known, last] = [work(vars), vars];
    return known;
  };
}
/** Colours that lie in the settings as `belly0`, `belly1` and `belly2`. To put the names together costs more than the drawing. */
export const coloursIn = <Name extends string>(...names: Name[]) =>
  oncePer((vars: Readonly<Record<string, number>>) => Object.fromEntries(names.map((name) => [name, [0, 1, 2].map((i) => vars[`${name}${i}`]!)])) as Record<Name, number[]>);
