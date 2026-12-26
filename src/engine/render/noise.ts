/** Cells of the noise along each side, before it repeats. */
export const LUMPS = 32;

export interface Noise { texture: GPUTextureView; sampler: GPUSampler }

/** The corners of a soft noise: even numbers without order, and the same in each game. All shaders share it, see `lump` in frame.wgsl.ts. */
export function makeNoise(device: GPUDevice): Noise {
  const texture = device.createTexture({ label: 'noise', dimension: '3d', format: 'r8unorm', size: [LUMPS, LUMPS, LUMPS], usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const corners = new Uint8Array(LUMPS ** 3);
  let number = 0x9e3779b9;
  for (let i = 0; i < corners.length; i++) {
    number ^= number << 13; number ^= number >>> 17; number ^= number << 5;
    corners[i] = number >>> 24;
  }
  device.queue.writeTexture({ texture }, corners, { bytesPerRow: LUMPS, rowsPerImage: LUMPS }, [LUMPS, LUMPS, LUMPS]);
  return { texture: texture.createView(), sampler: device.createSampler({ label: 'noise', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' }) };
}
