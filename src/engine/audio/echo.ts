/** What the place around the listener gives back: `seconds` until it is gone, `dark` 0 to 1 takes the high tones, and single echoes of walls. */
export interface EchoInput { rate: number; seconds: number; dark: number; walls: readonly { after: number; strong: number }[] }

/** Two channels of an echo, one after the other. A pure function, for a worker job. */
export function makeEcho({ rate, seconds, dark, walls }: EchoInput): Float32Array<ArrayBuffer> {
  const long = Math.round(rate * seconds);
  const out = new Float32Array(long * 2);
  for (let side = 0; side < 2; side++) {
    let seed = 7919 + side * 104729;
    let soft = 0;
    for (let i = 0; i < long; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const t = i / long;
      // High tones go first, as in a real wood.
      const keep = 1 - Math.min(dark * (0.6 + t * 0.6), 0.97);
      soft += (seed / 2 ** 31 - 1 - soft) * keep;
      const at = i / rate;
      let level = Math.exp(-6.9 * t) * Math.min(at / 0.012, 1);
      // Each side hears a wall a little earlier or later.
      for (const { after, strong } of walls) {
        const since = at - after - side * 0.011;
        if (since > 0) level += strong * Math.exp(-since / 0.045) * Math.min(since / 0.004, 1);
      }
      out[side * long + i] = soft * level;
    }
  }
  return out;
}
