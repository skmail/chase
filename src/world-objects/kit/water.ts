/**
 * How water looks and moves in the Three.js target. The raw WebGPU shader (`waterPoint` in src/webgpu/shader.ts) and the drawn
 * picture (tools/quick/water.ts) do the same. The corners of such a surface have no tint but three numbers, see `SurfaceSpec.flows`.
 */
import * as MATHS from "../maths/index.ts";
import { float, luminance, mix, normalMap, normalView, positionViewDirection, smoothstep, texture as pictureAt, uniform, uv, vec2, vec3, vertexColor } from "three/tsl";
import type { SurfaceInfo } from "./describe.ts";
import { BENDS, DEEP, HORIZON, RAY, RAYS, SECOND, SHALLOW, SHEEN, ZENITH } from "./flow.ts";

/** Seconds of the flow, for all water together. As long as nobody changes it, water stands still. */
const flowTime = uniform(0);
export function setFlow(seconds: number): void {
  flowTime.value = seconds;
}

/** The two pictures of one water material. They get their pictures again when these become sharp. */
interface Pair {
  color: MATHS.TextureNode;
  relief: MATHS.TextureNode | null;
  info: SurfaceInfo;
}
const pairOf = (material: MATHS.Material) => material.userData.water as Pair | undefined;

const flowing = new WeakMap<MATHS.Object3D, boolean>();
/** Lets the water in an object flow with the clock. true when there is some, so the picture must be drawn again. */
export function stepFlow(content: MATHS.Object3D): boolean {
  let found = flowing.get(content);
  if (found === undefined) {
    found = false;
    content.traverse((node) => {
      if (node instanceof MATHS.Mesh && pairOf(node.material as MATHS.Material)) found = true;
    });
    flowing.set(content, found);
  }
  if (found) setFlow(performance.now() / 1000);
  return found;
}

export function refillWater(material: MATHS.Material, map: MATHS.Texture, relief: MATHS.Texture | null): void {
  const pair = pairOf(material);
  if (!pair) return;
  pair.color.value = map;
  if (pair.relief && relief) pair.relief.value = relief;
}

/** The bright lines on the bed, 0 to 1. `place` counts pictures. See `RAYS`. */
function raysAt(place: MATHS.Node<"vec2">): MATHS.Node<"float"> {
  const wave = ([u, v, speed]: readonly [number, number, number]) => place.dot(vec2(u, v)).mul(Math.PI * 2).add(flowTime.mul(speed));
  const bend = wave(BENDS[0]).sin().add(wave(BENDS[1]).sin()).mul(RAY.bend);
  const sum = wave(RAYS[0]).add(bend).sin().add(wave(RAYS[1]).sub(bend).sin()).add(wave(RAYS[2]).add(bend).sin());
  return sum.abs().div(3).oneMinus().pow(RAY.thin);
}

/** Sets the relief of the material and gives back its colour and how much it hides. null when it is no water. */
export function flowOn(material: MATHS.MeshStandardNodeMaterial | MATHS.MeshToonNodeMaterial | MATHS.MeshBasicNodeMaterial, info: SurfaceInfo): { color: MATHS.Node<"vec3">; opacity: MATHS.Node<"float"> } | null {
  if (!info.flows) return null;
  const { along, across, foam: light } = info.flows;
  const place = uv().div(info.metres);
  const moved = (by: readonly [number, number], scale: number) => place.mul(scale).sub(vec2(by[0] / info.metres, by[1] / info.metres).mul(flowTime).fract());
  const corner = vertexColor();
  const base = uniform(new MATHS.Vector3(...new MATHS.Color(info.color).toArray()));
  let fleck: MATHS.Node<"float"> = float(0.5);
  if (material.map) {
    const relief = "normalMap" in material && material.normalMap ? pictureAt(material.normalMap) : null;
    const pair: Pair = { color: pictureAt(material.map), relief, info };
    material.userData.water = pair;
    fleck = luminance(pair.color.sample(moved(along, 1)).rgb).sub(luminance(base)).div(luminance(base).oneMinus()).clamp(0, 1);
    if (relief) {
      const [near, far] = [relief.sample(moved(along, 1)).xyz.mul(2).sub(1), relief.sample(moved(across, SECOND)).xyz.mul(2).sub(1)];
      material.normalNode = normalMap(vec3(near.xy.add(far.xy), near.z.mul(far.z)).normalize().mul(0.5).add(0.5));
    }
  }
  const foam = smoothstep(corner.b.oneMinus(), corner.b.oneMinus().add(0.5), fleck);
  const hidden = corner.r.oneMinus().clamp(0, 1);
  const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
  const sheen = facing.oneMinus().pow(3).mul(SHEEN).mul(smoothstep(0, 0.25, hidden));
  const sky = mix(vec3(...HORIZON), vec3(...ZENITH), facing);
  // Without a picture the plain colour of the surface is its base, so the grades of a style work on it as on any other.
  const body = base.mul(mix(vec3(...DEEP), vec3(...SHALLOW), corner.g));
  const rays = raysAt(place).mul(RAY.strength).mul(smoothstep(0.02, 0.18, hidden)).mul(corner.r);
  const deep = mix(mix(body, base.mul(0.4).add(0.6), rays), sky, sheen);
  return {
    color: mix(deep, uniform(new MATHS.Vector3(...new MATHS.Color(light).toArray())).mul(fleck.mul(0.2).add(0.8)), foam),
    opacity: hidden.oneMinus().mul(sheen.oneMinus()).mul(rays.oneMinus()).oneMinus().max(foam.mul(0.92)),
  };
}
