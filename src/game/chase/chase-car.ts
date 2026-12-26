import type { Camera } from '../../engine/camera/camera.ts';
import { sharesAt, type Shares } from '../world/worlds.ts';
import { mix } from '../world/noise.ts';
import type { Chase } from './chase.ts';
import { glide, RELAY, TIGHT } from './drive.ts';
import { relayView } from './relay.ts';

/** How much of a surge of an animal the camera goes along with. The rest shows as pulling away or falling back. */
const ALONG = 0.92;
/** Metres that it stays farther back in the open grass: the hunter and the herds need room there. */
const ROOM = 1.5;
/** Metres that it is higher where the plants are high, so that it always looks over them and never goes through them. */
const OVER = { grassland: 0.95, marsh: 0.6 };
/** There it also looks higher, over them to the hills, and in the twilight up to the moon over the lake: so much is added to `ahead`. */
const HIGHER = { golden: 0.1, night: 0.12 };

/**
 * The camera follows a calm line and not the animals themselves: the mean of so many metres around a place. The picture turns so many metres
 * late, so an animal that cuts first moves in the picture, and then the camera comes after it.
 */
const CALM = { drive: 10, look: 4.5, late: 0.8 };
const TAPS = 6;

/** When the lion climbs on a rock, the camera goes up with it and gives it room: so much for each metre. */
const CLIMB = { up: 0.55, far: 0.35, calm: 13 };

const shares: Shares = [0, 0, 0, 0, 0];

/** The camera goes along with this part of the way that the player takes, so that the lion moves in the picture too. */
const HANDS = 0.6;
/** The part of its angle that stays while somebody plays: from behind, right is right. */
const LED = 0.3;
/** Metres that it goes back then, so that the paws stay in the picture. */
const LED_FAR = 1.1;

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

/** What must be seen of the two: metres from the middle of the lion back to its hind paws, and from the ground up to the horns of the gazelle. */
const PAWS = 1.6;
const HORNS = 1.35;
/** The two fill at most this part of the picture from its middle to its edges, up and to the side. */
const FILLS = { up: 0.56, aside: 0.4 };
/** The least that is seen to each side, in metres for each metre ahead: an upright phone opens the lens for it. */
const LEAST_ASIDE = 0.19;
/** Half of the width of an animal, in metres, and how softly the lens gives way when they need more room. */
const HALF_WIDE = 0.5;
const GIVES = 0.03;

/** One of the two as the camera sees it: metres ahead of the lens, and metres to the side and up from it. */
interface Sight { away: number; aside: number; up: number }

/** The middle between the two is always near the middle of the picture, and the lens opens when they do not fit. */
function frame(camera: Camera, { paws, horns }: { paws: Sight; horns: Sight }, { ahead, least }: { ahead: number; least: number }): void {
  const [left, right] = [Math.atan2(paws.aside, paws.away), Math.atan2(horns.aside, horns.away)];
  const [low, high] = [Math.atan2(paws.up, paws.away), Math.atan2(horns.up, horns.away)];
  const wide = Math.tan(Math.hypot(right - left, GIVES) / 2) + HALF_WIDE / paws.away;
  const needs = softMost(wide / FILLS.aside, least) / camera.aspect;
  const tall = Math.tan(Math.hypot(high - low, GIVES) / 2) / FILLS.up;
  const larger = softMost(softMost(Math.tan(camera.fov / 2), needs), tall);
  camera.fov = 2 * Math.atan(larger);
  camera.yaw = -(left + right) / 2;
  camera.pitch = (low + high) / 2 + Math.atan(larger * ahead);
}
/** The larger one of two, without a corner where they change places. */
const softMost = (a: number, b: number): number => (a + b + Math.hypot(a - b, GIVES)) / 2;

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
  const { seconds, lion, seen: lead, gazelle, s, land } = chase;
  const [, golden, , , night] = sharesAt(s, shares);
  const angle = glide(seconds, 'angle') * mix(1, TIGHT, golden) * mix(1, LED, chase.hand.leads) * Math.PI * 2;
  const climbed = calm((at) => lion.raised(at), lead, CLIMB.calm);
  const wide = Math.abs(relayView(lead));
  // In an upright picture it is nearer, so that the two do not become small.
  const nearer = Math.sqrt(Math.min(Math.max(camera.aspect, 0.55), 1));
  const far = glide(seconds, 'far') * nearer + chase.hand.leads * LED_FAR + wide * RELAY.far + golden * ROOM + climbed * CLIMB.far;
  const middle = s + (lead + (gazelle.s - lead) * glide(seconds, 'about') - s) * ALONG;
  const own = middle - Math.cos(angle) * far;
  const ofLion = (at: number) => lion.lineAt(at) + chase.hand.beside(at) * HANDS;
  const between = (at: number) => mix(ofLion(at), gazelle.lineAt(at), 0.5);
  const x = calm(between, own, CALM.drive) + Math.sin(angle) * far;
  const y = calmGround(chase, own, x - land.wayX(own)) + glide(seconds, 'high') * mix(1, nearer, 0.5) + wide * RELAY.high + overPlants(own) + climbed * CLIMB.up;
  [camera.position[0], camera.position[1], camera.position[2]] = [x, y, -own];
  camera.fov = glide(seconds, 'fov') + wide * RELAY.fov;
  const paws = { away: lead - PAWS - own, aside: calm(ofLion, lead - CALM.late, CALM.look) - x, up: calmGround(chase, lead, 0) - y };
  const horns = { away: gazelle.s - own, aside: calm((at) => gazelle.lineAt(at), gazelle.s - CALM.late, CALM.look) - x, up: calmGround(chase, gazelle.s, 0) + HORNS + calm((at) => gazelle.raised(at), gazelle.s, CLIMB.calm) - y };
  frame(camera, { paws, horns }, { ahead: glide(seconds, 'ahead') + golden * HIGHER.golden + night * HIGHER.night, least: LEAST_ASIDE + wide * RELAY.aside });
  // The car leans a little into a bend of the way.
  camera.roll = calm(between, own + 6, CALM.drive) * 0.002 + calm(between, own - 6, CALM.drive) * 0.002 - calm(between, own, CALM.drive) * 0.004;
}
