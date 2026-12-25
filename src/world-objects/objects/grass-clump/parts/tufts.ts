import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";
import { Sprays } from "../../../kit/spray.ts";
import { DEAD_ROW, HEAD_ROW, TUFT_ROWS, type TuftVars } from "../textures/tuft.ts";
import { grow } from "./blade.ts";
import { HEAD_KINDS } from "./head.ts";
import type { Plant } from "./plant.ts";
import { leaning, mix, smooth } from "./sheet.ts";

/** Close clumps share one picture. */
const stepped = (value: number, step = 1.12) => Number((step ** Math.round(Math.log(value) / Math.log(step))).toPrecision(3));
const tenth = (value: number) => Math.round(value * 5) / 5;
function partsOf(hex: string): [number, number, number] {
  const { r, g, b } = new MATHS.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, MATHS.SRGBColorSpace);
  return [r, g, b].map((value) => Number(value.toFixed(2))) as [number, number, number];
}

export function tuftVars(plant: Plant, seeds: string): TuftVars {
  const long = stepped(plant.height * 1.12);
  const culm = plant.heads > 0 ? stepped(plant.height * plant.headHeight) : 0;
  const metres = Math.max(long, culm);
  const [strawRed, strawGreen, strawBlue] = partsOf(plant.straw);
  const [seedRed, seedGreen, seedBlue] = partsOf(seeds);
  const size = mix(0.8, 1.5, smooth(0.1, 1.2, plant.height));
  const head = Math.min(metres * 0.42, (plant.kind === "panicle" ? 0.11 : plant.kind === "barley" ? 0.062 : 0.05) * size * mix(0.8, 1.25, smooth(0.2, 1.2, metres)));
  return {
    metres, long, width: stepped(Math.max(plant.width * 1.35, metres * 0.0055)), tips: tenth(plant.tips), twist: tenth(plant.twist), broken: tenth(plant.broken), grazed: tenth(plant.grazed), dry: 0,
    kind: HEAD_KINDS.indexOf(plant.kind), head: stepped(head), size: stepped(size), strawRed, strawGreen, strawBlue, seedRed, seedGreen, seedBlue,
  };
}

const GOLDEN = 2.39996;

/** The whole clump from pictures of tufts: each card bends like one leaf under its weight and in the wind. */
export function addTufts(plant: Plant, vars: TuftVars, rng: Rng, decay: number): Sprays {
  const { crown, height, droop, splay, wind, dead } = plant;
  const sprays = new Sprays({ metres: vars.metres, rows: TUFT_ROWS });
  const top = 0.006 + crown * 0.2;
  const up = new MATHS.Vector3(0, 1, 0);
  const normal = (p: MATHS.Vector3) => new MATHS.Vector3(p.x, 0, p.z).multiplyScalar(0.6 / (crown + height * 0.5)).add(up);
  const card = (path: MATHS.Vector3[], compass: number, look: { row: number; tint: Tint; sheets?: number; scale: number; dark?: number }) => {
    const { row, tint, sheets = 1, scale, dark = 0.5 } = look;
    const across = leaning(Math.PI / 2, compass + Math.PI / 2);
    sprays.add({ path, across, row, sheets, open: 1.5, tint, foot: [tint[0] * dark, tint[1] * dark, tint[2] * dark], normal, scale });
  };
  // Every shoot has three or four leaves, and a tuft in the picture has twelve.
  const count = Math.max(Math.round(plant.tillers * 1.3), 30);
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`tuft ${i}`);
    const out = Math.sqrt((i + 0.5) / count);
    const compass = i * GOLDEN + own.range(-0.4, 0.4);
    const facing = compass + own.range(-0.5, 0.5);
    const share = own.range(0.62, 1.05) * mix(1.08, 0.85, out);
    const light = own.range(0.82, 1.14);
    const path = grow({
      root: new MATHS.Vector3(Math.cos(compass) * out * crown * 0.93, top * (1 - out * out) * 0.6, Math.sin(compass) * out * crown * 0.93),
      direction: leaning(splay * out ** 1.3 * own.range(0.6, 1.25) + own.range(0.04, 0.34), facing),
      length: height * share, steps: 4, floor: own.range(0.003, 0.012), droop: droop * 3.4 * mix(0.7, 1.25, out) * own.range(0.6, 1.3), wind,
    });
    const isDead = own.chance(dead * mix(0.7, 1.35, out));
    // Some tufts show their narrow side, so the clump is full from all sides.
    card(path, facing + own.range(-0.9, 0.9), { row: isDead ? DEAD_ROW : i % 2, tint: [light * own.range(1.06, 1.22), light * 1.16, light * own.range(0.92, 1.06)], scale: Math.max(share * (height / vars.long), 0.72) });
  }
  // Last year's leaves lie around the foot.
  const flat = Math.round(9 + dead * 6 + decay * 10);
  for (let i = 0; i < flat; i++) {
    const own = rng.fork(`straw ${i}`);
    const compass = i * GOLDEN + own.range(-0.4, 0.4);
    const length = crown * 0.8 + height * own.range(0.1, 0.36);
    const path = grow({ root: new MATHS.Vector3(Math.cos(compass) * crown * 0.85, 0.003, Math.sin(compass) * crown * 0.85), direction: leaning(own.range(0.9, 1.4), compass), length, steps: 3, floor: own.range(0.003, 0.009), droop: 3, wind });
    const light = own.range(0.65, 0.95);
    card(path, compass, { row: DEAD_ROW, tint: [light, light, light], scale: Math.max(length / vars.long, 0.72), dark: 0.6 });
  }
  for (let i = 0; i < plant.heads; i++) {
    const own = rng.fork(`cane ${i}`);
    const compass = i * GOLDEN + own.range(-0.5, 0.5);
    const out = Math.sqrt((i + 0.4) / plant.heads) * 0.75;
    const length = height * plant.headHeight * own.range(0.82, 1.1);
    const path = grow({
      root: new MATHS.Vector3(Math.cos(compass) * out * crown, top * 0.5, Math.sin(compass) * out * crown), direction: leaning(0.05 + splay * 0.42 * out * own.range(0.6, 1.3), compass),
      length, steps: 5, droop: (0.35 + droop * 1.3) * own.range(0.7, 1.4), wind: wind.clone().multiplyScalar(0.6), floor: 0.008,
    });
    const light = own.range(0.8, 1.02);
    card(path, compass + own.range(0, 3), { row: HEAD_ROW, tint: [light, light, light], sheets: plant.heads > 24 ? 1 : 2, scale: length / vars.metres, dark: 0.55 });
  }
  return sprays;
}
