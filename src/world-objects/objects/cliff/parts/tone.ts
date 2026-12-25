/** What only pieces that join everything have on their rock: coloured layers, the dark line of the sea, and the tone of the ground at the foot. */
import { chance, step } from "./noise.ts";
import type { Rock } from "./rock.ts";
import type { Triple } from "./skin.ts";
import type { Towards } from "./turf.ts";

export interface RunTones {
  /** Metres along the line before the middle of the piece. */
  start: number;
  /** Height of the dark band that the sea leaves, or 0. */
  tide: number;
  /** From the colour of the rock, and of its loose stones, to that of the ground in front of it. */
  foot: Towards;
  loose: Towards;
}
/** Red rock lies in bands of these tones. */
const BANDS: readonly Triple[] = [[1, 1, 1], [1.2, 1.42, 1.62], [0.8, 0.72, 0.72], [1.06, 1.14, 1.12], [0.9, 0.84, 0.8], [1.14, 1.3, 1.36]];
/** Salt over the wet band. */
const SALT = 0.22;

const lineOf = (i: number, wide: number) => (i + 0.32 * chance(i, 8, 8, 77)) * wide;
/** Thin layers share a colour. */
const bandWidth = ({ settings: { layer } }: Rock) => layer * 1.15 * Math.ceil(0.6 / layer);
/** Height over the layers. */
export const levelOf = ({ across }: Rock) => (s: number, y: number, z: number) => s * across[0] + y * across[1] + z * across[2];

/** The lines where the colour of the rock changes at once. */
export function linesOf(rock: Rock, tide: number): { at: (s: number, y: number, z: number) => number; line: number }[] {
  if (!rock.run) return [];
  const lines = tide > 0.05 ? [tide, tide + SALT].map((line) => ({ at: (_: number, y: number) => y, line })) : [];
  if (rock.settings.kind !== "red sandstone") return lines;
  const [wide, at] = [bandWidth(rock), levelOf(rock)];
  const low = Math.floor(-1 / wide);
  return [...lines, ...Array.from({ length: Math.ceil((rock.run.top + 2) / wide) }, (_, i) => ({ at, line: lineOf(low + i, wide) }))];
}

function bandAt(rock: Rock, middle: Triple): Triple {
  const [wide, q] = [bandWidth(rock), levelOf(rock)(...middle)];
  let i = Math.floor(q / wide);
  if (q < lineOf(i, wide)) i--;
  else if (q >= lineOf(i + 1, wide)) i++;
  // Two bands beside each other never have the same tone.
  return BANDS[(((i * 5) % 6) + 6 + (chance(i, 3, 1, 9) > 0.3 ? 6 : 0)) % 6]!;
}

/** `middle` is the middle of the triangle: the whole of it lies on one side of each line. */
export function runTone(rock: Rock, { tide, foot, loose }: RunTones, [, y]: Triple, middle: Triple, isLoose: boolean): Triple {
  let tone = isLoose ? loose(0.75 * step(0.3, -0.02, y) + 0.1) : foot(0.4 * step(0.35, 0, y));
  const by = (other: Triple, amount: number) => {
    tone = tone.map((value, k) => value * (1 + (other[k]! - 1) * amount)) as Triple;
  };
  if (!isLoose && rock.settings.kind === "red sandstone") by(bandAt(rock, middle), 1);
  if (tide > 0.05) {
    if (middle[1] < tide) by([0.46, 0.5, 0.44], 0.85 + 0.15 * step(tide, 0, y));
    else if (middle[1] < tide + SALT) by([1.1, 1.1, 1.08], 1);
  }
  return tone;
}
