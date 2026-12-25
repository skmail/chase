import type { Camera, Vec3 } from '../../engine/camera/camera.ts';
import { obstacleOf } from '../world/obstacles.ts';
import type { Chase } from './chase.ts';

/** A place of the camera around the chase. `angle` in turns: 0 is behind the lion, 0.25 to the right, 0.5 in front of the gazelle. */
interface Station {
  /** Seconds in the round of the crane. */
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

/** One round of the crane. It goes around the chase once and never stops: over the shoulders, low beside them, low in front, high and wide, and back. */
const ROUND = 58;
const STATIONS: readonly Station[] = [
  { at: 0, angle: 0.035, far: 4.4, high: 1.55, about: 0, look: 0.55, lookHigh: 0.8 },
  { at: 7, angle: 0.06, far: 3.5, high: 1.2, about: 0, look: 0.5, lookHigh: 0.85 },
  { at: 13, angle: 0.2, far: 4.1, high: 0.5, about: 0.25, look: 0.42, lookHigh: 0.72 },
  { at: 20, angle: 0.3, far: 3.6, high: 0.42, about: 0.6, look: 0.6, lookHigh: 0.75 },
  { at: 26, angle: 0.44, far: 4.6, high: 0.55, about: 1, look: 0.75, lookHigh: 0.85 },
  { at: 33, angle: 0.55, far: 4.4, high: 0.7, about: 1, look: 0.7, lookHigh: 0.85 },
  { at: 40, angle: 0.7, far: 6.6, high: 1.9, about: 0.5, look: 0.5, lookHigh: 0.7 },
  { at: 47, angle: 0.84, far: 4.4, high: 0.8, about: 0.15, look: 0.4, lookHigh: 0.75 },
  { at: 53, angle: 0.95, far: 4.3, high: 1.3, about: 0, look: 0.5, lookHigh: 0.8 },
];
type Number = Exclude<keyof Station, 'at'>;

/** The value of one round later: only the angle goes on. */
function valueAt(index: number, key: Number): number {
  const count = STATIONS.length;
  const round = Math.floor(index / count);
  return STATIONS[index - round * count][key] + (key === 'angle' ? round : 0);
}
function timeAt(index: number): number {
  const round = Math.floor(index / STATIONS.length);
  return STATIONS[index - round * STATIONS.length].at + round * ROUND;
}

/** A curve through all stations without a corner: the crane never stops and never turns back. */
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
/** It goes over whatever lies across the way. */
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

/** One take that never ends and never cuts. The camera is a pure function of the chase, so it has no spring and no jitter. */
export function crane(camera: Camera, chase: Chase): void {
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
