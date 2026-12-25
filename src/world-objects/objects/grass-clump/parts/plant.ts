import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { LANES } from "../textures/leaf.ts";
import { addBlade, grow } from "./blade.ts";
import { addHead, type HeadKind } from "./head.ts";
import { leaning, mix, mixTint, scaleTint, smooth, type Sheet } from "./sheet.ts";

export interface Plant {
  height: number;
  tillers: number;
  /** Radius of the crown. */
  crown: number;
  width: number;
  splay: number;
  droop: number;
  twist: number;
  dead: number;
  tips: number;
  broken: number;
  grazed: number;
  heads: number;
  kind: HeadKind;
  headHeight: number;
  leaf: string;
  straw: string;
  detail: number;
  exaggeration: number;
  wind: MATHS.Vector3;
  blades: Sheet;
  dry: Sheet;
  husks: Sheet;
  stems: Skin;
  mat: Skin;
}

/** Husks of all heads together stay under this number of triangles. Many long leaves leave less for them. */
const huskTriangles = ({ detail, height, tillers }: Plant) => (detail < 0.5 ? 40_000 * detail * detail : 40_000 * mix(1, 0.5, (Math.min(height, 1.4) / 1.4) * (tillers / 140)));
const crownHeight = (radius: number) => 0.006 + radius * 0.2;
/** How much of the full number of leaves a style shows. Fewer leaves are wider. */
const fewer = (detail: number) => 0.06 + 0.94 * Math.pow(detail, 1.25);
const wider = (plant: Plant) => plant.width * Math.pow(1 / fewer(plant.detail), 0.55) * (1 + plant.exaggeration * 0.7);

const factorOf = (from: number, to: number) => Math.min(to / Math.max(from, 0.02), 2.7);

/** What turns the leaf colour into the straw colour, as a factor. */
function dryFactor({ leaf, straw }: Plant): Tint {
  const [from, to] = [new MATHS.Color(leaf), new MATHS.Color(straw)];
  return [factorOf(from.r, to.r), factorOf(from.g, to.g), factorOf(from.b, to.b)];
}

/** The low mound of old shoot bases. Everything else stands in it. */
export function addCrown({ crown, detail, mat }: Plant, rng: Rng): void {
  const sides = Math.max(7, Math.round(30 * detail));
  const top = crownHeight(crown);
  const phases = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)] as const;
  const profile = [[0.8, -0.35], [1.02, -0.02], [1.04, 0.2], [0.92, 0.5], [0.7, 0.78], [0.42, 0.95], [0.12, 1]] as const;
  const rows = detail < 0.4 ? profile.filter((_, i) => i % 2 === 0) : profile;
  mat.lathe(new MATHS.Vector3(), new MATHS.Vector3(0, 1, 0), rows.map(([r, y]) => [r * crown, y * top]), {
    sides,
    shape: (t, angle) => 1 + 0.09 * Math.sin(angle * 3 + phases[0]) + 0.06 * Math.sin(angle * 7 + phases[1] + t * 3) + (detail < 0.4 ? 0 : 0.05 * Math.sin(angle * 13 + phases[2] - t * 5)),
    crease: 70,
  });
}

interface LeafSpot {
  root: MATHS.Vector3;
  direction: MATHS.Vector3;
  length: number;
  width: number;
  droop: number;
  dead: boolean;
  /** 0 = a young leaf in the middle, 1 = an old one outside. */
  age: number;
}

function addLeaf(plant: Plant, rng: Rng, spot: LeafSpot, factor: Tint): void {
  const { dead, length } = spot;
  // Short pieces bend smoothly, and two leaves that stand side by side never share a long flat piece.
  const longest = plant.detail < 0.45 ? 0.3 : 0.056;
  const steps = Math.max(3, Math.ceil(length / longest), Math.round(Math.min(Math.max(7 + length * 12, 8), 17) * (0.1 + 0.9 * plant.detail)));
  const snaps = rng.chance(plant.broken * (dead ? 1 : 0.7));
  const cut = rng.chance(plant.grazed);
  const compass = Math.atan2(spot.direction.z, spot.direction.x) + rng.range(-0.25, 0.25);
  const kink = snaps ? { at: rng.range(0.3, 0.7), to: leaning(rng.range(1.7, 2.5), compass) } : undefined;
  const floor = rng.range(0.003, 0.012);
  const path = grow({ ...spot, length: length * (cut ? rng.range(0.6, 0.85) : 1), steps, floor, wind: plant.wind, ...(kink ? { kink } : {}) });

  const light = rng.range(0.78, 1.18) * mix(1.06, 0.92, spot.age);
  const hue = rng.range(-1, 1);
  const own: Tint = dead ? [light * (1 + hue * 0.05), light * (1 - hue * 0.03), light * (1 - hue * 0.12)] : [light * (1 + hue * 0.16), light, light * (1 - hue * 0.2)];
  // The end dries first, and the margins before the middle.
  const reach = plant.tips * rng.range(0.25, 1.05) * mix(0.7, 1.15, spot.age);
  const start = 1 - reach;
  const shade = plant.crown * 0.35 + plant.height * 0.2;
  const tint = (s: number, edge: number, at: MATHS.Vector3): Tint => {
    // Light reaches a leaf that is high enough, or that lies outside the clump.
    const open = Math.max(smooth(0, shade, at.y), smooth(plant.crown * 0.4, plant.crown + plant.height * 0.3, Math.hypot(at.x, at.z)) * 0.9);
    const deep = mix(0.4, 1, open);
    if (dead) return scaleTint(own, deep * mix(1, 0.72, smooth(0.8, 1, s)));
    const burnt = cut ? smooth(0.86, 1, s) : plant.tips <= 0 ? 0 : smooth(start - 0.05 - edge * 0.14 * plant.tips, start + 0.16, s);
    const pale: Tint = [own[0] * 1.12, own[1] * 1.04, own[2] * 1.1];
    const green = mixTint(pale, own, smooth(0, 0.25, s));
    const end = scaleTint(factor, light * mix(1, 0.62, smooth(0.93, 1, s)));
    return scaleTint(mixTint(green, end, burnt), deep);
  };
  addBlade(dead ? plant.dry : plant.blades, path, {
    width: spot.width * (dead ? 0.8 : 1),
    roll: rng.range(-0.5, 0.5),
    twist: rng.range(-1, 1) * plant.twist * (dead ? 5 : 3),
    fold: rng.range(0.25, 0.6) * (dead ? 1.5 : 1),
    lane: rng.int(0, LANES - 1),
    start: rng.range(0, 0.1),
    cut,
    wave: plant.detail < 0.5 ? 0 : dead ? 0.25 : 0.1,
    tint,
  });
}

/** Shoots stand all over the crown. Those at the rim lean out. Each has a pale sheath and leaves on alternate sides. */
export function addTillers(plant: Plant, rng: Rng): void {
  const count = Math.max(9, Math.round(plant.tillers * Math.pow(fewer(plant.detail), 0.6)));
  const leaves = Math.max(2, 4 * Math.pow(fewer(plant.detail), 0.4));
  const width = wider(plant);
  const factor = dryFactor(plant);
  const top = crownHeight(plant.crown);
  for (let i = 0; i < count; i++) {
    const shoot = rng.fork(`shoot ${i}`);
    const out = Math.sqrt((i + 0.5) / count);
    const compass = i * 2.39996 + shoot.range(-0.5, 0.5);
    const lean = plant.splay * Math.pow(out, 1.3) * shoot.range(0.6, 1.25) + shoot.range(0.02, 0.14);
    const facing = compass + shoot.range(-0.6, 0.6);
    const upward = leaning(lean, facing);
    const foot = new MATHS.Vector3(Math.cos(compass) * out * plant.crown * 0.93, top * (1 - out * out) * 0.8, Math.sin(compass) * out * plant.crown * 0.93);
    const sheath = (0.012 + plant.height * 0.07) * shoot.range(0.8, 1.3);
    if (plant.detail > 0.4) {
      const thick = width * 0.28 + 0.0004;
      const path = [foot, foot.clone().addScaledVector(upward, sheath * 0.5), foot.clone().addScaledVector(upward, sheath)];
      const red = shoot.range(0, 0.35);
      plant.stems.tube(path, (t) => thick * (1.35 - 0.55 * t), { sides: 5, crease: 180, ends: [false, true], tint: (_, t) => [mix(0.6 + red * 0.4, 0.75, t), mix(0.5 - red * 0.2, 0.85, t), mix(0.6, 0.6, t)] });
    }
    const total = Math.floor(leaves) + (shoot.chance(leaves % 1) ? 1 : 0);
    for (let k = 0; k < total; k++) {
      const age = total === 1 ? 0 : k / (total - 1);
      const side = facing + Math.PI * (k % 2) * 0.85 + shoot.range(-0.7, 0.7);
      const direction = upward.clone().addScaledVector(leaning(Math.PI / 2, side), mix(0.06, 0.42, age) * shoot.range(0.6, 1.3)).normalize();
      addLeaf(plant, shoot, {
        root: foot.clone().addScaledVector(upward, sheath * mix(0.85, 0.1, age)),
        direction,
        length: plant.height * mix(1.12, 0.62, age) * shoot.range(0.72, 1.12),
        width: width * shoot.range(0.75, 1.2) * mix(0.9, 1.05, age),
        droop: plant.droop * 3.6 * mix(0.75, 1.25, age) * shoot.range(0.6, 1.35),
        dead: shoot.chance(plant.dead * mix(0.7, 1.35, age)),
        age,
      }, factor);
    }
  }
}

/** Last year's leaves: a flat mat around the crown and short stubs in it. */
export function addThatch(plant: Plant, rng: Rng, decay: number): void {
  const share = fewer(plant.detail);
  const factor: Tint = [1, 1, 1];
  const count = Math.round((76 + plant.dead * 40 + decay * 60) * share);
  for (let i = 0; i < count; i++) {
    const piece = rng.fork(`straw ${i}`);
    const compass = i * 2.39996 + piece.range(-0.4, 0.4);
    const stub = i % 2 === 0;
    const out = plant.crown * piece.range(0.75, 1);
    addLeaf({ ...plant, broken: stub ? 0 : 0.3, grazed: stub ? 0.7 : 0.1, wind: plant.wind.clone().multiplyScalar(0.3).add(leaning(Math.PI / 2, piece.range(0, 6.28)).multiplyScalar(1.3)) }, piece, {
      root: new MATHS.Vector3(Math.cos(compass) * out, 0.003, Math.sin(compass) * out),
      direction: leaning(stub ? piece.range(0.3, 1) : piece.range(1, 1.45), compass + piece.range(-0.5, 0.5)),
      length: stub ? 0.02 + plant.height * piece.range(0.08, 0.2) : plant.crown * 0.8 + plant.height * piece.range(0.08, 0.36) * (1 + decay * 0.5),
      width: wider(plant) * piece.range(0.7, 1.1),
      droop: stub ? 1 : 3.5,
      dead: true,
      age: 1,
    }, factor);
  }
}

/** Flowering stems: thin round canes with swollen joints, one or two leaves, and a head at the end. */
export function addCulms(plant: Plant, rng: Rng): void {
  const { heads, detail } = plant;
  const shown = heads === 0 ? 0 : Math.max(1, Math.round(heads * mix(0.32, 1, smooth(0.15, 0.7, detail))));
  const factor = dryFactor(plant);
  const top = crownHeight(plant.crown);
  const size = (1 + plant.exaggeration * 0.9) * mix(0.8, 1.5, smooth(0.1, 1.2, plant.height)) * (detail < 0.4 ? 1.5 : 1);
  const ripe = smooth(0.1, 0.8, plant.dead);
  for (let i = 0; i < shown; i++) {
    const cane = rng.fork(`cane ${i}`);
    const compass = i * 2.39996 + cane.range(-0.5, 0.5);
    const out = Math.sqrt((i + 0.4) / shown) * 0.75;
    const length = plant.height * plant.headHeight * cane.range(0.82, 1.1);
    const headLength = Math.min(length * 0.42, (plant.kind === "panicle" ? 0.11 : plant.kind === "barley" ? 0.062 : 0.05) * size * cane.range(0.85, 1.2) * mix(0.8, 1.25, smooth(0.2, 1.2, length)));
    const steps = Math.max(5, Math.round(18 * detail));
    const snaps = cane.chance(plant.broken * 0.45);
    const path = grow({
      root: new MATHS.Vector3(Math.cos(compass) * out * plant.crown, top * 0.5, Math.sin(compass) * out * plant.crown),
      direction: leaning(0.05 + plant.splay * 0.42 * out * cane.range(0.6, 1.3), compass),
      length,
      steps,
      droop: (0.35 + plant.droop * 1.3) * cane.range(0.7, 1.4),
      wind: plant.wind.clone().multiplyScalar(0.6),
      floor: 0.008,
      ...(snaps ? { kink: { at: cane.range(0.54, 0.62), to: leaning(cane.range(1.3, 1.9), compass) } } : {}),
    });
    const radius = (0.0007 + length * 0.0011) * (1 + plant.exaggeration * 0.7) * (detail < 0.4 ? 1.7 : 1);
    const joints = [0.22, 0.46, 0.68];
    // Rows close together at each joint make the swelling.
    const curve = new MATHS.CatmullRomCurve3(path);
    const rows = detail < 0.4 ? path : [...Array.from({ length: steps + 1 }, (_, k) => k / steps), ...joints.flatMap((j) => [j - 0.008, j, j + 0.008])].sort((a, b) => a - b).filter((t, k, all) => k === 0 || t - all[k - 1]! > 0.004).map((t) => curve.getPoint(t));
    const swell = (t: number) => joints.reduce((sum, j) => sum + Math.exp(-(((t - j) / 0.009) ** 2)), 0);
    plant.stems.tube(rows, (t) => radius * (1.1 - 0.68 * t) * (1 + 0.45 * swell(t)), {
      sides: detail < 0.4 ? 3 : 5,
      crease: 180,
      ends: [false, true],
      tint: (p, t) => {
        const deep = mix(0.5, 1, smooth(0, plant.height * 0.3, p.y)) * (1 - 0.35 * Math.min(swell(t), 1));
        const gold = Math.min(0.35 + ripe + t * 0.35, 1);
        return [deep * mix(0.85, 1.5, gold), deep * mix(1, 1.12, gold), deep * mix(0.85, 1.15, gold)];
      },
    });
    for (const [k, joint] of joints.entries()) {
      if (k === 0 || (detail < 0.4 && k === 2)) continue;
      const at = curve.getPoint(joint);
      const along = curve.getTangent(joint);
      addLeaf({ ...plant, grazed: 0 }, cane, {
        root: at,
        direction: along.addScaledVector(leaning(Math.PI / 2, compass + k * Math.PI + cane.range(-0.5, 0.5)), 0.55).normalize(),
        length: length * cane.range(0.16, 0.28),
        width: wider(plant) * 0.75,
        droop: 1 + plant.droop * 3,
        dead: cane.chance(plant.dead),
        age: 0.5,
      }, factor);
    }
    const from = 1 - headLength / length;
    const axis = Array.from({ length: 7 }, (_, k) => curve.getPoint(mix(from, 1, k / 6)));
    addHead(plant.husks, plant.stems, axis, cane, {
      kind: plant.kind, husks: Math.floor(huskTriangles(plant) / shown / (detail < 0.5 ? 14 : 26)), size, detail,
      spent: Math.max(0, plant.dead - 0.45) * 0.7, wind: plant.wind,
    });
  }
}
