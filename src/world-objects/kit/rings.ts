/**
 * Rings on the water, where something touches it: a step, a drop, a boat. Somebody who walks touches it again and again, and the rings
 * together are the wake. Three.js and the raw WebGPU painter take the same list.
 */

/** How many rings there are at most. The oldest one makes room. */
export const MOST_RINGS = 12;
/** Metres in a second, metres from one crest to the next, seconds until it is calm, and how steep the crests are. */
export const RING = { speed: 0.62, wide: 0.085, life: 3, steep: 0.62 } as const;

/**
 * What falls in with more than this strength leaves foam, and all of it at 2: metres at first, metres in a second, and seconds.
 */
export const SPLASH = { from: 1.2, wide: 0.14, speed: 0.22, life: 1.6 } as const;
/** The flecks of its foam: waves that never meet in the same way again. How often in a metre along x and z, and how strong. */
export const FLECKS = [[17, 9, 1], [-11, 19, 1], [6, -23, 1], [41, 27, 0.7], [-33, 47, 0.7], [71, -38, 0.5]] as const;

/** Three long waves: how often in a metre along x and z, and how fast. */
const SWELLS = [[0.9, 0.5, 1.1], [-0.6, 1.1, 1.45], [1.7, -0.8, 2.1]] as const;
/**
 * How something that floats lies on the water: metres up or down, and its lean around x and z in radians. `height` is that of the
 * waves, about 0.02 in a pond and 0.15 for a boat on the sea. Without a `seconds` that goes on it lies still.
 */
export function afloat(x: number, z: number, seconds: number, height = 0.03): { y: number; pitch: number; roll: number } {
  const out = { y: 0, pitch: 0, roll: 0 };
  for (const [u, v, speed] of SWELLS) {
    const turn = x * u + z * v - seconds * speed;
    out.y += (Math.sin(turn) * height) / 3;
    // The slope of the same wave, so that it leans with the water under it.
    out.pitch += (Math.cos(turn) * height * v) / 3;
    out.roll -= (Math.cos(turn) * height * u) / 3;
  }
  return out;
}

export class Rings {
  /** For each ring: x and z in the world, the second in which it began, and its strength. */
  readonly data = new Float32Array(MOST_RINGS * 4);
  /** So many of them have to be looked at. 0 costs nothing. */
  count = 0;
  private next = 0;

  /** `strength` is about 0.3 for a drop, 1 for a step and 2 for something heavy that falls in, which leaves foam. */
  touch(x: number, z: number, seconds: number, strength = 1): void {
    this.data.set([x, z, seconds, strength], this.next * 4);
    this.count = Math.max(this.count, this.next + 1);
    this.next = (this.next + 1) % MOST_RINGS;
  }
  /** Forgets the rings that are calm. true while there is one. */
  step(seconds: number): boolean {
    const isAlive = (i: number) => seconds - this.data[i * 4 + 2]! < RING.life;
    while (this.count > 0 && !isAlive(this.count - 1)) this.count--;
    if (this.count === 0) this.next = 0;
    return this.count > 0;
  }
}
