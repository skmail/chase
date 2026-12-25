/**
 * The stripes of a zebra. Each place of the body gets a phase: how many stripes it is away from the line over the shoulder. Black is where the
 * phase is near a whole number, so stripes meet at the back line, bend with the body, and never overlap. Trunk, haunch and head are read from
 * photos (field.ts). Neck and legs are counted along their length.
 */
import { type Animal, clamp, type Leg, mix, type Place, smooth, type V3 } from "../../../kit/animal.ts";
import type { Rng } from "../../../kit/rng.ts";
import { added, FACE, TRUNK } from "./field.ts";

export interface StripeLook {
  /** 1 is a plains zebra. */
  number: number;
  /** The part of black, 0 to 1. */
  black: number;
  forks: number;
  /** How far down the legs and the belly they go. */
  legStripes: number;
  uneven: number;
}
export interface Stripe {
  /** In metres from the edge, above 0 in the black. */
  mask: number;
  /** 0 in the black, 1 in the middle of the white. */
  gap: number;
  /** Place along the head, 0 at the poll and 1 at the lips. Below 0 on the rest. */
  face: number;
  /** In parts of the height of the withers, as if the animal stood square. */
  x: number;
  y: number;
}

/** The highest place of the wedge over the front leg. */
const SHOULDER = { x: 0.435, y: 0.8 };
/** From one stripe to the next on the neck. */
const NECK = 0.05;
/** Under this height the stripes of the haunch are the rings of the leg. */
const THIGH = 0.47;
/** The stripe over the front leg goes up to the withers from here. */
const lineAt = (y: number) => SHOULDER.x + Math.max(y - SHOULDER.y, 0) * 0.02;
/** On a leg the rings get closer to the ground: distance = from + more * height. This counts them between two heights. */
const rings = (from: number, more: number, high: number, y: number) => Math.log((from + more * high) / (from + more * Math.max(y, 0))) / more;

/** An extra stripe that begins here: the phase turns once around this place. */
interface Fork {
  u: number;
  v: number;
  sign: number;
}

/**
 * Behind a fork the angle jumps by a whole turn. Nobody sees that where the turns count fully, but over the shoulder and on the head they fade, and a
 * part of a turn is a crack. So the jump of a fork on the neck points away from the place: to the head from the body, and to the body from the head.
 */
const turnOf = ({ u, v, sign }: Fork, x: number, y: number, inFace: boolean) => sign * (u > 0 && !inFace ? 0.5 + Math.atan2(v - y, u - x) / (Math.PI * 2) : Math.atan2(y - v, x - u) / (Math.PI * 2));

/** The height of a place on a leg that stands square. */
const heightOn = (leg: Leg, along: number) => {
  const { root, joint, foot } = leg.shape;
  const heights = [root[1], joint[1], foot.fetlock, foot.fetlock - foot.pastern];
  const i = clamp(Math.floor(along), 0, 2);
  return mix(heights[i]!, heights[i + 1]!, clamp(along - i));
};
/** The angle around a leg, 0 in front. */
const around = (leg: Leg, key: number, at: V3) => {
  const i = clamp(Math.floor(key), 0, leg.sections.length - 2);
  const [a, b] = [leg.sections[i]!, leg.sections[i + 1]!];
  const rel = at.clone().sub(a.at.clone().lerp(b.at, key - i));
  return Math.atan2(rel.dot(a.side), rel.dot(a.fore));
};

/** How far a place is outside the two arms of the line over the shoulder, which part to both sides of the leg. */
export const outsideOf = (x: number, y: number) => Math.abs(x - SHOULDER.x + 0.004) - (y > SHOULDER.y ? 0 : 0.125 * (1 - Math.exp((y - SHOULDER.y) * 9)));
/** 1 between those arms. There trunk, neck and leg count in the same way, so no edge shows where they join. */
const wedgeAt = (x: number, y: number) => smooth(0.06, 0.005, outsideOf(x, y)) * smooth(0.82, 0.76, y);

/** How many stripes lie between a place of the trunk and the line over the shoulder, and the metres to the next one. `leg` says how far this is the leg. */
function onBody(x: number, y: number, front: boolean, leg: number, number: number): { phase: number; wide: number } {
  // Arches over the front leg: steep at the shoulder, nearly level further down.
  const slope = mix(0.35, 1.5, smooth(0.52, 0.78, y));
  const over = y + slope * (Math.hypot(x - SHOULDER.x + 0.35 * Math.max(0.7 - y, 0), 0.02) - 0.02);
  const arch = front ? rings(0.021, 0.032, SHOULDER.y, over) * number : -1;
  const ringWide = 0.021 + 0.032 * Math.max(y, 0);
  if (front && leg >= 1) return { phase: arch, wide: ringWide };
  const low = Math.max(y, THIGH);
  const outside = outsideOf(x, y);
  const side = (front ? smooth(-0.025, 0.02, outside) : 1) * Math.abs(TRUNK.at(x, low) * number + (x < 0 ? rings(0.018, 0.09, THIGH, Math.min(y, THIGH)) * number : 0) + added(x, y));
  const wide = y < THIGH && x < 0 ? 0.018 + 0.09 * Math.max(y, 0) : TRUNK.wide(x, low);
  if (!front) return { phase: side, wide };
  // Each side counts from the line over the shoulder, so the larger count is the right one, and they meet without a step.
  // The arches stay between the two arms of that line, as long as this is not yet the leg.
  const own = outside - leg * 0.4 < -0.004 ? arch : -1;
  return own > side ? { phase: own, wide: ringWide } : { phase: side, wide };
}

export function stripesOf({ spine, scale, drop, species, build, keys: { withers, poll, nose } }: Animal, legs: readonly Leg[], look: StripeLook, rng: Rng): (place: Place) => Stripe {
  const p = Array.from({ length: 14 }, () => rng.range(0, Math.PI * 2));
  // How long neck and head are up to each section, along their middle.
  const middles = spine.sections.map(({ top, bottom }) => top.clone().add(bottom).multiplyScalar(0.5));
  const way: number[] = [0];
  for (let i = 1; i < middles.length; i++) way.push(way[i - 1]! + middles[i]!.distanceTo(middles[i - 1]!) / scale);
  const wayAt = (key: number) => {
    const i = clamp(Math.floor(key), 0, way.length - 2);
    return mix(way[i]!, way[i + 1]!, key - i);
  };
  const start = wayAt(withers + 1) + 0.05;
  const forkOf = (name: string, count: number, u: readonly [number, number], v: readonly [number, number]): Fork[] =>
    Array.from({ length: Math.max(count, 0) }, (_, i) => {
      const own = rng.fork(`${name} ${i}`);
      return { u: mix(u[0], u[1], (i + own.range(0.1, 0.9)) / count), v: own.range(v[0], v[1]) * (i % 2 === 0 ? 1 : -1), sign: i % 4 < 2 ? 1 : -1 };
    });
  const many = (n: number) => 2 * Math.round(n * look.forks);
  // Trunk and neck are one strip: from the fork over the shoulder to the tail (below 0) and to the head, and from the back line down.
  const forks = [...forkOf("trunk", many(3) - 4, [-0.6, -0.12], [0.1, 0.3]), ...forkOf("neck", many(4), [0.14, 0.4], [0.1, 0.38])];
  const turns = (x: number, y: number, inFace: boolean) => forks.reduce((sum, fork) => sum + turnOf(fork, x, y, inFace), 0);

  const J = Math.round(((wayAt(poll + 1) - start) / NECK) * look.number) / look.number;

  const { uneven } = look;
  const standing = (y: number) => {
    const low = species.elbow * build.legLength;
    return y > low ? species.elbow + (y - low) / build.chest : y / build.legLength;
  };
  const bodyPhase = (x: number, y: number, side: number, leg: Leg | null, place: Place, deep: number) => {
    const flat = leg ? mix(x, leg.isFront ? leg.shape.root[0] + 0.04 : Math.min(x, -0.36), deep * 0.8) : x;
    const { phase, wide } = onBody(flat, y, leg ? leg.isFront : x > 0.1, leg ? smooth(0, leg.isFront ? 3 : 1.4, place.key) : 0, look.number);
    const calm = smooth(0.3, 1.5, phase) * (1 - wedgeAt(x, y)) * (1 - deep);
    const own = calm * (0.1 * Math.sin(x * 11 + side * y * 5 + p[0]!) + 0.08 * Math.sin(y * 14 - x * 6 + side * p[1]!) + 0.04 * Math.sin(y * 37 + x * 23 + side * p[2]!));
    const angle = leg ? around(leg, place.key, place.at) : 0;
    const ring = leg ? deep * (0.24 * Math.sin(angle + p[3 + place.limb]! + y * 7) + 0.17 * Math.sin(2 * angle + p[4 + place.limb]! + y * 13)) : 0;
    return { wide, phase: phase + uneven * (own + ring) };
  };
  const neckPhase = (u: number, theta: number) => u / NECK + uneven * (0.2 * Math.sin(u * 19 + 1.3 * Math.sin(theta) + p[8]!) * Math.sin(theta + p[9]!) + 0.14 * Math.sin(u * 9 + 2.2 * Math.cos(theta) + 1.1 * Math.sin(theta) + p[10]!));
  const headPhase = (face: number, theta: number, side: number) => J + FACE.at(face, theta * 0.25) + uneven * smooth(0.1, 0.3, face) * (0.1 * Math.sin(face * 17 + side * 1.9 + p[11]!) * smooth(0.5, 1.2, theta) + 0.09 * Math.sin(face * 11 + theta * 5 + side + p[12]!) * smooth(0.05, 0.4, theta));
  /** The part of black. No two stripes are equally wide, and they thin out at the belly and over the hooves. */
  const blackAt = (phase: number, x: number, y: number, side: number, { limb, key, level }: Place) => {
    const black = look.black + 0.09 * uneven * Math.sin(phase * 2.7 + side + p[13]!) + 0.03 * Math.sin(y * 21 + x * 9 + side * p[5]!) - (key > poll + 1 ? 0.03 : 0) - (limb >= 0 || key < withers + 3 ? 0.2 * smooth(0.7, 0.46, y) * (1 - wedgeAt(x, y)) * (limb < 0 ? smooth(withers + 3, withers + 2, key) : 1 - smooth(0, 2, key)) : 0);
    const ends = mix(0.62, 0.02, look.legStripes);
    const low = smooth(ends - 0.12, ends + 0.09, y + 0.03 * Math.sin(phase * 5 + Math.max(limb, 0) * Math.min(key, 1)));
    if (limb >= 0) return black * low;
    const belly = mix(smooth(-1, -0.62, level + 0.1 * Math.sin(phase * 4 + side)), 1, look.legStripes * 0.55);
    // Beside the front leg they end where those of the leg do.
    const own = black * belly * mix(1, low, smooth(0.24, 0.32, x)) * mix(1, smooth(0.5, 0.85, y), (1 - look.legStripes) * smooth(0, -0.2, x) * 0.6);
    return mix(own, black, smooth(withers + 2, withers + 3, key));
  };

  return (place) => {
    const { limb, key, level, along, at } = place;
    const leg = limb >= 0 ? legs[limb]! : null;
    const deep = leg ? smooth(0, 2, key) : 0;
    const own = standing(at.y / scale - drop);
    const y = leg ? mix(own, heightOn(leg, along), deep) : own;
    const x = at.x / scale / build.bodyLength;
    // Which side, and the angle from the back line: it runs through on the back.
    const section = !leg && key > withers + 0.5 ? spine.section(key) : null;
    const side = (section ? at.clone().sub(section.top).dot(section.side) : at.z) >= 0 ? 1 : -1;
    const neck = leg ? 0 : smooth(withers + 1.1, withers + 2.2, key) * (1 - wedgeAt(x, y));
    const face = leg || key < poll - 1 ? -1 : key <= poll ? 0 : faceAt(key);
    const u = neck > 0 ? wayAt(Math.min(key, poll + 1)) - start : 0;
    const body = neck < 1 ? bodyPhase(x, y, side, leg, place, deep) : { phase: 0, wide: NECK };
    let phase = body.phase / look.number;
    let wide = body.wide;
    if (neck > 0) {
      // Between two corners of a face the level never reaches the middle line. The way to the side does.
      const round = Math.acos(clamp(level, -1, 1));
      const flat = section ? Math.abs(at.clone().sub(section.top).dot(section.side)) / (section.half * (1 - section.narrowTop)) : round;
      const theta = mix(Math.min(round, flat), round, smooth(0.12, 0.35, round));
      const onNeck = neckPhase(u, side * theta);
      const inFace = smooth(0.04, 0.16, face);
      phase = mix(phase, face > 0 ? mix(onNeck, headPhase(face, theta, side), inFace) : onNeck, neck);
      wide = mix(mix(wide, NECK, neck), 0.42 * FACE.wide(face, theta * 0.25, 0.64), inFace);
    }
    // The end of the trunk closes behind the tail, where a level says nothing.
    const down = leg ? 1.02 - y : (1 - mix(1, level, smooth(0, 0.6, key))) * 0.26;
    const inHead = 1 - smooth(0.02, 0.16, face);
    const extra = deep < 1 && inHead > 0 ? turns(mix(x - lineAt(y), u, neck), side * down, face > 0) * (1 - deep) * inHead * (1 - wedgeAt(x, y)) : 0;
    const wave = Math.cos((phase * look.number + extra) * Math.PI * 2);
    const black = blackAt(phase, x, y, side, place);
    const share = clamp(black, 0.02, 0.95) * Math.PI;
    // A stripe that fades is gone before it is too thin for the faces, so it ends in a point.
    const mask = black < 0.05 ? -0.02 * scale : -0.1 * wide * scale * smooth(0.27, 0.1, black) + ((wave - Math.cos(share)) * wide * scale) / (look.number * Math.PI * 2 * Math.sin(share));
    return { mask, gap: 0.5 - wave / 2, face, x, y };
  };

  function faceAt(key: number): number {
    const i = clamp(Math.floor(key - poll), 0, nose - poll - 1);
    const { head } = species;
    const from = i === 0 ? 0 : head[i - 1]![0];
    return mix(from, head[i]![0], key - poll - i);
  }
}
