/**
 * Something in the scene. Group 0 is set already and holds the frame, see frame.wgsl.ts. The drawing sets its own pipeline and the other groups.
 * `prepare` runs before all passes: uploads and compute work. `cast` draws into one shadow picture, with the sun as the camera in group 0.
 */
export interface Drawing {
  prepare?: (encoder: GPUCommandEncoder) => void;
  cast?: (pass: GPURenderPassEncoder, cascade: number) => void;
  draw: (pass: GPURenderPassEncoder) => void;
}

/** Samples of a pixel: without them, thin legs and hair shimmer in motion. */
export const SCENE_SAMPLES = 4;
export const SCENE_DEPTH: GPUTextureFormat = 'depth32float';
/** For everything solid: near is 1 and far is 0. */
export const SOLID: GPUDepthStencilState = { format: SCENE_DEPTH, depthWriteEnabled: true, depthCompare: 'greater' };

/** The shadow pictures of the sun: near the camera, around the chase, and the wide land. */
export const CASCADES = 3;
export const SHADOW_DEPTH: GPUTextureFormat = 'depth32float';
/** For everything that casts a shadow: 0 is nearest to the sun. The bias grows with the slope, so that a surface does not shade itself. */
export const CASTER: GPUDepthStencilState = { format: SHADOW_DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2.2 };
