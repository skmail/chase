import * as MATHS from "../../../maths/index.ts";

/** Collects triangles as plain numbers, because a tree has a hundred thousand of them. */
export class Mesh {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];

  get empty(): boolean {
    return this.position.length === 0;
  }

  get triangles(): number {
    return this.position.length / 9;
  }

  corner(p: MATHS.Vector3, n: MATHS.Vector3, u: number, v: number, light: number, warm = 1): void {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.color.push(light * warm, light, light / warm);
  }

  geometry(): MATHS.BufferGeometry {
    const geometry = new MATHS.BufferGeometry();
    for (const [name, values, size] of [["position", this.position, 3], ["normal", this.normal, 3], ["uv", this.uv, 2], ["color", this.color, 3]] as const) {
      geometry.setAttribute(name, new MATHS.Float32BufferAttribute(values, size));
    }
    return geometry;
  }
}
