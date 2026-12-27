/** Metres. Nothing comes closer to the camera. */
const NEAR = 0.05;
/** Metres after which `eye` starts again, so that 32-bit numbers stay fine in an endless world. A pattern that uses it must repeat within this length. */
export const WRAP = 1024;
/** Numbers of the uniform `View`: eight vec4, then the matrix of each shadow picture. */
export const VIEW_FLOATS = 32 + 48;

/** The film begins before second 0: the clock of wind and waves must not start again there. */
const EARLY = 16;
const wrapped = (metres: number): number => metres - Math.floor(metres / WRAP) * WRAP;

export type Vec3 = [x: number, y: number, z: number];

/**
 * Metres, y up, yaw 0 looks along -z. The position stays on the CPU in 64-bit numbers. The GPU only gets positions relative to it, so
 * an endless world has the same precision everywhere.
 */
export class Camera {
  readonly position: Vec3 = [0, 0, 0];
  yaw = 0;
  pitch = 0;
  /** To the right side. */
  roll = 0;
  /** Vertical field of view in radians. */
  fov = 0.7;
  /** Width of the picture for each height. */
  aspect = 16 / 9;

  lookAt([x, y, z]: Vec3): void {
    const dx = x - this.position[0];
    const dy = y - this.position[1];
    const dz = z - this.position[2];
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  /** The first part of the uniform `View` of the shaders, see frame.wgsl.ts. */
  writeView(out: Float32Array, aspect: number, seconds: number): void {
    const tall = Math.tan(this.fov / 2);
    const wide = tall * aspect;
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    const sp = Math.sin(this.pitch);
    const cp = Math.cos(this.pitch);
    const [sr, cr] = [Math.sin(this.roll), Math.cos(this.roll)];
    // Right and up of the picture, turned by the roll.
    const [rx, ry, rz] = [cy * cr - sy * sp * sr, -cp * sr, -sy * cr - cy * sp * sr];
    const [ux, uy, uz] = [sy * sp * cr + cy * sr, cp * cr, cy * sp * cr - sy * sr];
    out[0] = rx * wide;
    out[1] = ry * wide;
    out[2] = rz * wide;
    out[4] = ux * tall;
    out[5] = uy * tall;
    out[6] = uz * tall;
    out[8] = -sy * cp;
    out[9] = sp;
    out[10] = -cy * cp;
    // Columns of the projection. The far plane is endless, and depth goes from 1 to 0: 32-bit numbers are then equally fine near and far.
    out[12] = rx / wide;
    out[13] = ux / tall;
    out[14] = 0;
    out[15] = out[8];
    out[16] = ry / wide;
    out[17] = uy / tall;
    out[18] = 0;
    out[19] = out[9];
    out[20] = rz / wide;
    out[21] = uz / tall;
    out[22] = 0;
    out[23] = out[10];
    out[24] = 0;
    out[25] = 0;
    out[26] = NEAR;
    out[27] = 0;
    out[28] = wrapped(this.position[0]);
    out[29] = this.position[1];
    out[30] = wrapped(this.position[2]);
    out[31] = wrapped(seconds + EARLY);
  }
}
