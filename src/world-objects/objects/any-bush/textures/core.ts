import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { leafHalf } from "../parts/leaves.ts";

/** Leaves side by side and rows of leaves in one tile. */
const [ACROSS, UP] = [10, 12];
/** Length of a leaf in drawing units. */
const LONG = 168;

interface Laid { x: number; y: number; cos: number; sin: number; size: number; level: number; tone: number; lean: number }
let pile: Laid[] | null = null;

/** The same leaves for every pixel: each one has its place, turn, size and level. */
function pileOf(): Laid[] {
  if (pile) return pile;
  const rng = createRng(41);
  pile = Array.from({ length: ACROSS * UP }, (_, i): Laid => {
    const [c, r] = [i % ACROSS, Math.floor(i / ACROSS)];
    const turn = rng.range(-1.5, 1.5);
    return {
      x: ((c + (r % 2) * 0.5 + rng.range(-0.35, 0.35)) / ACROSS) * 1024, y: ((r + rng.range(-0.4, 0.4)) / UP) * 1024,
      cos: Math.cos(turn), sin: Math.sin(turn), size: LONG * rng.range(0.75, 1.15), level: rng.range(0, 1), tone: rng.range(-1, 1), lean: rng.range(-1, 1),
    };
  });
  return pile;
}

const pixel: Pixel = (x, y, noise, base, vars: TextureVars) => {
  const leaves = pileOf();
  const [half, tip] = [Number(vars.half), Number(vars.tip)];
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const [column, row] = [Math.floor((x / 1024) * ACROSS), Math.floor((y / 1024) * UP)];
  let [top, across, along, rim] = [-1, 0, 0, 0];
  let seen: Laid | null = null;
  for (let r = row - 2; r <= row + 2; r++) {
    for (let c = column - 3; c <= column + 2; c++) {
      const leaf = leaves[((r + UP) % UP) * ACROSS + ((c + ACROSS) % ACROSS)]!;
      const dx = x - leaf.x - Math.floor(c / ACROSS) * 1024;
      const dy = y - leaf.y - Math.floor(r / UP) * 1024;
      const b = (dx * leaf.sin + dy * leaf.cos) / leaf.size + 0.5;
      if (b <= 0 || b >= 1) continue;
      const a = (dx * leaf.cos - dy * leaf.sin) / leaf.size;
      const inside = leafHalf(b, tip) * half - Math.abs(a);
      if (inside <= 0) continue;
      const height = leaf.level * 0.5 + b * 0.2 + Math.min(inside * 1.4, 0.12) + a * leaf.lean * 0.3;
      if (height > top) [top, seen, across, along, rim] = [height, leaf, Math.abs(a), b, inside];
    }
  }
  if (!seen) return [base[0] * (0.5 + grain * 0.2), base[1] * (0.5 + grain * 0.2), base[2] * (0.5 + grain * 0.2), 0.08 + grain * 0.06];
  const rib = Math.exp(-((across / 0.014) ** 2));
  const place = (((along - across * 0.7 + 4) % 0.14) + 0.14) % 0.14;
  const vein = Math.max(rib, Math.exp(-((Math.min(place, 0.14 - place) / 0.011) ** 2)) * 0.4 * Math.min(rim * 8, 1));
  const light = (0.7 + seen.level * 0.32 + seen.tone * 0.09 + along * 0.08) * (0.98 + cloud * 0.18 + grain * 0.26) * (1 + vein * 0.24);
  const warm = seen.tone * 0.07;
  const height = 0.14 + top * 0.92 - vein * 0.03 + grain * 0.05;
  return [base[0] * light * (1 + warm), base[1] * light, base[2] * light * (1 - warm), Math.min(Math.max(height, 0), 1)];
};

const step = (value: number) => Math.round(value * 5) / 5;

/** Many leaves in relief, as large as the real leaves in front of them. */
export function coreTexture(length: number, width: number, tip: number): TextureSpec {
  const metres = 2 ** (Math.round(Math.log2((length * 1024) / LONG) * 3) / 3);
  return { metres, reliefDepth: metres * 0.04, vars: { half: Math.max(step(width), 0.2) / 2, tip: step(tip) }, pixel, draw: () => {}, relief: () => {} };
}
