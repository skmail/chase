import type { Camera } from '../../engine/camera/camera.ts';
import { mix, smooth } from '../world/noise.ts';
import type { Build } from './build.ts';
import { BEGIN, CHARGE, POUNCE, START } from './entrance-times.ts';
import { tunnelAt } from './heart.ts';
import { apartAt, SPEED, type Who } from './story.ts';
import type { Runner } from './runner.ts';

/**
 * How the chase begins, in one take: we go close behind a lion that creeps between the trees, and never see its face. It freezes when a
 * head comes up, pounces, and misses. The herd scatters, and out of the landing it runs after the one gazelle that it wanted. All times are seconds of the clock of the chase.
 */
/** It jumps away from the pounce to this place, and runs on at this speed. */
const STARTLED = { from: POUNCE + 0.2, long: 0.9, to: 87, speed: 9.5 };
const FLIGHT = STARTLED.from + STARTLED.long;
/** Where the gazelle grazes, on the way and in the middle of its herd. */
export const GRAZES = 81;
/** Metres of the way: from here on each animal runs, and before it nothing flies up below its feet. */
export const RUNS_FROM: Record<Who, number> = { lion: 72.8, gazelle: GRAZES };
/** Moments at which the lion was so far: it slips out from behind the last trunk, steals on, freezes with the herd near, and gathers itself. */
const CREEP = [[START, 60.8], [-6.1, 62.2], [-2.9, 67], [0.1, 70.6], [1.4, 71], [3.6, 71.1], [4.7, 72.3], [POUNCE, 72.5]] as const;
/** The pounce ends here and misses. The lion keeps this speed when it lands, and only gets faster: a stop would look like slow motion. */
export const LANDS = CHARGE;
const MISSED = { s: 79.2, speed: 5 };

const cubic = (t: number, a: number, b: number, slopeA: number, slopeB: number): number => (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * slopeA + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * slopeB;
/** The speed at each moment of CREEP: the smaller one of its two sides, so that it never goes back. */
const SPEEDS = CREEP.map(([time, s], k) => {
  if (k === 0 || k === CREEP.length - 1) return k === 0 ? 0.03 : 0.1;
  const [before, after] = [(s - CREEP[k - 1][1]) / (time - CREEP[k - 1][0]), (CREEP[k + 1][1] - s) / (CREEP[k + 1][0] - time)];
  return (2 * before * after) / (before + after);
});

function creep(seconds: number): number {
  let k = 0;
  while (k < CREEP.length - 2 && seconds > CREEP[k + 1][0]) k++;
  const wide = CREEP[k + 1][0] - CREEP[k][0];
  return cubic(Math.max((seconds - CREEP[k][0]) / wide, 0), CREEP[k][1], CREEP[k + 1][1], SPEEDS[k] * wide, SPEEDS[k + 1] * wide);
}

/** From one place and speed to another one in some seconds, without a push at both ends. */
function burst(t: number, long: number, [a, speedA]: readonly [number, number], [b, speedB]: readonly [number, number]): number {
  const u = t / long;
  const [u3, u4, u5] = [u ** 3, u ** 4, u ** 5];
  return a + (b - a) * (10 * u3 - 15 * u4 + 6 * u5) + speedA * long * (u - 6 * u3 + 8 * u4 - 3 * u5) + speedB * long * (-4 * u3 + 7 * u4 - 3 * u5);
}

/** Every muscle at once: it has its full speed after `rise` seconds, stays so, and is at the end at the right moment. The few metres that are too much or too few go into the whole run. */
function launch(t: number, long: number, [a, speedA]: readonly [number, number], { end: [b, speedB], rise }: { end: readonly [number, number]; rise: number }): number {
  const gone = (x: number): number => { const u = Math.min(x / rise, 1); return speedA * x + (speedB - speedA) * (rise * (u ** 3 - u ** 4 / 2) + Math.max(x - rise, 0)); };
  const u = t / long;
  return a + gone(t) + (b - a - gone(long)) * u * u * u * (u * (u * 6 - 15) + 10);
}
/** Where an animal is before the story runs. */
export function entranceOf(who: Who, seconds: number): number {
  const side = who === 'lion' ? -1 : 1;
  const joins = (at: number) => at * SPEED + side * apartAt(at * SPEED);
  const end = [joins(BEGIN), (joins(BEGIN + 0.01) - joins(BEGIN - 0.01)) / 0.02] as const;
  if (who === 'gazelle') {
    const { from, long, to, speed } = STARTLED;
    if (seconds < from) return GRAZES;
    if (seconds < FLIGHT) return burst(seconds - from, long, [GRAZES, 0], [to, speed]);
    return launch(seconds - FLIGHT, BEGIN - FLIGHT, [to, speed], { end, rise: 0.75 });
  }
  if (seconds < POUNCE) return creep(seconds);
  if (seconds < LANDS) return launch(seconds - POUNCE, LANDS - POUNCE, [CREEP[CREEP.length - 1][1], 0.1], { end: [MISSED.s, MISSED.speed], rise: 0.2 });
  return launch(seconds - LANDS, BEGIN - LANDS, [MISSED.s, MISSED.speed], { end, rise: 1.2 });
}

/** How much it creeps, 0 to 1: up to the pounce. */
export const creepingAt = (seconds: number): number => smooth(POUNCE + 0.25, POUNCE - 0.05, seconds);
/** What the gazelle does: how much it stands, and how much of that it looks up. */
export const standingAt = (seconds: number): number => smooth(STARTLED.from + 0.22, STARTLED.from, seconds);
export const looksUpAt = (seconds: number): number => smooth(0.4, 1, seconds) * smooth(4.2, 3.5, seconds) + smooth(POUNCE, POUNCE + 0.25, seconds);
/** The iris of the lens is wide open in the shade of the wood, and closes when it turns to the light. */
export const irisAt = (seconds: number): number => 1 + 0.45 * smooth(-7.2, -11.2, seconds) + 0.35 * smooth(-5.2, -7.2, seconds);
/** Morning mist hangs between the trunks, and the sun stands in it in shafts. In the open it is thin. */
export const mistAt = (seconds: number): number => 1 + 1.2 * smooth(-3.7, -9.7, seconds);
/** The part of the clear air of the wood that the lion has between the trunks: each of them stands paler behind the other. */
export const clearAt = (seconds: number): number => 1 - 0.78 * smooth(-4.7, -10.2, seconds);
/** Only the lion is sharp at first. Then the focus goes over to the herd. */
export const focusAt = (seconds: number): number => smooth(-6.7, -3.2, seconds);

/** A walk so low that the shoulder blades stand over the back. The numbers are of the same kind as those of LION. */
export function stalkOf(lion: Build): Build {
  return {
    ...lion, stride: 1.5, stance: { front: 0.48, hind: 0.48 }, snatch: 0.2,
    beats: { leftHind: 0, leftFront: 0.22, rightHind: 0.5, rightFront: 0.72 },
    lift: { front: 0.13, hind: 0.09 }, lead: { front: 0.12, hind: 0.12 }, curl: { front: 0.95, hind: 0.6 }, rollOff: 0.5,
    low: 0.25, bob: 0.008, rock: 0.015, coil: 0.03, stretch: 0,
    blade: { slide: 0.12, rise: 0.12 }, neck: { low: -0.5, head: 0.2 }, tail: { lift: 0.62, wave: 0.03, curve: 0.05 }, lean: 0, skid: 0,
  };
}

interface Station { angle: number; far: number; high: number; front: number; look: number; lookHigh: number; fov: number }
/**
 * Every 3.2 seconds, always from behind: low at its hind feet while the shoulder blades work, up over the mane, where
 * the herd comes into the picture, and down again when it freezes. There the camera goes back while the lens goes in, so the gazelle seems to come
 * nearer and the lion does not. `angle` in turns around the point `front` metres ahead of its middle: 0 is behind it.
 */
const STATIONS: readonly Station[] = [
  { angle: 0.05, far: 2.6, high: 0.7, front: 0.1, look: 0, lookHigh: 0.6, fov: 0.5 },
  { angle: 0.05, far: 2.6, high: 0.75, front: 0.1, look: 0, lookHigh: 0.6, fov: 0.5 },
  { angle: 0.02, far: 2.6, high: 1.6, front: 0.5, look: 0.05, lookHigh: 0.75, fov: 0.46 },
  { angle: 0.04, far: 3, high: 1.25, front: 0.4, look: 0.55, lookHigh: 0.75, fov: 0.32 },
  { angle: 0.05, far: 4.4, high: 1.05, front: 0.2, look: 0.65, lookHigh: 0.7, fov: 0.23 },
  { angle: 0.06, far: 4.4, high: 1.05, front: 0.6, look: 0.5, lookHigh: 0.75, fov: 0.5 },
  { angle: 0.04, far: 5.5, high: 2, front: 0.5, look: 0.5, lookHigh: 0.8, fov: 0.7 },
];
const FIRST = -10.1;
const EVERY = 3.2;

/** A curve over the stations that has no corner in its speed or in its push. */
function along(seconds: number, key: keyof Station): number {
  const place = Math.max((seconds - FIRST) / EVERY, 0);
  const first = Math.floor(place);
  const t = place - first;
  const at = (k: number) => STATIONS[Math.min(Math.max(first + k, 0), STATIONS.length - 1)][key];
  return ((1 - t) ** 3 * at(-1) + (3 * t ** 3 - 6 * t * t + 4) * at(0) + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * at(1) + t ** 3 * at(2)) / 6;
}

/** The camera has no muscles: when the lion pounces it starts too, but it gets its speed slowly. This is the middle of the chase for it, as `s` is in Chase. */
const middleAt = (seconds: number): number => launch(seconds - POUNCE, CATCHES - POUNCE, [CREEP[CREEP.length - 1][1] + BEHIND, 0], { end: [CATCHES * SPEED, SPEED], rise: 3.7 });
/** From here on the camera is the car of the chase. */
const CATCHES = BEGIN + 2.5;
/** Metres from the lion to the middle of the chase. */
const BEHIND = 3.44;

/** With each beat of the heart the lens goes in by this part of the picture. */
const PUSH = 0.075;

const target: [number, number, number] = [0, 0, 0];
const hang = (from: number, to: number, x: number): number => { const t = Math.min(Math.max((x - from) / (to - from), 0), 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/** The ground below the camera as a mean of some metres: it flies after the lion, and must not feel each bump. */
function evenGround(land: Ground, x: number, s: number): number {
  let sum = 0;
  let all = 0;
  for (let k = -4; k <= 4; k++) {
    const weight = Math.cos((k / 5) * (Math.PI / 2)) ** 2;
    sum += land.height(x, s + k * 0.7) * weight;
    all += weight;
  }
  return sum / all;
}
interface Ground { height: (x: number, s: number) => number }

/** Goes from the camera of the entrance into the car. `camera` stands where the car has it already. */
export function entranceCamera(camera: Camera, { s: middle, seconds, lion, gazelle, land }: { s: number; seconds: number; lion: Runner; gazelle: Runner; land: Ground }): void {
  const car = hang(CHARGE, CATCHES, seconds);
  if (car >= 1) return;
  // The car has the same soft start.
  if (seconds > POUNCE) camera.position[2] -= middleAt(seconds) - middle;
  const [angle, far] = [along(seconds, 'angle') * Math.PI * 2, along(seconds, 'far')];
  const front = along(seconds, 'front');
  const [ahead, side] = [Math.cos(lion.yaw), Math.sin(lion.yaw)];
  // The camera does not leap with the lion: the lion leaps through the picture, and the camera comes after it.
  const own = seconds < POUNCE ? lion.s : middleAt(seconds) - BEHIND;
  const [x, s] = [lion.wayAt(own) + ahead * front, own + side * front];
  // It goes the same way between the trunks as the lion did.
  const behind = s - Math.cos(angle) * far;
  const place = [lion.wayAt(behind) + Math.sin(angle) * far, 0, behind];
  place[1] = evenGround(land, place[0], place[2]) + along(seconds, 'high');
  const look = along(seconds, 'look');
  target[0] = mix(x, gazelle.x, look);
  target[1] = mix(land.height(x, s), gazelle.y, look) + along(seconds, 'lookHigh');
  target[2] = -mix(s, gazelle.s, look);
  const [carYaw, carPitch] = [camera.yaw, camera.pitch];
  camera.position[0] = mix(place[0], camera.position[0], car);
  camera.position[1] = mix(place[1], camera.position[1], car);
  camera.position[2] = mix(-place[2], camera.position[2], car);
  camera.lookAt(target);
  camera.yaw += Math.atan2(Math.sin(carYaw - camera.yaw), Math.cos(carYaw - camera.yaw)) * car;
  camera.pitch = mix(camera.pitch, carPitch, car);
  camera.roll *= car;
  // An upright phone sees as much to the sides as a square picture.
  const fov = 2 * Math.atan((Math.tan(along(seconds, 'fov') / 2) * (1 - PUSH * tunnelAt(seconds))) / Math.min(camera.aspect, 1));
  camera.fov = mix(fov, camera.fov, car);
}
