/** Well-known rabbits as settings, and the coats that a new variation picks from. */
import type { Rng } from "../../../kit/rng.ts";

export const BREEDS = {
  wild: {},
  hare: { height: 0.27, furLength: 0.06, bodyLength: 1.1, weight: 0.25, legLength: 1.3, earLength: 1.42, earWidth: 1.05, earTips: 1, headSize: 0.95, muzzle: 1.12, cheeks: 0.9, eyeSize: 1.05, coat: "#8d7a63", back: "#54473a", eye: "#a87532" },
  white: { coat: "#e2ddd4", back: "#dad4ca", belly: "#e8e4dc", pale: 0.5, nose: "#c98f88", eye: "#9c3f45", weight: 0.75, furLength: 0.2, bodyLength: 1.14, neckRaise: 0.35, earLength: 1.05, legLength: 1, headTurn: -0.3 },
  lop: { hang: 1, earLength: 1.15, earWidth: 1.3, coat: "#a18a70", back: "#7c6550", belly: "#e0d3bf", nose: "#9a7867", weight: 0.8, headSize: 1.1, muzzle: 0.8, cheeks: 1.12, bodyLength: 0.95, legLength: 0.95, furLength: 0.5 },
  dutch: { coat: "#2b2725", back: "#211e1d", belly: "#2b2725", white: 0.6, nose: "#a5736c", eye: "#6b4327", weight: 0.65, headSize: 1.06, muzzle: 0.88, earLength: 0.68, bodyLength: 0.86, neckRaise: 0.75, legLength: 0.95, headTurn: 0.35 },
  young: { height: 0.1, bodyLength: 0.85, weight: 0.55, headSize: 1.35, muzzle: 0.72, cheeks: 1.05, eyeSize: 1.2, earLength: 0.6, earWidth: 1.1, legLength: 0.92, furLength: 0.45 },
} as const;

const COATS = [["#94806a", "#5f5143", "#d8cdbb"], ["#b48a5e", "#94693f", "#e0d3bf"], ["#7d7f84", "#5d5f65", "#bfc0c2"], ["#2b2725", "#211e1d", "#5a504a"], ["#d9cfc0", "#c9bba6", "#e8e4dc"], ["#6b4c38", "#4d3527", "#a58e78"]] as const;

export function varyRabbit(rng: Rng) {
  const [coat, back, belly] = rng.pick(COATS);
  return { coat, back, belly, white: rng.chance(0.3) ? rng.range(0.3, 0.9) : 0, hang: rng.chance(0.25) ? rng.range(0.7, 1) : 0, headTurn: rng.range(-0.4, 0.4), furLength: rng.range(0.1, 0.5) };
}
