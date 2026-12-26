import * as MATHS from "../../../maths/index.ts";
import { mix, smooth, vec } from "../../../kit/animal.ts";
import { type Clip, clipOf } from "../../../kit/rig.ts";
import { onBill } from "./form.ts";
import { mixNeck as between, type NeckShape } from "./neck.ts";
import { type Actor, type Foot, poseOf, type Stance, STANDS } from "./pose.ts";
import { restNeck } from "./rig.ts";

const TURN = Math.PI * 2;
const wrap = (t: number) => t - Math.floor(t);
/** 0 at both ends of a stretch, 1 in its middle part. */
const during = (from: number, to: number, soft: number, t: number) => smooth(from, from + soft, t) * smooth(to, to - soft, t);
const still = (actor: Actor): { neck: NeckShape; look: number } => ({ neck: actor.wader.neck, look: actor.bird.build.headTurn * 1.1 });

export interface Flight {
  /** Seconds of one beat for the size of a grey heron. */
  beat: number;
}
/** The unit of a grey heron in metres. */
const HERON = 0.476;

/** It breathes, moves its weight, and turns its head a little. */
export function idle(actor: Actor): Clip {
  const { scale } = actor.bird;
  const rest = still(actor);
  return clipOf(actor.bones.list, { seconds: 7, frames: 56 }, (t) => {
    const breath = Math.sin(t * TURN * 2);
    const turn = during(0.3, 0.58, 0.05, t) - 0.8 * during(0.7, 0.93, 0.05, t);
    const sink = 0.5 - 0.5 * Math.cos(t * TURN);
    return poseOf(actor, {
      shift: vec(0.004 * Math.sin(t * TURN), 0.0025 * breath - 0.006 * sink, 0).multiplyScalar(scale),
      tilt: 0.008 * breath,
      neck: { ...rest.neck, up: rest.neck.up + 0.015 * breath, swing: rest.neck.swing + 0.05 * sink, bill: rest.neck.bill + 0.02 * breath - 0.05 * sink },
      look: rest.look + 0.24 * turn,
      tail: 0.02 * breath,
    });
  });
}

/** The neck goes up and gets straight, and the bird looks with one eye and then with the other. */
export function lookAround(actor: Actor): Clip {
  const rest = still(actor);
  const tall: NeckShape = { ...rest.neck, up: mix(rest.neck.up, 1.5, 0.6), swing: rest.neck.swing * 0.45, bill: Math.max(rest.neck.bill, 0.02) };
  const stops = [[0, 0], [0.16, 1], [0.36, 0.55], [0.52, -0.75], [0.74, -1.05], [0.9, 0], [1, 0]] as const;
  return clipOf(actor.bones.list, { seconds: 6, frames: 60 }, (t) => {
    const high = during(0.01, 0.97, 0.14, t);
    const i = Math.max(stops.findIndex(([when]) => when > t) - 1, 0);
    const [a, b] = [stops[i]!, stops[i + 1]!];
    const side = mix(a[1], b[1], smooth(b[0] - 0.06, b[0], t));
    const neck = between(rest.neck, tall, high);
    return poseOf(actor, { neck: { ...neck, bill: neck.bill - 0.06 * Math.abs(side) * high }, tilt: 0.05 * high, look: mix(rest.look, 1.05 * side, smooth(0, 0.12, t) * smooth(1, 0.9, t)) });
  });
}

/** How far the trunk must sink so that a leg reaches a foot that is so far ahead or behind. */
function sinks({ wader: { legs } }: Actor, far: number): number {
  const reach = (legs.shin + legs.shank) * 0.985;
  const high = Math.sqrt(Math.max(reach * reach - far * far, 0.04));
  return Math.max(legs.knee[1] - legs.ankle[1] - high, 0);
}

/** A slow stalk: each foot comes out of the water with closed toes, stops, and goes down again far ahead. The head stands still between two steps. */
export function stalk(actor: Actor): Clip {
  const { bird: { scale }, wader: { legs } } = actor;
  const rest = still(actor);
  const [seconds, stands] = [2.1, 0.64];
  const long = 0.86 * (legs.knee[1] - legs.ankle[1]);
  const reach = long * stands;
  const lift = 0.36 * legs.shank + 0.05;
  const offset = legs.knee[0] - legs.ankle[0];
  const low = sinks(actor, reach / 2 + Math.abs(offset) * 0.6);
  const foot = (when: number): Foot => {
    const p = wrap(when);
    if (p < stands) {
      const s = p / stands;
      return { shift: vec(reach * (0.5 - s), 0).multiplyScalar(scale), heel: 0.62 * smooth(0.72, 1, s), knee: [-0.05 * (s - 0.5), 0] };
    }
    const s = (p - stands) / (1 - stands);
    const [up, closed] = [Math.sin(Math.PI * smooth(0, 1, s) ** 0.85), smooth(0.02, 0.25, s) * smooth(0.96, 0.66, s)];
    return { shift: vec(mix(-reach / 2, reach / 2, smooth(0.08, 0.94, s)), lift * up).multiplyScalar(scale), heel: mix(0.62 * smooth(0.3, 0, s), 1.05, closed), closed, knee: [mix(-0.025, 0.025, s) + 0.03 * up, 0.035 * up] };
  };
  return clipOf(actor.bones.list, { seconds, frames: 48, speed: (long * scale) / seconds }, (t) => {
    const h = wrap(t * 2 + 0.1);
    const holds = 0.5;
    const far = (long * holds) / 2;
    const head = h < holds ? mix(far / 2, -far / 2, h / holds) : mix(-far / 2, far / 2, smooth(0, 1, (h - holds) / (1 - holds)));
    const wave = Math.sin(t * TURN * 2 - 0.4);
    // The neck folds and stretches, so the head stays at its place over the ground.
    const by = head / Math.max(rest.neck.long, 0.4);
    return poseOf(actor, {
      shift: vec(0, -low + 0.008 * wave, 0.02 * Math.sin(t * TURN)).multiplyScalar(scale), tilt: -0.05 + 0.015 * wave,
      neck: { ...rest.neck, up: rest.neck.up - 0.13 - by * 0.9, swing: rest.neck.swing + 0.12 - by * 0.5, bill: rest.neck.bill - 0.08 },
      look: 0, tail: 0.02 * wave, feet: [foot(t), foot(t + 0.5)],
    });
  });
}

/** The end of the bill over the ground, in metres. */
function tipOf(actor: Actor, stance: Stance): MATHS.Vector3 {
  const { bird, wader } = actor;
  const pose = poseOf(actor, stance);
  const from = restNeck(bird, wader)(1);
  const [x, y] = onBill(wader, 1);
  return bird.onHead(x, y).setZ(0).sub(from).applyQuaternion(pose.head!.turn!).add(pose.head!.at!);
}

/** The way down with the bill to the ground: how far the trunk tips over, and where the neck points. */
function reachDown(actor: Actor, neck: NeckShape): { stance: Stance; gap: number } {
  const { bird: { scale } } = actor;
  const floor = 0.015 * scale;
  let best: { stance: Stance; gap: number } = { stance: {}, gap: Infinity };
  for (let more = 0; more <= 1.001; more += 0.125) {
    const base: Stance = { tilt: -mix(0.25, 1.05, more), shift: vec(0.02, -mix(0.02, 0.16, more)).multiplyScalar(scale), look: 0, feet: [STANDS, STANDS] };
    for (let up = 0.35; up > -1.5; up -= 0.05) {
      const stance = { ...base, neck: { ...neck, up } };
      const gap = tipOf(actor, stance).y - floor;
      if (gap < 0) break;
      if (gap < best.gap) best = { stance, gap };
    }
    if (best.gap < 0.07 * scale) break;
  }
  return best;
}

/** It sees a fish, folds its neck and waits, and the bill goes down in a twentieth of a second. Then it lifts the head and swallows. */
export function strike(actor: Actor): Clip {
  const { bird: { scale } } = actor;
  const rest = still(actor);
  const { stance: low } = reachDown(actor, { ...rest.neck, swing: 0.12, bill: -1.1 });
  const aims: NeckShape = { up: mix(rest.neck.up, 1.15, 0.5), swing: Math.max(rest.neck.swing, 1.25), long: rest.neck.long, bill: -0.5 };
  const hits: NeckShape = { ...rest.neck, ...low.neck };
  return clipOf(actor.bones.list, { seconds: 4.2, frames: 88 }, (t) => {
    const aim = smooth(0.03, 0.26, t);
    const hit = smooth(0.42, 0.462, t);
    const back = smooth(0.52, 0.74, t);
    const gulp = during(0.72, 0.9, 0.06, t);
    const end = smooth(0.86, 0.995, t);
    const neck = between(between(between(rest.neck, aims, aim), hits, hit * (1 - back)), rest.neck, end * back);
    const tremble = 0.01 * Math.sin(t * TURN * 9) * during(0.24, 0.42, 0.05, t);
    const down = hit * (1 - back);
    const lean = aim * (1 - end);
    return poseOf(actor, {
      shift: vec(0.02 * scale * lean * (1 - down), -0.03 * scale * lean * (1 - down)).addScaledVector(low.shift ?? vec(0, 0), down),
      tilt: mix(-0.16 * lean, low.tilt ?? 0, down), neck: { ...neck, up: neck.up + tremble, swing: neck.swing * (1 - 0.35 * gulp), bill: neck.bill + (0.55 - Math.min(neck.bill, 0)) * gulp },
      gape: 0.3 * during(0.425, 0.475, 0.02, t) + 0.05 * back * (1 - gulp) * (1 - end) + 0.16 * gulp * (0.5 + 0.5 * Math.sin(t * TURN * 14)),
      look: mix(rest.look, 0, aim * (1 - end)), tail: -0.08 * lean, feet: [STANDS, STANDS],
    });
  });
}

/** Level in the air: the legs lie straight back behind the tail with closed toes. `out` is 0 for legs that still hang. */
function legsBack({ wader: { legs, slope }, bird: { scale } }: Actor, shift: MATHS.Vector3, tilt: number, out: number, late = 0): Foot {
  const hip = vec(legs.table.hip[0], legs.table.hip[1] + legs.lift);
  // The knee goes up into the feathers of the belly.
  const swing = [-0.05 * out, 0.07 * out] as const;
  const knee = vec(legs.knee[0] + swing[0], legs.knee[1] + swing[1]).sub(hip).applyAxisAngle(vec(0, 0, 1), tilt).add(hip);
  const way = mix(-1.45 - 0.1 * late, -Math.PI + 0.05, out) + (tilt + slope) * 0.6 * out;
  const long = (legs.shin + legs.shank) * mix(0.93, 0.998, out);
  const goal = knee.add(vec(Math.cos(way), Math.sin(way)).multiplyScalar(long));
  return { shift: vec(goal.x - legs.ankle[0], goal.y - legs.ankle[1]).multiplyScalar(scale).add(shift), heel: mix(1.2, 3.02 - (tilt + slope) * 0.6, out), closed: mix(0.6, 1, out), knee: swing };
}
const HIGH = 1.35;
const aloft = (actor: Actor, { level = 0.93, lift = 0 }: { level?: number; lift?: number } = {}): Stance => {
  const shift = vec(0, (HIGH + lift) * actor.bird.scale);
  const tilt = -actor.wader.slope * level;
  const feet = legsBack(actor, shift, tilt, 1);
  return { shift, tilt, neck: actor.wader.neckInAir, look: 0, open: 1, feet: [feet, feet], plumes: -0.25 };
};
/** One slow beat: down over a little more than half of the time, and up with the hand drawn in and the ends hanging. */
function beatAt(p: number, { up, down }: { up: number; down: number }) {
  const s = p < 0.55 ? p / 0.55 / 2 : 0.5 + (p - 0.55) / 0.45 / 2;
  const [wave, speed] = [Math.cos(s * TURN), Math.sin(s * TURN)];
  return { raise: mix(-down, up, 0.5 + 0.5 * wave), open: 1 - 0.3 * Math.max(-speed, 0), bent: speed > 0 ? 0.3 * speed : 0.34 * speed, wave, speed };
}
const WIDE = { up: 0.82, down: 0.5 } as const;
const beatTime = (actor: Actor, { beat }: Flight) => beat * Math.sqrt(actor.bird.scale / HERON);

/** Slow full beats. The trunk goes up while the wings press down, and the head stays level. */
export const fly = (flight: Flight) => (actor: Actor): Clip =>
  clipOf(actor.bones.list, { seconds: beatTime(actor, flight), frames: 24, speed: 10.5 * Math.sqrt(actor.bird.scale / HERON) }, (t) => poseOf(actor, flying(actor, t)));

function flying(actor: Actor, t: number, wide: { up: number; down: number } = WIDE): Stance {
  const { wave, speed, ...wing } = beatAt(t, wide);
  const lift = -0.045 * Math.cos((t - 0.08) * TURN);
  const air = aloft(actor, { lift });
  const neck = air.neck as NeckShape;
  return { ...air, ...wing, neck: { ...neck, up: neck.up - lift * 0.9 }, tail: -0.05 * wave, plumes: -0.25 + 0.06 * speed, tilt: air.tilt! + 0.03 * speed };
}

/** On still wings, a little bowed, with small corrections. */
export const glide = (actor: Actor): Clip =>
  clipOf(actor.bones.list, { seconds: 6, frames: 60, speed: 11.5 * Math.sqrt(actor.bird.scale / HERON) }, (t) => {
    const sway = 0.6 * Math.sin(t * TURN) + 0.4 * Math.sin(t * TURN * 2 + 1);
    return poseOf(actor, { ...aloft(actor), open: 0.93 + 0.02 * sway, raise: 0.07 + 0.025 * sway, bent: 0.06 + 0.03 * Math.sin(t * TURN * 3), bank: 0.06 * sway, tail: 0.04 * Math.sin(t * TURN * 2) });
  });

/** It bends its legs, opens the wings over its back, jumps, and beats itself up with hanging legs. It ends in the first moment of Fly. */
export const takeOff = (flight: Flight) => (actor: Actor): Clip => {
  const { bird: { scale }, bones, wader, resting } = actor;
  const rest = still(actor);
  const beat = beatTime(actor, flight);
  const [beats, crouches] = [4, 0.55];
  const seconds = crouches + beats * beat * 0.94;
  const from = crouches / seconds;
  const frames = Math.min(Math.round(seconds * 24), 90);
  const deep = 0.3 * (wader.legs.shin + wader.legs.shank);
  return clipOf(bones.list, { seconds, frames, leaps: true, once: true }, (time) => {
    const t = Math.min((time * frames) / (frames - 1), 1);
    const s = Math.max((t - from) / (1 - from), 0);
    const crouch = smooth(0.02, from * 0.72, t) * smooth(from * 1.1, from * 0.8, t);
    const wide = smooth(from * 0.3, from * 0.98, t);
    // The feet leave the ground in the first beat.
    const up = s ** 1.55 * (1 - 0.18 * Math.sin(Math.PI * s));
    const strokes = { up: mix(1.05, WIDE.up, smooth(0.3, 1, s)), down: mix(0.12, WIDE.down, smooth(0.05, 0.6, s)) };
    const air = flying(actor, (s * beats) % 1, strokes);
    const { raise, bent, open } = beatAt((s * beats) % 1, strokes);
    const level = smooth(0.25, 0.92, s);
    const steep = -0.3 * crouch + 0.1 * smooth(0, 0.12, s) * (1 - level);
    const tilt = mix(steep, air.tilt!, level);
    const shift = vec(0.05 * crouch, up * HIGH + (air.shift!.y / scale - HIGH) * smooth(0.5, 1, s) - deep * crouch).multiplyScalar(scale);
    const out = smooth(0.12, 0.8, s);
    const ground = smooth(0.05, 0.2, s);
    const foot = (n: 0 | 1): Foot => {
      const [stand, fly] = [n === 0 && t < from * 0.4 ? resting[n] : STANDS, legsBack(actor, shift, tilt, out, n)];
      const low = resting[n].shift.clone().multiplyScalar(smooth(from * 0.4, 0, t));
      return { shift: low.lerp(fly.shift, ground), heel: mix(mix(resting[n].heel, 0.9 * smooth(0, 0.1, s), smooth(0, from * 0.4, t)), fly.heel, ground), closed: mix(stand.closed ?? 0, fly.closed!, ground), knee: [fly.knee![0] * ground, fly.knee![1] * ground] };
    };
    const neck = between(between(rest.neck, { ...rest.neck, up: rest.neck.up - 0.45, swing: rest.neck.swing + 0.15 }, smooth(0, from, t)), air.neck as NeckShape, smooth(0.1, 0.95, s));
    return poseOf(actor, {
      shift, tilt, neck, look: rest.look * smooth(from * 0.6, 0, t),
      open: mix(bones.open, open, wide), raise: raise * wide, bent: bent * smooth(from, from * 1.3, t),
      tail: mix(0, air.tail!, level) - 0.25 * smooth(0, 0.15, s) * (1 - level), plumes: -0.25 * smooth(from * 0.5, 1, t), feet: [foot(0), foot(1)],
    });
  });
};
