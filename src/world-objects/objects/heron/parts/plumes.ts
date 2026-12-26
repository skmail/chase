import { clamp, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import { addCrest, type Bird, feather, type FeatherKind, growPlumage, Hull } from "../../../kit/bird.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { type BirdBones, SIDES } from "./rig.ts";

export interface PlumeLook {
  /** The feathers of the shoulders, which lie over the root of the wing: how long they are. */
  shoulders: number;
  /** Long feathers from the nape, how many pairs of them, and how far they stand off the neck. */
  nape: number;
  napePairs: number;
  crest: number;
  breast: number;
  back: number;
  bustle: number;
  /** On an open wing they lie only over its root. */
  wingOpen: number;
  /** The colour of the coat at a section and an angle. */
  paint: (key: number, angle: number) => Tint;
  tints: Readonly<Record<"nape" | "shoulders" | "wing" | "breast" | "back" | "bustle" | "crest", Tint>>;
  detail: number;
  tile: number;
}
interface Strand {
  root: V3;
  way: V3;
  out: V3;
  long: number;
  width: number;
  /** How much it hangs, in parts of its length. */
  falls: number;
  tint: Tint;
  kind: FeatherKind;
  bends: number;
  taper: (t: number) => number;
}
/** Long and narrow with a fine end, as the plumes of herons are. A solid one is not so fine. */
const lance = (tile: number) => (t: number) => (0.5 + 0.5 * smooth(0, 0.25, t)) * (1 - (tile === 0 ? 0.4 : 0.82) * smooth(0.45, 1, t));

function put(skin: Skin, { root, way, out, long, width, falls, tint, kind, bends, taper }: Strand, tile: number, rng: Rng): void {
  const path: V3[] = [];
  const at = root.clone();
  for (let i = 0; i <= bends; i++) {
    path.push(at.clone());
    const t = (i + 0.5) / bends;
    // It bends under its own weight, and keeps its length.
    at.addScaledVector(way.clone().add(vec(0, -falls * 2 * t)).normalize(), long / bends);
  }
  const normals = path.map((_, i) => {
    const along = path[Math.min(i + 1, bends)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    return out.clone().addScaledVector(along, -out.dot(along)).normalize();
  });
  const shade = rng.range(0.92, 1.06);
  feather(skin, path, normals, { kind, width, arch: 0.1, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, taper }, rng);
}

export function addPlumes(skin: Skin, bird: Bird, { bones, plumes }: { bones: BirdBones; plumes: Hold }, look: PlumeLook, rng: Rng): void {
  const { detail, tile, tints } = look;
  const count = (n: number) => Math.max(Math.round(n * (detail === 1 ? 1 : detail > 0.5 ? 0.5 : 0.12)), 1);
  const [few, fat] = detail === 1 ? [9, 1] : detail > 0.5 ? [5, 1.5] : [2, 2.4];
  // A style with few triangles has a fixed number of plumes for all places.
  let left = detail < 0.5 ? (look.crest > 0.03 ? 4 : 9) : Infinity;
  const some = (n: number) => {
    const all = Math.min(count(n), left);
    left -= all;
    return all;
  };
  const head = bones.body(14);
  if (look.nape > 0.03) {
    skin.follow = () => head;
    left -= 2;
    addNape(skin, bird, look, { few, fat, all: Math.min(Math.max(Math.round(look.napePairs), 1), detail < 0.5 ? 1 : 5) }, rng);
  }
  if (look.crest > 0.03) addCrest(skin, bird, { at: bird.species.head.comb.back, size: 0.1 + look.crest * 0.56, tint: tints.crest, hold: head, detail, tile, front: 0.45 }, rng.fork("crest"));
  if (detail > 0.5) addShoulders(skin, bird, look, { bones, few: detail === 1 ? 4 : 3, fat, all: count(55) }, rng.fork("shoulders"));
  if (detail === 1) addFoot(skin, bird, look, bones, rng.fork("foot"));
  if (detail > 0.5 && look.breast > 0.03) addBeard(skin, bird, look, { bones, few: Math.min(few, 6), fat, all: count(mix(44, 78, look.breast)) }, rng.fork("breast"));
  skin.follow = () => plumes;
  if (look.bustle > 0.03) addBustle(skin, bird, look, { few, fat, all: some(38) }, rng.fork("bustle"));
  if (look.back > 0.03) addTrain(skin, bird, look, { few, fat, all: some(34) }, rng.fork("train"));
}
interface Few {
  few: number;
  fat: number;
  all: number;
}

/** Two long feathers or more that hang from the back of the head. */
function addNape(skin: Skin, bird: Bird, { nape, tints, tile }: PlumeLook, { few, fat, all: pairs }: Few, rng: Rng): void {
  const { spine } = bird;
  const unit = bird.scale * bird.build.headSize;
  for (let i = 0; i < pairs * 2; i++) {
    const [side, n] = [i % 2 === 0 ? 1 : -1, Math.floor(i / 2) / Math.max(pairs - 1, 1)];
    const root = spine.at(mix(14.15, 14.5, n), Math.PI - side * mix(0.16, 0.6, n) * rng.range(0.8, 1.2));
    const back = spine.at(14, Math.PI).sub(spine.at(15, Math.PI)).normalize();
    const out = spine.normal(14.3, Math.PI - side * 0.3);
    put(skin, { root: root.addScaledVector(out, -0.002 * unit), way: back.add(vec(0, 0.12, side * mix(0.03, 0.16, n))).normalize(), out, long: mix(0.1, 0.46, nape) * mix(1, 0.7, n) * rng.range(0.9, 1.05) * unit, width: 0.017 * fat * unit, falls: 0.42 + 0.2 * n, tint: tints.nape, kind: "contour", bends: few, taper: lance(tile) }, tile, rng);
  }
}

/** Small feathers around the foot of the neck. They grow from row to row, so the smooth neck goes over into the feathers of the body without a line. */
function addFoot(skin: Skin, bird: Bird, { paint, tile }: PlumeLook, bones: BirdBones, rng: Rng): void {
  const { scale } = bird;
  const growth = (key: number, angle: number) => {
    const t = smooth(7.4, 10.2, key);
    return { length: Math.max(mix(0.13, 0.05, t) * scale, 0.16 * tile), width: Math.max(mix(0.052, 0.024, t) * scale, 0.095 * tile), lift: 0.03, rise: 0.003 * scale, tint: paint(key - 0.2, angle) };
  };
  growPlumage(skin, new Hull(bird.spine), { from: 7.2, to: 10.2, growth, hold: bones.body, shows: [0.42, 0.72], bends: 2, tile, mottle: 0.5 }, rng);
}

/** Fine feathers from the foot of the neck. They lie on it first, and their ends hang free over the breast. */
function addBeard(skin: Skin, bird: Bird, { breast, tints, tile }: PlumeLook, { few, fat, all, bones }: Few & { bones: BirdBones }, rng: Rng): void {
  const { spine, scale } = bird;
  const hull = new Hull(spine);
  for (let i = 0; i < all; i++) {
    const [t, angle] = [((i * 0.618) % 1) ** 0.7, rng.range(-0.72, 0.72)];
    let key = mix(10.4, 7.6, t);
    const hold = bones.body(key);
    skin.follow = () => hold;
    const step = (mix(0.14, 0.34, breast) * mix(0.7, 1, t) * rng.range(0.6, 1.15) * scale) / few;
    const first = hull.on(key, angle);
    const at = first.at.clone().addScaledVector(first.normal, 0.006 * scale);
    const [path, out] = [[at.clone()], [first.normal.clone()]];
    const stands = rng.range(0.04, 0.11);
    for (let n = 1; n <= few; n++) {
      const { at: here, normal } = hull.on(key, angle);
      const along = hull.on(Math.max(key - 0.2, 0), angle).at.sub(here);
      key = Math.max(key - (0.2 * step) / Math.max(along.length(), 1e-5), 0);
      const free = smooth(0.3, 0.9, n / few);
      const way = along.normalize().multiplyScalar(1 - 0.8 * free).addScaledVector(normal, stands).add(vec(0, -free)).normalize();
      path.push(at.addScaledVector(way, step).clone());
      out.push(first.normal.clone().addScaledVector(way, -first.normal.dot(way)).normalize());
    }
    const shade = rng.range(0.86, 0.98);
    feather(skin, path, out, { kind: "contour", width: 0.017 * fat * scale, arch: 0.1, tint: [tints.breast[0] * shade, tints.breast[1] * shade, tints.breast[2] * shade], tile, taper: lance(tile) }, rng);
  }
}

/** The feathers between back and wing. They are broad, lie in rows over each other, and close the line where the folded wing begins. */
function addShoulders(skin: Skin, bird: Bird, { shoulders, wingOpen, tints, tile }: PlumeLook, { few, fat, all, bones }: Few & { bones: BirdBones }, rng: Rng): void {
  const { spine, scale } = bird;
  const arms = SIDES.map((name) => bones.list.findIndex((bone) => bone.name === `${name}Arm1`)) as [number, number];
  // A feather that is much larger than its drawing gets a blurred one.
  const most = tile > 0 ? ([(0.44 * tile) / scale, (0.2 * tile) / scale] as const) : ([1, 1] as const);
  for (const side of [1, -1]) for (let i = 0; i < all; i++) {
    const row = i % 5;
    const t = i / Math.max(all - 1, 1);
    // From the tail to the neck, so that each lies over the one behind it.
    const key = mix(2.7, 7, t) + rng.range(-0.08, 0.08);
    const from = mix(mix(1.42 + 0.3 * smooth(0.55, 0.95, t), 0.8, wingOpen), 0.2, row / 4) + rng.range(-0.05, 0.05);
    // Over the wing they lie high, and on the middle of the back they lie flat.
    const high = mix(0.062, 0.025, smooth(0.2, 1, row / 4));
    const long = Math.min(mix(0.13, 0.3, shoulders) * mix(1, 0.5, smooth(0.5, 1, t)), most[0]) * rng.range(0.9, 1.08);
    const path = Array.from({ length: few + 1 }, (_, n) => {
      const s = n / few;
      const angle = Math.PI - side * (from + 0.16 * s);
      return spine.at(Math.max(key - (long * s) / 0.115, 0.4), angle, (0.008 + high * (smooth(0, 0.3, s) - 0.2 * smooth(0.6, 1, s))) * scale);
    });
    const normals = path.map((_, n) => spine.normal(Math.max(key - (long * n) / few / 0.115, 0.4), Math.PI - side * (from + 0.12)));
    // The outer rows go with the arm, so they lie on the wing also when it opens.
    const share = mix(0.92, 0, smooth(0, 0.75, row / 4));
    const hold: Hold = share > 0.004 ? [[arms[side > 0 ? 0 : 1], share], ...bones.body(key).map(([bone, part]) => [bone, part * (1 - share)] as const)] : bones.body(key);
    skin.follow = () => hold;
    const shade = rng.range(0.93, 1.05);
    // Those of the back have its colour, and those over the wing have the colour of the wing.
    const own = row === 0 || (row === 1 && rng.chance(0.6)) ? tints.wing : tints.shoulders;
    feather(skin, path, normals, { kind: "contour", width: Math.min(0.085 * Math.min(fat, 1.4) * mix(1, 0.6, smooth(0.55, 1, t)), most[1]) * scale, arch: 0.09, tint: [own[0] * shade, own[1] * shade, own[2] * shade], tile, taper: (s) => 1 - 0.42 * smooth(0.45, 1, s) }, rng);
  }
}
/** The long thin plumes that an egret grows between its shoulders: they lie on the back and hang over the tail. */
function addTrain(skin: Skin, bird: Bird, { back, tints, tile }: PlumeLook, { few, fat, all }: Few, rng: Rng): void {
  const { spine, scale } = bird;
  for (let i = 0; i < all; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const far = ((i * 0.618) % 1) * 0.75;
    const key = rng.range(2.4, 4.6);
    const root = spine.at(key, Math.PI - side * far, 0.026 * scale);
    const out = spine.normal(key, Math.PI - side * far * 0.6);
    const way = spine.at(key - 1, Math.PI - side * far * 0.7).sub(spine.at(key, Math.PI - side * far)).normalize();
    put(skin, { root, way: way.addScaledVector(out, rng.range(0.1, 0.26)).normalize(), out, long: mix(0.25, 0.78, back) * rng.range(0.75, 1.05) * scale, width: 0.026 * fat * scale, falls: rng.range(0.16, 0.3), tint: tints.back, kind: "down", bends: few, taper: (t) => (1 - 0.35 * t) }, tile, rng);
  }
}

/** The inner feathers of the wing of a crane: long, loose and bent, a heap over the tail that hangs down. */
function addBustle(skin: Skin, bird: Bird, { bustle, tints, tile }: PlumeLook, { few, fat, all }: Few, rng: Rng): void {
  const { spine, scale } = bird;
  for (let i = 0; i < all; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const t = i / Math.max(all - 1, 1);
    const far = clamp(((i * 0.618) % 1) * 1.15);
    const key = mix(3.4, 1.3, t) + rng.range(-0.2, 0.2);
    const angle = Math.PI - side * mix(0.12, 1.25, far);
    const out = spine.normal(key, Math.PI - side * mix(0.1, 0.9, far));
    const back = spine.at(key - 0.8, angle).sub(spine.at(key, angle)).normalize();
    const rise = mix(0.95, 0.4, far) * rng.range(0.75, 1.15);
    put(skin, { root: spine.at(key, angle, 0.012 * scale), way: back.addScaledVector(out, rise * mix(0.45, 1, bustle)).add(vec(0, 0.12, side * 0.12)).normalize(), out, long: mix(0.24, 0.62, bustle) * mix(0.8, 1.05, 1 - far) * rng.range(0.82, 1.1) * scale, width: Math.max(0.078 * Math.min(fat, 1.5) * scale, 0.19 * tile), falls: rng.range(0.75, 1.15), tint: tints.bustle, kind: "flight", bends: few, taper: (s) => 1 - 0.55 * smooth(0.5, 1, s) }, tile, rng);
  }
}
