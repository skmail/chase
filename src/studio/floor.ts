import { SCENE_FORMAT } from '../engine/gpu/open-gpu.ts';
import { AIR_WGSL } from '../engine/render/air.wgsl.ts';
import { SCENE_SAMPLES, SOLID, type Drawing } from '../engine/render/drawing.ts';
import { FRAME_WGSL } from '../engine/render/frame.wgsl.ts';

/** Metres from the camera to the edge of the floor: far behind the haze. */
const REACH = 3000;

/** A plain floor without a picture: one cool, dark colour, so that the warm light does not make it yellow, the shadow of the object, and the air that hides where it ends. */
const CODE = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}
struct Floor { @builtin(position) clip: vec4f, @location(0) place: vec3f }
@vertex fn plane(@builtin(vertex_index) index: u32) -> Floor {
  let corner = vec2f(f32(index & 1u), f32(index >> 1u)) * 2.0 - 1.0;
  let place = vec3f(corner.x * ${REACH}.0, look.floor, corner.y * ${REACH}.0);
  return Floor(view.projection * vec4f(place, 1.0), place);
}
@fragment fn floor_(in: Floor) -> @location(0) vec4f {
  return vec4f(hazed(vec3f(0.085, 0.092, 0.1) * daylight(vec3f(0.0, 1.0, 0.0), in.place, 1.0), in.place), 1.0);
}
`;

export function makeFloorPipeline(device: GPUDevice, frame: GPUBindGroupLayout): Promise<GPURenderPipeline> {
  const module = device.createShaderModule({ label: 'floor', code: CODE });
  return device.createRenderPipelineAsync({
    label: 'floor', layout: device.createPipelineLayout({ label: 'floor', bindGroupLayouts: [frame] }),
    vertex: { module, entryPoint: 'plane' }, fragment: { module, entryPoint: 'floor_', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-strip', cullMode: 'none' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES },
  });
}

/** Two triangles. */
export class Floor implements Drawing {
  private readonly pipeline: GPURenderPipeline;
  constructor(pipeline: GPURenderPipeline) { this.pipeline = pipeline; }
  draw(pass: GPURenderPassEncoder): void {
    pass.setPipeline(this.pipeline);
    pass.draw(4);
  }
}
