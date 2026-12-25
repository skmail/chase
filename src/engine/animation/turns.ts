/** Quaternions (x y z w) and places as plain numbers in long lists: these run for each bone in each frame, and nothing is made. */
export type Numbers = ArrayLike<number>;

/** The answer of the functions below, until the next one of them runs. */
export const made = new Float64Array(4);

/** Copies the answer into a list: 4 numbers for a turn, 3 for a place. */
export function keep(out: Float64Array, o: number, count: 3 | 4): void {
  for (let k = 0; k < count; k++) out[o + k] = made[k];
}

/** a, then b inside it. `side` is -1 for the turn back from a. */
export function multiply(a: Numbers, i: number, b: Numbers, j: number, side = 1): void {
  const ax = a[i] * side, ay = a[i + 1] * side, az = a[i + 2] * side, aw = a[i + 3];
  const bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  made[0] = aw * bx + ax * bw + ay * bz - az * by;
  made[1] = aw * by - ax * bz + ay * bw + az * bx;
  made[2] = aw * bz + ax * by - ay * bx + az * bw;
  made[3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** v, turned by q. `side` is -1 for the turn back. */
export function turn(q: Numbers, i: number, v: Numbers, j: number, side = 1): void {
  const x = q[i] * side, y = q[i + 1] * side, z = q[i + 2] * side, w = q[i + 3];
  const a = v[j], b = v[j + 1], c = v[j + 2];
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  made[0] = a + w * tx + y * tz - z * ty;
  made[1] = b + w * ty + z * tx - x * tz;
  made[2] = c + w * tz + x * ty - y * tx;
}

/** yaw around y (positive to the left), roll around x, which is ahead (positive to the right), pitch around z (positive with the nose up): in this order. */
export function setAngles(out: Float64Array, o: number, yaw: number, roll: number, pitch: number): void {
  const sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2);
  const sx = Math.sin(roll / 2), cx = Math.cos(roll / 2);
  const sz = Math.sin(pitch / 2), cz = Math.cos(pitch / 2);
  const x = cy * sx, y = sy * cx, z = -sy * sx, w = cy * cx;
  out[o] = x * cz + y * sz;
  out[o + 1] = y * cz - x * sz;
  out[o + 2] = w * sz + z * cz;
  out[o + 3] = w * cz - z * sz;
}
