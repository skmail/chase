import type { Camera, Vec3 } from '../../engine/camera/camera.ts';
import { sharesAt, type Shares } from '../world/worlds.ts';
import { mix } from '../world/noise.ts';
import type { Chase } from './chase.ts';

/** A place of the car behind the chase. `angle` in turns: 0 is right behind the lion, 0.25 would be level with it on the right, and below 0 is the left side. */
interface Station {
  /** Seconds in the round of the drive. */
  at: number;
  angle: number;
  /** Metres to the animal that it is about, and over the ground: always over the tops of the grass. */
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
  { at: 0, angle: 0.03, far: 5.2, high: 2.35, about: 0, look: 0.55, lookHigh: 0.8 },
  { at: 7, angle: 0.085, far: 4.3, high: 2.0, about: 0, look: 0.45, lookHigh: 0.8 },
  { at: 15, angle: 0.16, far: 4.7, high: 1.9, about: 0.25, look: 0.5, lookHigh: 0.72 },
  { at: 23, angle: 0.08, far: 6.6, high: 2.9, about: 0, look: 0.5, lookHigh: 0.75 },
  { at: 30, angle: -0.03, far: 4.2, high: 2.1, about: 0, look: 0.5, lookHigh: 0.85 },
  { at: 38, angle: -0.15, far: 4.6, high: 1.9, about: 0.3, look: 0.5, lookHigh: 0.75 },
  { at: 46, angle: -0.11, far: 7.6, high: 3.6, about: 0.1, look: 0.5, lookHigh: 0.6 },
  { at: 54, angle: -0.05, far: 4.4, high: 2.0, about: 0, look: 0.55, lookHigh: 0.85 },
  { at: 60, angle: 0.01, far: 4.8, high: 2.2, about: 0, look: 0.55, lookHigh: 0.8 },
];
type Number = Exclude<keyof Station, 'at'>;

function valueAt(index: number, key: Number): number {
  return STATIONS[index - Math.floor(index / STATIONS.length) * STATIONS.length][key];
}
function timeAt(index: number): number {
  const round = Math.floor(index / STATIONS.length);
  return STATIONS[index - round * STATIONS.length].at + round * ROUND;
}

/** The part of the time that the car holds a place before it goes to the next one. */
const HOLD = 0.28;

/** The value at a moment. Each move eases out of one place and into the next: speed and push both begin and end at nothing. */
function glide(seconds: number, key: Number): number {
  const time = seconds - Math.floor(seconds / ROUND) * ROUND;
  let i = 0;
  while (timeAt(i + 1) <= time) i++;
  const t = Math.max(((time - timeAt(i)) / (timeAt(i + 1) - timeAt(i)) - HOLD) / (1 - HOLD), 0);
  const eased = t * t * t * (t * (t * 6 - 15) + 10);
  return valueAt(i, key) + (valueAt(i + 1, key) - valueAt(i, key)) * eased;
}

/** How far the picture is turned away from the way, as a slope to the right: a large form of the land lies where the camera looks. */
export function lookAside(seconds: number, golden: number): number {
  const angle = glide(seconds, 'angle') * mix(1, TIGHT, golden) * Math.PI * 2;
  const far = glide(seconds, 'far');
  return (-Math.sin(angle) * far) / (Math.cos(angle) * far + 3);
}

/** How much of a surge of an animal the camera goes along with. The rest shows as pulling away or falling back. */
const ALONG = 0.92;
/** From the side the camera must see both animals: for each metre of gap it goes back so far, and comes near again when the lion does. */
const WIDE = { from: 0.9, share: 0.85 };
/** Metres that it is higher where the plants are high, so that it always looks over them and never goes through them. */
const OVER = { grassland: 0.95, marsh: 0.6 };
/** In the high golden grass it stays close behind them: from the side the stalks cover the legs. This is the share of each angle that is left. */
const TIGHT = 0.35;
/** There it also looks higher, over them to the hills: the grass must not fill the whole picture. */
const AHEAD_UP = 0.75;

/**
 * The camera follows a calm line and not the animals themselves: the mean of so many metres around a place. The picture turns so many metres
 * late, so an animal that cuts first moves in the picture, and then the camera comes after it.
 */
const CALM = { drive: 10, look: 7, late: 1.8 };
const TAPS = 6;

/** When the lion climbs on a rock, the camera goes up with it, looks higher and gives it room: so much for each metre. */
const CLIMB = { up: 0.55, look: 0.6, far: 0.35, calm: 13 };

const target: Vec3 = [0, 0, 0];
const shares: Shares = [0, 0, 0, 0, 0];

/** 0 below 0 and even above it, without a corner. */
const softly = (x: number): number => (x + Math.sqrt(x * x + 0.5)) / 2;

/** The mean of a line around a place, with the most weight in its middle, so that nothing sharp is left. */
function calm(line: (s: number) => number, s: number, reach: number): number {
  let sum = 0;
  let all = 0;
  for (let k = -TAPS; k <= TAPS; k++) {
    const weight = Math.cos((k / (TAPS + 1)) * (Math.PI / 2)) ** 2;
    sum += line(s + (k / TAPS) * reach) * weight;
    all += weight;
  }
  return sum / all;
}

/** Metres between two points of the ground that the car knows. */
const KNOT = 7;

/** The ground without its bumps, so many metres beside the way: a smooth curve over points that lie still. Points that move along would bring in each corner of the land. */
function calmGround({ land }: Chase, s: number, beside: number): number {
  const first = Math.floor(s / KNOT);
  const t = s / KNOT - first;
  const at = (k: number) => {
    const row = (first + k) * KNOT;
    const x = land.wayX(row) + beside;
    // It stands on a width, like wheels: on one point it would feel each column of the land when it goes to the side.
    return (land.height(x - 1.2, row) + 2 * land.height(x - 0.6, row) + 3 * land.height(x, row) + 2 * land.height(x + 0.6, row) + land.height(x + 1.2, row)) / 9;
  };
  const r = 1 - t;
  return (r * r * r * at(-1) + (3 * t * t * t - 6 * t * t + 4) * at(0) + (3 * r * r * r - 6 * r * r + 4) * at(1) + t * t * t * at(2)) / 6;
}

function overPlants(s: number): number {
  const [, grassland, , marsh] = sharesAt(s, shares);
  return grassland * OVER.grassland + marsh * OVER.marsh;
}

/** Somebody hunts them with a car, and the camera hangs on a stabiliser: one take that never cuts, never jitters, and is a pure function of the chase. */
export function chaseCar(camera: Camera, chase: Chase): void {
  const { seconds, lion, gazelle, s, land } = chase;
  const about = glide(seconds, 'about');
  const look = glide(seconds, 'look');
  const [, golden] = sharesAt(s, shares);
  const angle = glide(seconds, 'angle') * mix(1, TIGHT, golden) * Math.PI * 2;
  const climbed = calm((at) => lion.raised(at), lion.s, CLIMB.calm);
  const far = glide(seconds, 'far') + softly(chase.gap - WIDE.from) * WIDE.share * Math.sin(angle) ** 2 + climbed * CLIMB.far;
  const middle = s + (lion.s + (gazelle.s - lion.s) * about - s) * ALONG;
  const own = middle - Math.cos(angle) * far;
  const between = (at: number) => lion.wayAt(at) + (gazelle.wayAt(at) - lion.wayAt(at)) * 0.5;
  const x = calm(between, own, CALM.drive) + Math.sin(angle) * far;
  camera.position[0] = x;
  camera.position[1] = calmGround(chase, own, x - land.wayX(own)) + glide(seconds, 'high') + overPlants(own) + climbed * CLIMB.up;
  camera.position[2] = -own;
  const seen = lion.s + (gazelle.s - lion.s) * look;
  const follow = (at: number) => lion.wayAt(at) + (gazelle.wayAt(at) - lion.wayAt(at)) * look;
  target[0] = calm(follow, seen - CALM.late, CALM.look);
  target[1] = calmGround(chase, seen, 0) + glide(seconds, 'lookHigh') + golden * AHEAD_UP + climbed * CLIMB.look;
  target[2] = -seen;
  camera.lookAt(target);
  // The car leans a little into a bend of the way.
  camera.roll = calm(between, own + 6, CALM.drive) * 0.002 + calm(between, own - 6, CALM.drive) * 0.002 - calm(between, own, CALM.drive) * 0.004;
}
