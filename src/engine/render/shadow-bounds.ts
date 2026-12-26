import { AIR_WGSL } from './air.wgsl.ts';
import { FRAME_WGSL } from './frame.wgsl.ts';
import { SHADOW_SIZE } from './sun-view.ts';

/** Points of a shadow picture along one side of a cell. */
const CELL = 16;
/** Cells around a place that the soft edge of a shadow can reach: 26 points of the picture, see `shadowIn`. */
const AROUND = 2;
/** Only the first two pictures: the edge of a shadow in the wide one is a few points wide, and the bounds would cost more than they save. */
export const BOUNDED = 2;
const FORMAT: GPUTextureFormat = 'rg32float';

const CODE = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}
@group(1) @binding(0) var casters: texture_depth_2d_array;
@group(1) @binding(1) var<storage, read_write> cells: array<vec2f>;
@group(1) @binding(2) var bounds: texture_storage_2d_array<${FORMAT}, write>;
@group(1) @binding(3) var plainly: sampler;
const SIDE = ${SHADOW_SIZE / CELL}u;
fn numberOf(at: vec2u, layer: u32) -> u32 { return (layer * SIDE + at.y) * SIDE + at.x; }

@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let slope = levelSlope(id.z);
  let texel = 0.5 / ${SHADOW_SIZE}.0;
  var found = vec2f(1e9, -1e9);
  for (var y = 0u; y < ${CELL}u; y += 2u) { for (var x = 0u; x < ${CELL}u; x += 2u) {
    let uv = (vec2f(id.xy * ${CELL}u + vec2u(x, y)) + 1.0) / ${SHADOW_SIZE}.0;
    let four = textureGather(casters, plainly, uv, id.z) - vec4f(uv.y + texel, uv.y + texel, uv.y - texel, uv.y - texel) * slope;
    found = vec2f(min(found.x, min(min(four.x, four.y), min(four.z, four.w))), max(found.y, max(max(four.x, four.y), max(four.z, four.w))));
  } }
  cells[numberOf(id.xy, id.z)] = found;
}

@compute @workgroup_size(8, 8) fn widen(@builtin(global_invocation_id) id: vec3u) {
  var found = vec2f(1e9, -1e9);
  for (var y = -${AROUND}; y <= ${AROUND}; y++) { for (var x = -${AROUND}; x <= ${AROUND}; x++) {
    let there = cells[numberOf(vec2u(clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), vec2i(i32(SIDE) - 1))), id.z)];
    found = vec2f(min(found.x, there.x), max(found.y, there.y));
  } }
  textureStore(bounds, id.xy, id.z, vec4f(found, 0.0, 0.0));
}
`;

export function makeBoundsPipelines(device: GPUDevice, frame: GPUBindGroupLayout): Promise<GPUComputePipeline[]> {
  const module = device.createShaderModule({ label: 'shadow bounds', code: CODE });
  const visibility = GPUShaderStage.COMPUTE;
  const group = device.createBindGroupLayout({
    label: 'shadow bounds', entries: [
      { binding: 0, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } }, { binding: 1, visibility, buffer: { type: 'storage' } },
      { binding: 2, visibility, storageTexture: { format: FORMAT, viewDimension: '2d-array' } }, { binding: 3, visibility, sampler: { type: 'non-filtering' } },
    ],
  });
  const layout = device.createPipelineLayout({ label: 'shadow bounds', bindGroupLayouts: [frame, group] });
  return Promise.all(['gather', 'widen'].map((entryPoint) => device.createComputePipelineAsync({ label: `shadow bounds: ${entryPoint}`, layout, compute: { module, entryPoint } })));
}

/** For each cell of the shadow pictures, the nearest and the farthest depth in and around it, each measured from a level plane: land under a low sun would fill the whole range. Most places are all in the sun or all in shade: one read tells that, and the soft edge needs its many looks only between them. */
export class ShadowBounds {
  readonly picture: GPUTextureView;
  private readonly pipelines: readonly GPUComputePipeline[];
  private readonly group: GPUBindGroup;

  constructor(device: GPUDevice, pipelines: readonly GPUComputePipeline[], shadows: GPUTextureView) {
    const side = SHADOW_SIZE / CELL;
    const cells = device.createBuffer({ label: 'shadow cells', size: side * side * BOUNDED * 8, usage: GPUBufferUsage.STORAGE });
    this.picture = device.createTexture({ label: 'shadow bounds', size: [side, side, BOUNDED], format: FORMAT, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView({ dimension: '2d-array' });
    this.pipelines = pipelines;
    this.group = device.createBindGroup({
      label: 'shadow bounds', layout: pipelines[0].getBindGroupLayout(1),
      entries: [{ binding: 0, resource: shadows }, { binding: 1, resource: { buffer: cells } }, { binding: 2, resource: this.picture }, { binding: 3, resource: device.createSampler({ label: 'shadow bounds' }) }],
    });
  }

  /** `frame`: a frame group that does not hold the picture of the bounds. */
  measure(encoder: GPUCommandEncoder, frame: GPUBindGroup): void {
    const pass = encoder.beginComputePass(PASS);
    pass.setBindGroup(0, frame);
    pass.setBindGroup(1, this.group);
    for (const pipeline of this.pipelines) {
      pass.setPipeline(pipeline);
      pass.dispatchWorkgroups(SHADOW_SIZE / CELL / 8, SHADOW_SIZE / CELL / 8, BOUNDED);
    }
    pass.end();
  }
}
const PASS: GPUComputePassDescriptor = { label: 'shadow bounds' };
