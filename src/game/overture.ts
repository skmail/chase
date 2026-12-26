import type { Camera, Vec3 } from '../engine/camera/camera.ts';
import { smooth } from './world/noise.ts';
import type { Land } from './chase/runner.ts';

/**
 * On a first visit the forest stands long before the fur of the lion is painted. Until then one sees the glade where the film will begin: the herd grazes, the
 * crows peck, and nobody knows yet of the lion, which is behind the camera.
 */
/** The clock of the chase in the overture is long before the film, when all animals are calm. */
export const OVERTURE = -600;
/** The light and the lens are those of this second of the film. */
export const LIGHT_OF = 0.2;
/** The camera glides over the grass towards the herd, slower and slower, and never comes to a stop: metres of the way, metres to the side, and metres over the ground. */
const GLIDE = { from: 66.5, long: 7, half: 45, side: 2.1, drifts: 1.1, high: 1.5, rises: 0.5 } as const;
/** What it looks at: the gazelle in the middle of the herd. */
const LOOKS = { s: 82.5, d: -0.4, high: 0.85, fov: 0.62 } as const;

const target: Vec3 = [0, 0, 0];

/** `passed`: seconds since the overture began. */
export function overtureCamera(camera: Camera, passed: number, { wayX, height }: Land): void {
  const gone = passed / (passed + GLIDE.half);
  const s = GLIDE.from + GLIDE.long * gone;
  const x = wayX(s) + GLIDE.side - GLIDE.drifts * 2 * gone;
  // Slow as a breath, and with no beat that one could count.
  const breath = Math.sin(passed * 0.31) * 0.035 + Math.sin(passed * 0.19 + 1) * 0.045;
  camera.position[0] = x;
  camera.position[1] = height(x, s) + GLIDE.high + GLIDE.rises * smooth(0, 1, gone) + breath;
  camera.position[2] = -s;
  target[0] = wayX(LOOKS.s) + LOOKS.d;
  target[1] = height(target[0], LOOKS.s) + LOOKS.high;
  target[2] = -LOOKS.s;
  camera.lookAt(target);
  camera.fov = 2 * Math.atan(Math.tan(LOOKS.fov / 2) / Math.min(camera.aspect, 1));
  camera.roll = 0;
}
