/** Three angles after each other as one turn. */
export type EulerOrder = "XYZ" | "YXZ" | "ZXY" | "ZYX" | "YZX" | "XZY";
export interface Angles {
  x: number;
  y: number;
  z: number;
  order: EulerOrder;
}
export interface Turn {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** How the signs of the products differ between the orders. */
const SIGNS: Record<EulerOrder, readonly [number, number, number, number]> = {
  XYZ: [1, -1, 1, -1], YXZ: [1, -1, -1, 1], ZXY: [-1, 1, 1, -1], ZYX: [-1, 1, -1, 1], YZX: [1, 1, -1, -1], XZY: [-1, -1, 1, 1],
};

export function turnOf({ x, y, z, order }: Angles): Turn {
  const [c1, c2, c3] = [Math.cos(x / 2), Math.cos(y / 2), Math.cos(z / 2)];
  const [s1, s2, s3] = [Math.sin(x / 2), Math.sin(y / 2), Math.sin(z / 2)];
  const [a, b, c, d] = SIGNS[order];
  return { x: s1 * c2 * c3 + a * (c1 * s2 * s3), y: c1 * s2 * c3 + b * (s1 * c2 * s3), z: c1 * c2 * s3 + c * (s1 * s2 * c3), w: c1 * c2 * c3 + d * (s1 * s2 * s3) };
}
