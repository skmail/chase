export type Vec3 = [x: number, y: number, z: number];

/**
 * Metres, y up, yaw 0 looks along -z. The position stays on the CPU in 64-bit numbers. The GPU only gets positions relative to it, so
 * an endless world has the same precision everywhere.
 */
export class Camera {
  readonly position: Vec3 = [0, 0, 0];
  yaw = 0;
  pitch = 0;
  /** Vertical field of view in radians. */
  fov = 0.7;

  lookAt([x, y, z]: Vec3): void {
    const dx = x - this.position[0];
    const dy = y - this.position[1];
    const dz = z - this.position[2];
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  /** Three vec4: right and up, scaled to the edge of the picture, and forward. Their sum is the view ray of a pixel. */
  writeRays(out: Float32Array, aspect: number): void {
    const tall = Math.tan(this.fov / 2);
    const wide = tall * aspect;
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    const sp = Math.sin(this.pitch);
    const cp = Math.cos(this.pitch);
    out[0] = cy * wide;
    out[1] = 0;
    out[2] = -sy * wide;
    out[4] = sy * sp * tall;
    out[5] = cp * tall;
    out[6] = cy * sp * tall;
    out[8] = -sy * cp;
    out[9] = sp;
    out[10] = -cy * cp;
  }
}
