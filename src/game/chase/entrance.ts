import type { Camera } from '../../engine/camera/camera.ts';
import { mix, smooth } from '../world/noise.ts';
import type { Build } from './build.ts';
import { BEGIN, CHARGE, START } from './entrance-times.ts';
import { apartAt, SPEED, type Who } from './story.ts';
import type { Runner } from './runner.ts';

/**
 * How the chase begins, in one take: the lion creeps out between the trees, stops with a paw in the air when a head comes up, crouches, and
 * breaks out. The herd scatters, and it follows one of them. All times are seconds of the clock of the chase.
 */
const FLIGHT = 5.25;
/** Where the gazelle grazes, on the way and in the middle of its herd. */
export const GRAZES = 88;
/** Metres of the way: from here on each animal runs, and before it nothing flies up below its feet. */
export const RUNS_FROM: Record<Who, number> = { lion: 67.6, gazelle: GRAZES };
/** Moments at which the lion was so far: it lies in wait, slips from trunk to trunk, looks out behind one, freezes, steals on, and crouches. */
const CREEP = [[START, 52.5], [-17.6, 52.9], [-14, 55.7], [-11, 58.9], [-8.6, 59.6], [-4.6, 63.4], [-1.6, 65.2], [0.4, 65.45], [2.3, 65.5], [3.6, 66.5], [CHARGE, 66.9]] as const;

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

/** Where an animal is before the story runs. */
export function entranceOf(who: Who, seconds: number): number {
  const side = who === 'lion' ? -1 : 1;
  const joins = (at: number) => at * SPEED + side * apartAt(at * SPEED);
  const end = [joins(BEGIN), (joins(BEGIN + 0.01) - joins(BEGIN - 0.01)) / 0.02] as const;
  if (who === 'lion') return seconds < CHARGE ? creep(seconds) : burst(seconds - CHARGE, BEGIN - CHARGE, [CREEP[CREEP.length - 1][1], 0.1], end);
  return seconds < FLIGHT ? GRAZES : burst(seconds - FLIGHT, BEGIN - FLIGHT, [GRAZES, 0], end);
}

/** How much it still creeps, 0 to 1. */
export const creepingAt = (seconds: number): number => smooth(CHARGE + 0.5, CHARGE - 0.1, seconds);
/** What the gazelle does: how much it stands, and how much of that it looks up. */
export const standingAt = (seconds: number): number => smooth(FLIGHT + 0.32, FLIGHT, seconds);
export const looksUpAt = (seconds: number): number => smooth(-1.9, -1.3, seconds) * smooth(1.9, 1.2, seconds) + smooth(3.7, 4.2, seconds);
/** Only the lion is sharp at first. Then the focus goes over to the herd. */
/** The iris of the lens is wide open in the shade of the wood, and closes when it turns to the light. */
export const irisAt = (seconds: number): number => 1 + 0.9 * smooth(-9.5, -13.5, seconds) + 0.35 * smooth(-7.5, -9.5, seconds);
export const focusAt = (seconds: number): number => smooth(-5, -1.5, seconds);

/** A walk so low that the shoulder blades stand over the back. The numbers are of the same kind as those of LION. */
export function stalkOf(lion: Build): Build {
  return {
    ...lion, stride: 1.5, stance: { front: 0.48, hind: 0.48 }, snatch: 0.2,
    beats: { leftHind: 0, leftFront: 0.22, rightHind: 0.5, rightFront: 0.72 },
    lift: { front: 0.13, hind: 0.09 }, lead: { front: 0.12, hind: 0.12 }, curl: { front: 0.95, hind: 0.6 }, rollOff: 0.5,
    low: 0.25, bob: 0.008, rock: 0.015, coil: 0.03, stretch: 0,
    blade: { slide: 0.1, rise: 0.085 }, neck: { low: -0.5, head: 0.2 }, tail: { lift: 0.62, wave: 0.03, curve: 0.05 }, lean: 0, skid: 0,
  };
}

interface Station { angle: number; far: number; high: number; front: number; look: number; lookHigh: number; fov: number }
/**
 * Every 3.2 seconds from START on: the still face between the trunks, then along its side while trunks go through the picture, over its
 * shoulder to the herd, and behind it when it breaks out. `angle` in turns around the point `front` metres ahead of its middle: 0.5 is before its face.
 */
const STATIONS: readonly Station[] = [
  { angle: 0.45, far: 1.75, high: 0.72, front: 1.1, look: 0, lookHigh: 0.8, fov: 0.4 },
  { angle: 0.41, far: 1.45, high: 0.76, front: 1.1, look: 0, lookHigh: 0.8, fov: 0.38 },
  { angle: 0.38, far: 2.1, high: 0.74, front: 1, look: 0, lookHigh: 0.76, fov: 0.44 },
  { angle: 0.3, far: 3.4, high: 0.85, front: 0.8, look: 0, lookHigh: 0.7, fov: 0.48 },
  { angle: 0.33, far: 2.9, high: 0.85, front: 1, look: 0, lookHigh: 0.74, fov: 0.42 },
  { angle: 0.18, far: 3.5, high: 1.05, front: 0.6, look: 0.12, lookHigh: 0.72, fov: 0.44 },
  { angle: 0.06, far: 3.2, high: 1.33, front: 0.5, look: 0.85, lookHigh: 0.8, fov: 0.29 },
  { angle: 0.045, far: 3.1, high: 1.4, front: 0.5, look: 0.92, lookHigh: 0.75, fov: 0.27 },
  { angle: 0.03, far: 3.6, high: 1.7, front: 0.5, look: 0.7, lookHigh: 0.75, fov: 0.48 },
  { angle: 0.03, far: 5, high: 2.2, front: 0.5, look: 0.5, lookHigh: 0.8, fov: 0.7 },
];
const EVERY = 3.2;
export const LENS = 0.7;

/** A curve over the stations that has no corner in its speed or in its push. */
function along(seconds: number, key: keyof Station): number {
  const place = Math.max((seconds - START) / EVERY, 0);
  const first = Math.floor(place);
  const t = place - first;
  const at = (k: number) => STATIONS[Math.min(Math.max(first + k, 0), STATIONS.length - 1)][key];
  return ((1 - t) ** 3 * at(-1) + (3 * t ** 3 - 6 * t * t + 4) * at(0) + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * at(1) + t ** 3 * at(2)) / 6;
}

const target: [number, number, number] = [0, 0, 0];
const hang = (from: number, to: number, x: number): number => { const t = Math.min(Math.max((x - from) / (to - from), 0), 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Goes from the camera of the entrance into the car. `camera` stands where the car has it already. */
export function entranceCamera(camera: Camera, { seconds, lion, gazelle, land }: { seconds: number; lion: Runner; gazelle: Runner; land: { height: (x: number, s: number) => number } }): void {
  const car = hang(CHARGE - 0.6, BEGIN + 1.4, seconds);
  camera.fov = LENS;
  if (car >= 1) return;
  const [angle, far] = [along(seconds, 'angle') * Math.PI * 2, along(seconds, 'far')];
  const front = along(seconds, 'front');
  const [ahead, side] = [Math.cos(lion.yaw), Math.sin(lion.yaw)];
  const [x, s] = [lion.x + ahead * front, lion.s + side * front];
  const place = [x + Math.sin(angle) * far, 0, s - Math.cos(angle) * far];
  place[1] = land.height(place[0], place[2]) + along(seconds, 'high');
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
  camera.fov = mix(along(seconds, 'fov'), LENS, car);
}
