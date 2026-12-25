/** The form of a finished object in `public/world`: a head in JSON, then its lists one after the other, all in gzip. */

/** Where a list lies in the file, in bytes after the head. */
export type Span = readonly [start: number, length: number];

export interface BakedTexture { format: GPUTextureFormat; size: readonly [number, number]; mips: { blob: Span; bytesPerRow: number; size: readonly [number, number] }[] }
export interface BakedSurface { first: BakedTexture; second: BakedTexture; palette: BakedTexture; cover: BakedTexture | null; how: Span }
export interface BakedPart {
  name: string;
  strands: boolean;
  leaves: boolean;
  doubleSided: boolean;
  /** Numbers of the index list, or corners when there is none. */
  count: number;
  surface: string;
  part: Span;
  corners: Span;
  tints: Span;
  records: Span | null;
  holds: Span | null;
  /** How thin the body is at a corner, one byte each, 255 for an ear. Only with bones. */
  thin: Span | null;
  pattern: BakedTexture | null;
  indices: { blob: Span; format: GPUIndexFormat } | null;
}
export interface BakedMove { seconds: number; speed: number; frames: number; first: number }
export interface BakedRig { boneCount: number; skeleton: { name: string; parent: number; at: readonly [number, number, number] }[]; moves: Record<string, BakedMove>; matrices: Span }
export interface BakedHead {
  id: string;
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  levels: { triangles: number; parts: BakedPart[] }[];
  surfaces: Record<string, BakedSurface>;
  rig: BakedRig | null;
}
export interface BakedObject { head: BakedHead; bytes: Uint8Array<ArrayBuffer> }

/** File name of each object by its id. */
export type Manifest = Record<string, string>;

const through = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** Collects lists and gives the finished file. */
export class BakedWriter {
  private readonly lists: Uint8Array[] = [];
  private length = 0;

  add(view: ArrayBufferView): Span {
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    const at = this.length;
    this.lists.push(bytes);
    // Each list starts at a step of 16 bytes, so that a reader can look at it as numbers without a copy.
    this.length += Math.ceil(bytes.length / 16) * 16;
    return [at, bytes.length];
  }

  async finish(head: BakedHead): Promise<Uint8Array<ArrayBuffer>> {
    const text = new TextEncoder().encode(JSON.stringify(head));
    const start = Math.ceil((text.length + 4) / 16) * 16;
    const whole = new Uint8Array(start + this.length);
    new DataView(whole.buffer).setUint32(0, text.length, true);
    whole.fill(32, 4, start);
    whole.set(text, 4);
    let at = start;
    for (const list of this.lists) {
      whole.set(list, at);
      at += Math.ceil(list.length / 16) * 16;
    }
    return through(whole, new CompressionStream('gzip'));
  }
}

/** Reads a file. It runs in a worker job: unpacking is work, and the lists move to the main thread without a copy. */
export async function readBaked(url: string): Promise<BakedObject> {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`The finished object ${url} is missing (${answer.status}). Run: bun run bake`);
  const whole = await through(new Uint8Array(await answer.arrayBuffer()), new DecompressionStream('gzip'));
  const length = new DataView(whole.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(whole.subarray(4, 4 + length))) as BakedHead;
  return { head, bytes: whole.subarray(Math.ceil((length + 4) / 16) * 16) };
}
