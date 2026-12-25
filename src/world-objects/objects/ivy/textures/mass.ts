import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { halfOutline, type LeafForm } from "../parts/leaves.ts";
import { round } from "./leaf.ts";

/** Leaves side by side and rows of leaves in one tile. */
const [ACROSS, UP] = [8, 11];
/** Length of a leaf in drawing units. */
const LONG = 205;

interface Laid { x: number; y: number; cos: number; sin: number; size: number; level: number; tone: number; young: number; lean: number }
const laid = new Map<string, { leaves: Laid[]; outline: [number, number][] }>();

/** The same leaves for every pixel: each one has its place, turn, size and level in the pile. */
function pileFor(vars: TextureVars) {
  const key = `${vars.half} ${vars.lobes} ${vars.heart}`;
  const known = laid.get(key);
  if (known) return known;
  const rng = createRng(77);
  const leaves = Array.from({ length: ACROSS * UP }, (_, i): Laid => {
    const [c, r] = [i % ACROSS, Math.floor(i / ACROSS)];
    const turn = rng.range(-0.75, 0.75);
    return {
      x: ((c + (r % 2) * 0.5 + rng.range(-0.3, 0.3)) / ACROSS) * 1024, y: ((r + rng.range(-0.35, 0.35)) / UP) * 1024,
      cos: Math.cos(turn), sin: Math.sin(turn), size: LONG * rng.range(0.78, 1.18), level: rng.range(0, 1), tone: rng.range(-1, 1), young: rng.range(0, 1), lean: rng.range(-1, 1),
    };
  });
  const form: LeafForm = { half: Number(vars.half), lobes: Number(vars.lobes), heart: Number(vars.heart) };
  const made = { leaves, outline: [...halfOutline(form), [0, 1] as [number, number]] };
  laid.set(key, made);
  return made;
}

/** Half the width of a leaf at a place between its foot and its tip. */
function widthAt(outline: readonly [number, number][], along: number): number {
  const [low] = outline as [[number, number]];
  if (along < low[1]) return low[0] * Math.sqrt(Math.max(1 - (low[1] - along) / 0.08, 0));
  for (let k = 1; k < outline.length; k++) {
    const [[a, from], [b, to]] = [outline[k - 1]!, outline[k]!];
    if (along > to) continue;
    const t = (along - from) / (to - from);
    // Rounded shoulders, and a hollow curve between two lobes.
    return a + (b - a) * (b > a ? Math.sqrt(t) : k === outline.length - 1 ? t ** 1.35 : t * (2 - t));
  }
  return 0;
}

const pixel: Pixel = (x, y, noise, base, vars) => {
  const { leaves, outline } = pileFor(vars);
  const season = Number(vars.season);
  const bend = noise.fbm(x, y, { across: 14, up: 14, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const [column, row] = [Math.floor((x / 1024) * ACROSS), Math.floor((y / 1024) * UP)];
  let top = -1;
  let seen: Laid | null = null;
  let [across, along, rim] = [0, 0, 0];
  for (let r = row - 4; r <= row + 1; r++) {
    for (let c = column - 2; c <= column + 2; c++) {
      const leaf = leaves[((r + UP) % UP) * ACROSS + ((c + ACROSS) % ACROSS)]!;
      const dx = x - leaf.x - Math.floor(c / ACROSS) * 1024;
      const dy = y - leaf.y - Math.floor(r / UP) * 1024;
      // The tip hangs down, and the picture is painted from the top.
      const b = (dx * leaf.sin + dy * leaf.cos) / leaf.size;
      if (b < -0.25 || b > 1) continue;
      const a = (dx * leaf.cos - dy * leaf.sin) / leaf.size;
      const inside = widthAt(outline, b) * (1 + bend * 0.12) - Math.abs(a);
      if (inside <= 0) continue;
      const height = leaf.level * 0.4 + b * 0.24 + Math.min(inside * 1.6, 0.13) + a * leaf.lean * 0.3;
      if (height > top) [top, seen, across, along, rim] = [height, leaf, a, b, inside];
    }
  }
  if (!seen) return [base[0] * 0.34, base[1] * 0.36, base[2] * 0.34, 0.06 + grain * 0.04];
  const side = Math.abs(across);
  const reach = Math.hypot(side, along);
  const angle = Math.atan2(side, along);
  const hand = Math.exp(-((((angle - 0.72) * reach) / 0.016) ** 2)) * (1 - Math.min(reach, 1)) * Math.min(Number(vars.half) * 1.8, 1);
  const rib = Math.exp(-((side / 0.014) ** 2));
  const place = (((along - side * 0.7 + bend * 0.03 + 4) % 0.15) + 0.15) % 0.15;
  const feather = Math.exp(-((Math.min(place, 0.15 - place) / 0.011) ** 2)) * 0.4 * Math.min(rim * 8, 1);
  const vein = Math.max(rib, hand, feather);
  const light = (0.72 + seen.level * 0.34 + seen.tone * 0.1 + along * 0.1) * (0.96 + cloud * 0.18 + grain * 0.26);
  const young = Math.max(seen.young - 0.72, 0) * 1.5 * (1 - season);
  const turned = season * (seen.tone * 0.5 + 0.3) * 0.5;
  const tone = (from: number, fresh: number, late: number) => {
    const living = from * (1 + young * fresh) * (1 + turned * late) * light;
    return living * (1 + vein * 0.28);
  };
  const height = 0.12 + top * 0.98 - vein * 0.035 + grain * 0.05 + cloud * 0.03;
  return [tone(base[0], 0.9, 0.35), tone(base[1], 0.6, 0.55), tone(base[2], 0.25, -0.2), Math.min(Math.max(height, 0), 1)];
};

/** Many leaves in relief, as large as the real leaves in front of them. */
export function massTexture(length: number, form: LeafForm, season: number): TextureSpec {
  const metres = (length * 1024) / LONG;
  return { metres, reliefDepth: length * 0.3, vars: { half: Math.round(form.half * 10) / 10, lobes: round(form.lobes), heart: round(form.heart), season: round(season) }, pixel, draw: () => {}, relief: () => {} };
}
