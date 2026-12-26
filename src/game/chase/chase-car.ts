import type { Camera, Vec3 } from '../../engine/camera/camera.ts';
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
/** There it also looks higher, over them to the hills: the grass must not fill the whole picture. */
const AHEAD_UP = 0.75;
/** In the twilight it looks up to the moon over the lake. */
const MOON_UP = 0.85;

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

/** Metres from the middle of the lion back to its hind paws, the part of half the picture in which they stay, and how softly the picture gives way, in radians. */
const PAWS = 1.6;
const FRAME = 0.84;
const GIVES = 0.04;
/** The whole lion stays in the picture, down to its paws: the camera looks down more when they come near the lower edge. */
function keepIn(camera: Camera, ground: number, s: number): void {
  const [, y, z] = camera.position;
  const highest = Math.atan(Math.tan(camera.fov / 2) * FRAME) - Math.atan2(y - ground, s + z);
  const over = camera.pitch - highest;
  camera.pitch -= (over + Math.sqrt(over * over + GIVES * GIVES)) / 2;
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
  const { seconds, lion, seen: lead, gazelle, s, land } = chase;
  const about = glide(seconds, 'about');
  const look = glide(seconds, 'look');
  const [, golden, , , night] = sharesAt(s, shares);
  const angle = glide(seconds, 'angle') * mix(1, TIGHT, golden) * mix(1, LED, chase.hand.leads) * Math.PI * 2;
  const climbed = calm((at) => lion.raised(at), lead, CLIMB.calm);
  const relay = relayView(lead);
  const wide = Math.abs(relay);
  const far = glide(seconds, 'far') + chase.hand.leads * LED_FAR + wide * RELAY.far + golden * ROOM + climbed * CLIMB.far;
  const middle = s + (lead + (gazelle.s - lead) * about - s) * ALONG;
  const own = middle - Math.cos(angle) * far;
  const ofLion = (at: number) => lion.lineAt(at) + chase.hand.beside(at) * HANDS;
  const between = (at: number) => mix(ofLion(at), gazelle.lineAt(at), 0.5);
  const x = calm(between, own, CALM.drive) + Math.sin(angle) * far;
  camera.position[0] = x;
  camera.position[1] = calmGround(chase, own, x - land.wayX(own)) + glide(seconds, 'high') + wide * RELAY.high + overPlants(own) + climbed * CLIMB.up;
  camera.position[2] = -own;
  const seen = lead + (gazelle.s - lead) * look;
  const follow = (at: number) => mix(ofLion(at), gazelle.lineAt(at), look);
  target[0] = calm(follow, seen - CALM.late, CALM.look) + relay * RELAY.aside;
  target[1] = calmGround(chase, seen, 0) + glide(seconds, 'lookHigh') + golden * AHEAD_UP + night * MOON_UP + climbed * CLIMB.look;
  target[2] = -seen;
  camera.lookAt(target);
  camera.fov = glide(seconds, 'fov');
  keepIn(camera, calmGround(chase, lead, 0), lead - PAWS);
  // The car leans a little into a bend of the way.
  camera.roll = calm(between, own + 6, CALM.drive) * 0.002 + calm(between, own - 6, CALM.drive) * 0.002 - calm(between, own, CALM.drive) * 0.004;
}
