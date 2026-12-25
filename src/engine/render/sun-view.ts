import { CASCADES } from './drawing.ts';
import type { Camera } from '../camera/camera.ts';

/** Metres from the camera to the end of each shadow picture. */
export const REACH = [13, 46, 190] as const;
/** Points along one side of a shadow picture. */
export const SHADOW_SIZE = 2048;
/** Metres towards the sun in which a thing still casts its shadow into the picture. */
const TOWARDS = 160;

/** The sun as a camera for each cascade: matrices from metres relative to the camera. The numbers are made once and changed in place. */
export class SunView {
  /** For each cascade a matrix with 16 numbers, column by column. */
  readonly matrices = new Float32Array(CASCADES * 16);

  /** `toSun` points to the sun. */
  aim(camera: Camera, toSun: ArrayLike<number>): void {
    const [x, y, z] = [toSun[0], toSun[1], toSun[2]];
    // Two directions across the light: `right` is level.
    const flat = Math.hypot(x, z);
    const [rx, rz] = [-z / flat, x / flat];
    const [ux, uy, uz] = [-rz * y, flat, rx * y];
    const cp = Math.cos(camera.pitch);
    const [fx, fy, fz] = [-Math.sin(camera.yaw) * cp, Math.sin(camera.pitch), -Math.cos(camera.yaw) * cp];
    const [px, py, pz] = camera.position;
    for (let c = 0; c < CASCADES; c++) {
      // A ball around the part of the view: its size does not change when the camera turns, so the points of the shadow stay in place.
      const radius = REACH[c] * 0.78;
      const ahead = REACH[c] * 0.55;
      const step = (radius * 2) / SHADOW_SIZE;
      // The middle goes in whole points of the picture through the world. 64-bit numbers: exact, however far the chase is.
      const [wx, wy, wz] = [px + fx * ahead, py + fy * ahead, pz + fz * ahead];
      const [a, b] = [wx * rx + wz * rz, wx * ux + wy * uy + wz * uz];
      const right = fx * ahead * rx + fz * ahead * rz - (a - Math.floor(a / step) * step);
      const up = fx * ahead * ux + fy * ahead * uy + fz * ahead * uz - (b - Math.floor(b / step) * step);
      const deep = fx * ahead * x + fy * ahead * y + fz * ahead * z;
      const long = radius + TOWARDS + radius;
      const o = c * 16;
      const m = this.matrices;
      m[o] = rx / radius; m[o + 4] = 0; m[o + 8] = rz / radius; m[o + 12] = -right / radius;
      m[o + 1] = ux / radius; m[o + 5] = uy / radius; m[o + 9] = uz / radius; m[o + 13] = -up / radius;
      m[o + 2] = -x / long; m[o + 6] = -y / long; m[o + 10] = -z / long; m[o + 14] = (deep + radius + TOWARDS) / long;
      m[o + 3] = 0; m[o + 7] = 0; m[o + 11] = 0; m[o + 15] = 1;
    }
  }
}
