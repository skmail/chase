export interface Gpu {
  device: GPUDevice;
  context: GPUCanvasContext;
  /** Format of the canvas. The output pass encodes to sRGB itself, so that it can dither after the encoding. */
  format: GPUTextureFormat;
  /** Which packed pictures the card reads. */
  pictures: Pictures;
}
/** Cards of computers read other blocks than those of phones. */
export type Pictures = 'computer' | 'phone';
const PACKED: Record<Pictures, readonly GPUFeatureName[]> = { computer: ['texture-compression-bc'], phone: ['texture-compression-astc', 'texture-compression-etc2'] };

/** The scene is drawn in this format. rg11b10ufloat has half the bytes, but its few steps show as bands in a smooth sky. */
export const SCENE_FORMAT: GPUTextureFormat = 'rgba16float';

export async function openGpu(canvas: HTMLCanvasElement): Promise<Gpu> {
  if (!navigator.gpu) throw new Error('This browser has no WebGPU.');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('This computer gave no graphics card to the browser.');
  const pictures = (['computer', 'phone'] as const).find((kind) => PACKED[kind].every((feature) => adapter.features.has(feature)));
  if (!pictures) throw new Error('This graphics card cannot read the pictures of the game.');
  // The card itself decides which objects it draws, and each kind has its own part of one list.
  const lists = 'indirect-first-instance';
  if (!adapter.features.has(lists)) throw new Error('This graphics card cannot choose what it draws.');
  const device = await adapter.requestDevice({ label: 'game', requiredFeatures: [...PACKED[pictures], lists] });
  const context = canvas.getContext('webgpu');
  if (!context) throw new Error('The canvas gave no WebGPU context.');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  return { device, context, format, pictures };
}
