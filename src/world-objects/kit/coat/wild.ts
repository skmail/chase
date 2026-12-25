/** The coat of any four-legged animal, from plain to leopard, giraffe, zebra, okapi and wild dog: one space of numbers without a gap. */
import type { Spot } from "../animal/clay.ts";
import { clamp, mix, smooth, type V3, vec } from "../animal/numbers.ts";
import type { Animal, Leg } from "../animal/species.ts";
import type { Rng } from "../rng.ts";
import type { Tint } from "../shape.ts";
import { grow, type Grown } from "./growth.ts";
import { mixed, type Pigment, tintOf } from "./pigment.ts";

/** All are 0 to 1 when nothing else is said. */
export interface WildCoat {
  /** The two pigments of the back: see pigment.ts. */
  red: number;
  black: number;
  /** Light from above makes a belly dark, so a hidden animal is pale there. */
  pale: number;
  /** The pigments of the pattern. Both 0: there is none. */
  markBlack: number;
  markRed: number;
  /** From one mark to the next, in parts of the height. */
  markSize: number;
  /** -1 a few small spots, 0 stripes and mazes, 1 a net with holes. */
  markCover: number;
  /** 1 stripes around the body, -1 along it, 0 no way at all. */
  stripe: number;
  /** Marks are rings with a warm middle. */
  hollow: number;
  /** The marks grow until only a net is left between them. */
  meet: number;
  /** 0 blots of all sizes, 1 an even pattern. */
  even: number;
  /** The pattern is only on rump and legs. */
  rear: number;
  /** It gets weaker to the belly. */
  fade: number;
  /** White patches: how much of the body, and their size in parts of the height. */
  patch: number;
  patchSize: number;
  legsDark: number;
  legsWhite: number;
  mask: number;
  blaze: number;
  /** Around the eyes and on the muzzle, and the end of the tail: -1 white, 1 black. */
  rings: number;
  muzzle: number;
  tailTip: number;
  /** A dark line along the back. */
  line: number;
  /** A white field around the tail. */
  rump: number;
}

/** Marks that a face always has, on the part of the skin where they are drawn: how much they count over the grown ones, how white it is under them, and over 0 in a mark. */
export type CoatDrawing = (at: V3) => { share: number; white: number; mark: number } | undefined;

/** What the coat needs to know of the body. */
export interface CoatBody {
  animal: Animal;
  legs: readonly Leg[];
  eyes: readonly V3[];
  /** Half the width of an eye, in metres. */
  eye: number;
  /** The front of the nose. */
  nose: V3;
  /** Place on the tail from 0 to 1 and its direction there. The tail is part number `part`. */
  tail: { part: number; at: (at: V3) => number; way: (at: V3) => V3 };
  drawn?: CoatDrawing | undefined;
  /** Marks of its own over the whole body, in place of the grown ones. */
  marked?: ((spots: readonly Spot[], rng: Rng) => (spot: Spot) => number) | undefined;
}

const NONE: Pigment = { black: 0, red: 0 };
const BLACK: Pigment = { black: 0.95, red: 0.3 };

/** The direction from tail to nose at each place of the back. */
function axesOf({ spine }: Animal): (key: number) => V3 {
  const steps = 4;
  const middle = (key: number) => {
    const { top, bottom } = spine.section(clamp(key, 0, spine.sections.length - 1));
    return top.clone().add(bottom).multiplyScalar(0.5);
  };
  const list = Array.from({ length: (spine.sections.length - 1) * steps + 1 }, (_, i) => middle(i / steps + 0.8).sub(middle(i / steps - 0.8)).normalize());
  return (key) => {
    const at = clamp(key * steps, 0, list.length - 1.001);
    return list[Math.floor(at)]!.clone().lerp(list[Math.floor(at) + 1]!, at % 1).normalize();
  };
}

const none: Grown<Spot> = () => -1;
/** Paints the skin. `spots` are all its points: the patterns grow on them. */
export function wildCoat(look: WildCoat, { animal, legs, eyes, eye, nose, tail, drawn, marked }: CoatBody, spots: readonly Spot[], rng: Rng): (spot: Spot) => Tint {
  const { scale, drop, spine, species, build, keys: { poll, withers } } = animal;
  const axisAt = axesOf(animal);
  const elbow = species.elbow * build.legLength;
  const hip = spine.sections[2]!.bottom;
  const hips = legs.filter(({ isFront }) => !isFront).map(({ joints: [root] }) => root);
  const shoulder = spine.section(withers).bottom;
  const crown = spine.section(poll).top;
  const head = crown.distanceTo(nose);
  const [ahead, out] = [nose.clone().sub(crown).divideScalar(head), vec(0, 0, 1)];
  const over = out.clone().cross(ahead);
  const phase = rng.range(0, 6);

  /** Soft noise without a direction, about -1 to 1, so no border is a clean line. */
  const cloud = ({ x, y, z }: V3, often: number) => {
    const [a, b, c] = [(x / scale) * often, (y / scale) * often, (z / scale) * often];
    return (Math.sin(a * 1.3 + b * 0.8 + phase) + Math.sin(b * 1.7 - c * 1.1 + a * 0.4 + phase * 2) + Math.sin(c * 1.9 + a * 0.9 - b * 0.7 + phase * 3)) / 2.2;
  };
  /** 0 at the elbow and 1 on the ground, on legs only. */
  const downOf = ({ part, at }: Spot) => (part > 0 && part <= legs.length ? clamp(1 - (at.y / scale - drop) / elbow) : 0);
  const alone = (spot: Spot) => smooth(-0.35, 0.15, spot.part > 0 && spot.part <= legs.length ? 1 - (spot.at.y / scale - drop) / elbow : -1);
  const headOf = ({ part, key }: Spot) => (part === 0 ? smooth(poll - 1.2, poll + 1.2, key) : 0);
  const sizeAt = (spot: Spot) => {
    if (spot.part === tail.part) return 0.62;
    return (1 + 0.16 * cloud(spot.at, 3.1)) * mix(1, 0.42, headOf(spot)) * mix(1, 0.45, smooth(0, 0.7, downOf(spot)));
  };
  /** Stripes stand across this line: that of the back, the legs or the tail. On the thigh one turns into the other. */
  const lineAt = (spot: Spot): V3 => {
    const { at, part, key } = spot;
    if (part === tail.part) return tail.way(at);
    // Trunk and leg count in the same way where they meet, or the marks break there.
    const near = hips.reduce((least, root) => Math.min(least, Math.hypot(at.x - root.x, (at.y - root.y) * 0.8)), Infinity) / scale;
    const turn = mix(0.62 * smooth(0.5, 0.12, near), 1, smooth(0, 0.35, downOf(spot)));
    const back = part > 0 ? vec(-1, 0) : axisAt(key).negate();
    return back.lerp(vec(0, -1), turn).normalize();
  };
  const wayAt = (spot: Spot): V3 => {
    const line = lineAt(spot);
    const way = look.stripe > 0 ? line.cross(spot.normal) : line.addScaledVector(spot.normal, -line.dot(spot.normal));
    return way.normalize().multiplyScalar(Math.abs(look.stripe));
  };
  const hasMarks = look.markBlack + look.markRed > 0.01;
  const marks = hasMarks && marked ? marked(spots, rng.fork("marks")) : hasMarks ? grow(spots, { size: (spot) => look.markSize * scale * sizeAt(spot), way: wayAt, alone, cover: look.markCover, rounds: Math.round(mix(2, 12, look.even)), meet: look.meet }, rng.fork("marks")) : none;
  const hasPatches = look.patch > 0.01;
  const plain = vec(0, 0);
  const patches = hasPatches ? grow(spots, { size: () => look.patchSize * scale, way: () => plain, alone, cover: 0, rounds: 3, meet: 0 }, rng.fork("patches")) : none;

  const hair = 0.006 * Math.sqrt(scale);

  return (spot) => {
    const { at, normal, part, level } = spot;
    const rel = at.clone().sub(crown);
    const [far, high, wide] = [rel.dot(ahead) / head, rel.dot(over) / head, Math.abs(at.z) / head];
    const [down, isHead, isTail] = [downOf(spot), headOf(spot), part === tail.part];
    const rough = cloud(at, 9);
    const fine = cloud(at, 41);
    const inner = part > 0 && !isTail ? smooth(0.1, 0.85, -normal.z * Math.sign(at.z)) * smooth(0.75, 0.1, down) : 0;
    const under = Math.max(smooth(0.12, -0.6, normal.y + rough * 0.08), inner * 0.9);
    const rear = Math.max(smooth(mix(hip.x, shoulder.x, 0.42), hip.x + 0.02 * scale, at.x + rough * 0.03 * scale), smooth(0, 0.25, down));

    let own: Pigment = { black: look.black * mix(1, 0.9 + 0.1 * rough, 0.6), red: look.red * (1 + 0.06 * rough) };
    // The back is a little darker than the flank, and the belly pale.
    const top = smooth(0.2, 0.95, normal.y) * (1 - isHead * 0.6);
    own = { black: own.black * (1 + 0.25 * top) + 0.03 * top * look.pale, red: own.red * (1 + 0.12 * top) };
    own = mixed(own, { black: own.black * 0.12, red: own.red * 0.12 }, under * look.pale * (1 - isHead * smooth(0.6, 0.85, far)));
    own = mixed(own, BLACK, look.legsDark * smooth(0.1, 0.62, down + rough * 0.05) * 0.95);
    if (part === 0) own = mixed(own, BLACK, look.line * smooth(0.05, 0.008, Math.abs(at.z) / scale + fine * 0.006) * smooth(0.3, 0.8, level) * (1 - smooth(poll, poll + 2, spot.key)) * 0.9);
    if (isTail) own = mixed(own, BLACK, look.line * 0.5 * smooth(0.2, 0.8, normal.y));

    // The face, in parts of the length of the head.
    const eyeFar = Math.min(...eyes.map((one) => at.distanceTo(one))) / eye;
    const mouth = isHead * smooth(0.62, 0.92, far + rough * 0.03);
    const face = isHead * smooth(0.12, 0.5, far - Math.max(high, 0) * 0.5 + rough * 0.03);

    const drawing = isHead > 0 ? drawn?.(at) : undefined;
    const share = drawing?.share ?? 0;
    if (drawing) own = mixed(own, NONE, drawing.white * share * 0.94);
    if (hasMarks) {
      const size = look.markSize * scale * sizeAt(spot);
      const soft = clamp((3 * hair) / size, 0.06, 0.6);
      const value = mix(marks(spot), drawing?.mark ?? 0, share) + fine * 0.05;
      const strength = mix((1 - look.fade * under * 0.92) * mix(1, rear, look.rear) * (1 - 0.85 * mouth) * (1 - isHead * smooth(2.2, 1.3, eyeFar)), 1, share);
      // A mark that gets weaker also gets smaller, as on a real belly.
      const inside = value - (1 - strength) * 0.7;
      const mark = smooth(-soft, soft, inside) * Math.min(strength * 1.5, 1);
      // Rings are broken: small marks and those on legs and head stay full.
      const room = look.hollow * smooth(0.5, 0.9, sizeAt(spot)) * (1 - share);
      const middle = room * smooth(-soft, soft, inside - mix(1, 0.4, room) - 0.3 * cloud(at, 4.5 / look.markSize) * (1 - Math.abs(look.stripe) * 0.6));
      const colour: Pigment = { black: look.markBlack, red: Math.max(look.markRed, own.red * 0.5) };
      own = mixed(own, mixed(colour, { black: own.black + 0.05, red: Math.min(own.red * 1.45 + 0.06, 1) }, middle), mark);
    }
    own = mixed(own, BLACK, look.mask * face * mix(1, 0.55, smooth(0.25, 0.4, wide)) * 0.95);
    own = mixed(own, look.muzzle < 0 ? NONE : BLACK, Math.abs(look.muzzle) * mouth * 0.92);
    if (isHead > 0) {
      const ring = isHead * smooth(2.7, 1.7, eyeFar + fine * 0.15);
      own = mixed(own, look.rings < 0 ? NONE : BLACK, Math.abs(look.rings) * ring * 0.92);
      const stripe = isHead * smooth(0.02, -0.02, wide - look.blaze * mix(0.05, 0.14, smooth(0.3, 0.9, far)) + fine * 0.012) * smooth(-0.02, 0.1, far) * smooth(-0.12, 0, high);
      own = mixed(own, NONE, stripe * smooth(0, 0.12, look.blaze));
    }
    // White parts have no pigment at all, whatever lies there.
    if (hasPatches) {
      const free = 0.62 * under + 0.85 * smooth(0.2, 0.8, down) - 0.35 * top + 0.25 * (isTail ? smooth(0.5, 1, tail.at(at)) : 0) - 0.3 * isHead * smooth(4, 2, eyeFar);
      own = mixed(own, NONE, smooth(-0.07, 0.07, patches(spot) * 0.62 + free + fine * 0.03 - mix(1.2, -1.15, look.patch)));
    }
    const sock = look.legsWhite * 1.02;
    own = mixed(own, NONE, smooth(-0.02, 0.02, down + rough * 0.03 + fine * 0.012 - 1.02 + sock) * smooth(0, 0.05, sock));
    const seat = smooth(0.17, 0.13, Math.hypot(at.x - hip.x + 0.12 * scale, (at.y - hip.y - 0.13 * scale) * 0.8, at.z * 0.8) / scale / Math.max(look.rump, 0.01) ** 0.5 + fine * 0.01);
    if (!isTail && part === 0 && look.rump > 0) own = mixed(own, NONE, seat * smooth(0.1, -0.35, normal.x));
    if (isTail) own = mixed(own, look.tailTip < 0 ? NONE : BLACK, Math.abs(look.tailTip) * smooth(0.6, 0.72, tail.at(at) + fine * 0.03));
    return tintOf(own);
  };
}
