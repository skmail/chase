import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import type { ObjectId } from '../objects/catalogue.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';
import type { PackedPart } from '../render/packed-object.ts';

/** The kinds of ground in the order of their pictures, see ground.wgsl.ts. */
export const GROUND_KINDS = ['land-forest', 'land-moss', 'land-dry', 'land-earth', 'land-clay', 'land-mud', 'land-needles', 'land-gravel'] as const satisfies readonly ObjectId[];
const SIZE = 1024;
const LEVELS = Math.log2(SIZE) + 1;
const COLORS: GPUTextureFormat = 'rgba8unorm-srgb';
const SLOPES: GPUTextureFormat = 'rgba8unorm';

/** Draws the surface of a ground object flat: colour with height, and slope with the light that small holes lose. */
const CODE = /* wgsl */ `${FRAME_WGSL}${COMMON}${READER}
struct Flat { @location(0) color: vec4f, @location(1) slope: vec4f }
@fragment fn flat(in: Cover) -> Flat {
  let uv = in.screen * 0.5 + 0.5;
  let seen = pictureAt(uv);
  let high = stored(textureSample(firstMap, smoothly, uv));
  let around = stored(textureSampleLevel(firstMap, smoothly, uv, 5.0));
  let open = clamp(1.0 + (high - around) * 1.4, 0.35, 1.0);
  return Flat(vec4f(graded(seen.color.rgb, part.surface), high), vec4f(seen.slope.xy * 0.5 + 0.5, open, 1.0));
}
`;

export interface GroundPictures { colors: GPUTexture; slopes: GPUTexture }

export function makeFlatPipeline(device: GPUDevice, frame: GPUBindGroupLayout, packed: GPUBindGroupLayout): Promise<GPURenderPipeline> {
  const module = device.createShaderModule({ label: 'flat ground', code: CODE });
  return device.createRenderPipelineAsync({
    label: 'flat ground', layout: device.createPipelineLayout({ label: 'flat ground', bindGroupLayouts: [frame, packed] }),
    vertex: { module, entryPoint: 'cover' }, fragment: { module, entryPoint: 'flat', targets: [{ format: COLORS }, { format: SLOPES }] },
  });
}

/** All kinds of ground as layers of two pictures, so that one shader can mix them. `size`: points of a side, 1 where nobody sees the ground. */
export function makeGroundPictures(device: GPUDevice, size = SIZE): GroundPictures {
  const make = (label: string, format: GPUTextureFormat) => device.createTexture({
    label, format, size: [size, size, GROUND_KINDS.length], mipLevelCount: Math.log2(size) + 1, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  return { colors: make('ground colours', COLORS), slopes: make('ground slopes', SLOPES) };
}

/** Draws some kinds into their layers. Each smaller copy is drawn from the source again. */
export function drawGroundPictures(device: GPUDevice, { pipeline, frame, pictures }: { pipeline: GPURenderPipeline; frame: GPUBindGroup; pictures: GroundPictures }, kinds: ReadonlyMap<number, PackedPart>): void {
  const encoder = device.createCommandEncoder({ label: 'ground pictures' });
  for (const [baseArrayLayer, { group }] of kinds) for (let baseMipLevel = 0; baseMipLevel < LEVELS; baseMipLevel++) {
    const view = (texture: GPUTexture): GPURenderPassColorAttachment => ({
      view: texture.createView({ dimension: '2d', baseArrayLayer, arrayLayerCount: 1, baseMipLevel, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store',
    });
    const pass = encoder.beginRenderPass({ label: 'ground pictures', colorAttachments: [view(pictures.colors), view(pictures.slopes)] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, frame);
    pass.setBindGroup(1, group);
    pass.draw(3);
    pass.end();
  }
  device.queue.submit([encoder.finish()]);
}
