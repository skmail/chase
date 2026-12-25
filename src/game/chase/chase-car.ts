import type { Camera, Vec3 } from '../../engine/camera/camera.ts';
import { obstacleOf } from '../world/obstacles.ts';
import { LEGS, LION } from './build.ts';
import type { Chase } from './chase.ts';
import { SPEED } from './story.ts';

/** A place of the car behind the chase. `angle` in turns: 0 is right behind the lion, 0.25 would be level with it on the right, and below 0 is the left side. */
interface Station {
  /** Seconds in the round of the drive. */
  at: number;
  angle: number;
  /** Metres to the animal that it is about, and over the ground. */
  far: number;
  high: number;
  /** What it is about, and what it looks at: 0 is the lion, 1 the gazelle. `lookHigh` in metres. */
  about: number;
  look: number;
  lookHigh: number;
}

/** One round of the drive, like somebody who hunts them with a car: it always stays behind, hangs on to the lion, pulls out to one side, draws almost level, and falls back. */
const ROUND = 66;
const STATIONS: readonly Station[] = [
  { at: 0, angle: 0.03, far: 4.4, high: 1.35, about: 0, look: 0.55, lookHigh: 0.8 },
  { at: 7, angle: 0.085, far: 3.3, high: 0.6, about: 0, look: 0.45, lookHigh: 0.8 },
  { at: 15, angle: 0.16, far: 4, high: 0.5, about: 0.25, look: 0.5, lookHigh: 0.72 },
  { at: 23, angle: 0.08, far: 5.8, high: 1.8, about: 0, look: 0.5, lookHigh: 0.75 },
  { at: 30, angle: -0.03, far: 3.2, high: 0.75, about: 0, look: 0.5, lookHigh: 0.85 },
  { at: 38, angle: -0.15, far: 3.9, high: 0.48, about: 0.3, look: 0.5, lookHigh: 0.75 },
  { at: 46, angle: -0.11, far: 6.8, high: 2.3, about: 0.1, look: 0.5, lookHigh: 0.6 },
  { at: 54, angle: -0.05, far: 3.5, high: 0.55, about: 0, look: 0.55, lookHigh: 0.85 },
  { at: 60, angle: 0.01, far: 3.9, high: 1.05, about: 0, look: 0.55, lookHigh: 0.8 },
];
type Number = Exclude<keyof Station, 'at'>;

function valueAt(index: number, key: Number): number {
  return STATIONS[index - Math.floor(index / STATIONS.length) * STATIONS.length][key];
}
function timeAt(index: number): number {
  const round = Math.floor(index / STATIONS.length);
  return STATIONS[index - round * STATIONS.length].at + round * ROUND;
}

/** A curve through all stations without a corner: the car never stops at one. */
function glide(seconds: number, key: Number): number {
  const time = seconds - Math.floor(seconds / ROUND) * ROUND;
  let i = 0;
  while (timeAt(i + 1) <= time) i++;
  const wide = timeAt(i + 1) - timeAt(i);
  const slope = (k: number) => (valueAt(k + 1, key) - valueAt(k - 1, key)) / (timeAt(k + 1) - timeAt(k - 1));
  const t = (time - timeAt(i)) / wide;
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * valueAt(i, key) + (t3 - 2 * t2 + t) * wide * slope(i) + (3 * t2 - 2 * t3) * valueAt(i + 1, key) + (t3 - t2) * wide * slope(i + 1);
}

/** How much of a surge of an animal the camera goes along with. The rest shows as pulling away or falling back. */
const ALONG = 0.92;
/** From the side the camera must see both animals: for each metre of gap it goes back so far, and comes near again when the lion does. */
const WIDE = { from: 0.9, share: 0.85 };
/** Around a cut the camera takes the mean way over so many metres, so that the cut shows and does not swing the picture. */
const CALM = 9;
/** The car jumps over whatever lies across the way. */
const CLEAR = { metres: 10, high: 1.25 };

const target: Vec3 = [0, 0, 0];

/** 0 below 0 and even above it, without a corner. */
const softly = (x: number): number => (x + Math.sqrt(x * x + 0.5)) / 2;

/** The way without the sharp cuts. */
function calmWay({ lion, gazelle }: Chase, s: number): number {
  let sum = 0;
  for (let k = -3; k <= 3; k++) sum += (lion.wayAt(s + (k * CALM) / 3) + gazelle.wayAt(s + (k * CALM) / 3)) * (4 - Math.abs(k));
  return sum / 32;
}

function overObstacle(s: number, high: number): number {
  const near = Math.round((s - 62) / 138);
  const x = (s - obstacleOf(near).s) / CLEAR.metres;
  const share = Math.abs(x) < 1 ? (1 - x * x) ** 2 : 0;
  return high + Math.max(CLEAR.high - high, 0) * share;
}

/** The line of the drive: one take that never ends and never cuts, a pure function of the chase. */
export function drive(camera: Camera, chase: Chase): void {
  const { seconds, lion, gazelle, s, land } = chase;
  const about = glide(seconds, 'about');
  const look = glide(seconds, 'look');
  const angle = glide(seconds, 'angle') * Math.PI * 2;
  const far = glide(seconds, 'far') + softly(chase.gap - WIDE.from) * WIDE.share * Math.sin(angle) ** 2;
  const middle = s + (lion.s + (gazelle.s - lion.s) * about - s) * ALONG;
  const own = middle - Math.cos(angle) * far;
  const x = calmWay(chase, own) + Math.sin(angle) * far;
  camera.position[0] = x;
  camera.position[1] = land.height(x, own) + overObstacle(own, glide(seconds, 'high'));
  camera.position[2] = -own;
  target[0] = lion.x + (gazelle.x - lion.x) * look;
  target[1] = lion.y + (gazelle.y - lion.y) * look + glide(seconds, 'lookHigh');
  target[2] = -(lion.s + (gazelle.s - lion.s) * look);
  camera.lookAt(target);
}

/** Bumps of the ground under the wheels: metres of the way for one wave, and how high it lifts the car. Fine ones come from the motor. */
const BUMPS = [[5.3, 0.02], [2.35, 0.011], [0.93, 0.003]] as const;
/** A paw of the lion that lands is a blow in the ground: radians at one metre, its fall in a second, and its swing. */
const BLOW = { most: 0.011, fall: 15, swing: 62 };

/** Height of the bumps at a wheel. Rough and smooth pieces of ground come after each other. */
function bumpAt(s: number, side: number): number {
  let sum = 0;
  for (const [k, [long, high]] of BUMPS.entries()) sum += Math.sin((s / long) * Math.PI * 2 + side * (1.3 + k * 2.1)) * high;
  return sum * (0.75 + 0.45 * Math.sin(s / 23) * Math.sin(s / 61 + 1));
}

/** The blows of the paws, as a swing that dies away. */
function blowOf({ lion }: Chase, position: Vec3): number {
  let sum = 0;
  for (const leg of LEGS) {
    const { x, y, s } = lion.feet[leg];
    const since = lion.phase - LION.beats[leg] + LION.stance / LION.stride;
    const time = (since - Math.floor(since)) * (LION.stride / SPEED);
    const far = Math.hypot(position[0] - x, position[1] - y, position[2] + s);
    sum += Math.exp(-time * BLOW.fall) * Math.sin(time * BLOW.swing) * (BLOW.most / Math.max(far * 0.4, 1));
  }
  return sum;
}

/** Somebody hunts them with a car: the drive, with the ground under the wheels, the motor and the blows of the paws. */
export function chaseCar(camera: Camera, chase: Chase): void {
  drive(camera, chase);
  const { position } = camera;
  const s = -position[2];
  const [left, right, ahead] = [bumpAt(s, 0), bumpAt(s, 1), bumpAt(s + 2.4, 0.5)];
  position[1] += (left + right) / 2;
  // The driver leans into the way with the wheel a little late, so the picture swims after the animals.
  const swim = Math.sin(s / 7.7) * 0.6 + Math.sin(s / 3.1 + 2) * 0.4;
  camera.yaw += swim * 0.011;
  camera.pitch += (ahead - (left + right) / 2) * 0.32 + blowOf(chase, position);
  camera.roll = (left - right) * 0.55 + Math.sin(s / 9.3) * 0.008;
}
