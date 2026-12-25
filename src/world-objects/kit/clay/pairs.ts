/** Remembers one whole number for each pair of points: the middle of an edge. Much quicker than a `Map`, whose keys would be objects. */
export class Pairs {
  private keys: Float64Array;
  private values: Int32Array;
  private count = 0;
  /** The place of the last question that found nothing. */
  private free = 0;

  constructor(expected: number) {
    const size = 2 ** Math.ceil(Math.log2(Math.max(expected, 16) * 2));
    this.keys = new Float64Array(size).fill(-1);
    this.values = new Int32Array(size);
  }

  private static key(a: number, b: number): number {
    return a < b ? a * 4194304 + b : b * 4194304 + a;
  }
  private placeOf(key: number): number {
    const { keys } = this;
    const mask = keys.length - 1;
    let at = (Math.imul(Math.floor(key / 4194304), 0x9e3779b1) ^ Math.imul(key % 4194304, 0x85ebca6b)) >>> 0;
    at = (at ^ (at >>> 15)) & mask;
    while (keys[at] !== -1 && keys[at] !== key) at = (at + 1) & mask;
    return at;
  }

  get(a: number, b: number): number | undefined {
    const key = Pairs.key(a, b);
    const at = this.placeOf(key);
    if (this.keys[at] === key) return this.values[at];
    this.free = at;
    return undefined;
  }

  /** Only right after `get` found nothing for the same pair. */
  add(a: number, b: number, value: number): void {
    this.keys[this.free] = Pairs.key(a, b);
    this.values[this.free] = value;
    if (++this.count * 2 > this.keys.length) this.grow();
  }

  private grow(): void {
    const { keys, values } = this;
    this.keys = new Float64Array(keys.length * 2).fill(-1);
    this.values = new Int32Array(keys.length * 2);
    keys.forEach((key, i) => {
      if (key < 0) return;
      const at = this.placeOf(key);
      this.keys[at] = key;
      this.values[at] = values[i]!;
    });
  }
}
