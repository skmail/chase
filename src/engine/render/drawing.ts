/** Something in the scene. Group 0 is set already and holds the frame, see frame.wgsl.ts. The drawing sets its own pipeline and the other groups. */
export interface Drawing { draw(pass: GPURenderPassEncoder): void }

/** Samples of a pixel: without them, thin legs and hair shimmer in motion. */
export const SCENE_SAMPLES = 4;
export const SCENE_DEPTH: GPUTextureFormat = 'depth32float';
/** For everything solid: near is 1 and far is 0. */
export const SOLID: GPUDepthStencilState = { format: SCENE_DEPTH, depthWriteEnabled: true, depthCompare: 'greater' };
