import type { Camera, Vec3 } from '../../engine/camera/camera.ts';
import type { Chase } from './chase.ts';

/** Metres. Behind the lion and over its back, a little to the side of the sun, so that the gazelle is never hidden by it. */
const BEHIND = 5.2;
const ASIDE = 2.3;
const HEIGHT = 1.6;
/** The camera looks at a point between the animals at this height. */
const LOOK_HEIGHT = 0.72;
/** How much of a surge of the lion the camera goes along with. The rest shows as the lion pulling away or falling back. */
const ALONG = 0.6;

const target: Vec3 = [0, 0, 0];

/** One take without a cut. The chase is smooth in time and the camera comes from it alone, so it needs no spring and has no jitter. */
export function follow(camera: Camera, { s, lion, gazelle }: Chase): void {
  const surge = s + (lion.s - s) * ALONG;
  camera.position[0] = ASIDE;
  camera.position[1] = HEIGHT;
  camera.position[2] = -(surge - BEHIND);
  target[1] = LOOK_HEIGHT;
  target[2] = -(lion.s + (gazelle.s - lion.s) * 0.5);
  camera.lookAt(target);
}
