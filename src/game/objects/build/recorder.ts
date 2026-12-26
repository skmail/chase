/** Stands in for the graphics card while the library builds: it keeps what the library would upload, so that the bake can write it to a file. */
export interface RecordedBuffer { data: Uint8Array; destroy: () => void }
export interface RecordedTexture { format: GPUTextureFormat; size: [number, number]; levels: { data: Uint8Array; bytesPerRow: number; size: [number, number] }[]; destroy: () => void }

const copyOf = (data: ArrayBuffer | ArrayBufferView): Uint8Array =>
  data instanceof ArrayBuffer ? new Uint8Array(data.slice(0)) : new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
const pair = (size: Iterable<number>): [number, number] => { const [width, height = 1] = [...size]; return [width, height]; };
const nothing = () => {};

export function createRecorder(): GPUDevice {
  const queue = {
    writeBuffer(buffer: RecordedBuffer, offset: number, data: ArrayBufferView) { buffer.data.set(copyOf(data), offset); },
    writeTexture({ texture, mipLevel = 0 }: { texture: RecordedTexture; mipLevel?: number }, data: ArrayBufferView, { bytesPerRow }: GPUTexelCopyBufferLayout, size: Iterable<number>) {
      const bytes = copyOf(data);
      texture.levels[mipLevel] = { data: bytes, bytesPerRow: bytesPerRow ?? bytes.length, size: pair(size) };
    },
    onSubmittedWorkDone: async () => {},
  };
  return {
    features: new Set(['texture-compression-bc']),
    queue,
    createBuffer: ({ size }: GPUBufferDescriptor): RecordedBuffer => ({ data: new Uint8Array(size), destroy: nothing }),
    createTexture: ({ format, size }: GPUTextureDescriptor): RecordedTexture => ({ format, size: pair(size as Iterable<number>), levels: [], destroy: nothing }),
  } as unknown as GPUDevice;
}
