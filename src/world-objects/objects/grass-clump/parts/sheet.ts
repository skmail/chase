import * as MATHS from "../../../maths/index.ts";
import type { Tint } from "../../../kit/shape.ts";

export interface Corner {
  p: MATHS.Vector3;
  n: MATHS.Vector3;
  uv: readonly [number, number];
  tint: Tint;
}

/** Collects thin parts, such as blades and husks, which come in thousands. */
export class Sheet {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];

  get empty(): boolean {
    return this.position.length === 0;
  }

  triangle(a: Corner, b: Corner, c: Corner): void {
    for (const { p, n, uv, tint } of [a, b, c]) {
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      this.uv.push(uv[0], uv[1]);
      this.color.push(tint[0], tint[1], tint[2]);
    }
  }

  geometry(): MATHS.BufferGeometry {
    const geometry = new MATHS.BufferGeometry();
    for (const [name, values, size] of [["position", this.position, 3], ["normal", this.normal, 3], ["uv", this.uv, 2], ["color", this.color, 3]] as const) {
      geometry.setAttribute(name, new MATHS.Float32BufferAttribute(values, size));
    }
    return geometry;
  }
}

export const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mixTint = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const scaleTint = (a: Tint, by: number): Tint => [a[0] * by, a[1] * by, a[2] * by];
/** A direction from its angle to the vertical and its compass angle. */
export const leaning = (lean: number, compass: number): MATHS.Vector3 =>
  new MATHS.Vector3(Math.sin(lean) * Math.cos(compass), Math.cos(lean), Math.sin(lean) * Math.sin(compass));
