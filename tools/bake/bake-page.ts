/** Runs in the browser of `bun run bake`: builds one object of the catalogue in all its levels, and hands the finished file to the runner. */
import type { Bone } from '../../src/engine/animation/skeleton.ts';
import { CATALOGUE, type ObjectId, type ObjectOrder } from '../../src/game/objects/catalogue.ts';
import { BakedWriter, type BakedPart, type BakedSurface, type BakedTexture } from '../../src/game/objects/baked-file.ts';
import { reachOf } from '../../src/game/objects/levels.ts';
import { createPackedWorld, type PackedObject } from '../../src/world-objects/pack/world.ts';
import { createRecorder, type RecordedBuffer, type RecordedTexture } from './recorder.ts';
import { thinnessOf } from './thinness.ts';
import { trimmed, type Seen } from './trim.ts';

declare global { function saveBaked(id: string, base64: string): Promise<void> }

const bytesOf = (buffer: unknown) => (buffer as RecordedBuffer).data;
const numbers = (buffer: unknown) => { const { buffer: raw, byteOffset, byteLength } = bytesOf(buffer); return new Uint32Array(raw, byteOffset, byteLength / 4); };

function textureOf(writer: BakedWriter, texture: unknown): BakedTexture {
  const { format, size, levels } = texture as RecordedTexture;
  return { format, size, mips: levels.map(({ data, bytesPerRow, size: side }) => ({ blob: writer.add(data), bytesPerRow, size: side })) };
}

/** Where the low corner of a part has its place to the side, in the numbers of `part`. */
const LOW_SIDE = 22;

/** An animal turns and steps around its spine. The library puts the middle of the whole form there, and a mane that hangs to one side moves that. `aside`: metres from the middle to the spine. */
function straighten({ matrices, skeleton }: Pick<PackedObject, 'matrices' | 'skeleton'>, aside: number): Bone[] {
  const m = matrices!;
  // Each bone brings a corner from the form at rest to its place: both move by the same way.
  for (let o = 0; o < m.length; o += 12) {
    for (let row = 0; row < 3; row++) m[o + row * 4 + 3] += m[o + row * 4 + 2] * aside - (row === 2 ? aside : 0);
  }
  return skeleton.map((bone) => ({ ...bone, at: [bone.at[0], bone.at[1], bone.at[2] - aside] as const }));
}

/** The cards of leaves without their empty parts. An animal keeps its own: bones hold its hair. */
function trim(given: PackedObject['parts'][number], seen: Seen): PackedObject['parts'][number] | null {
  const { info, corners, tints, indices, part, picture, holds } = given;
  const cover = picture.now?.cover;
  if (!info.leaves || !cover || !indices || holds) return null;
  const { buffer, byteOffset } = bytesOf(indices.buffer);
  const list = indices.format === 'uint16' ? new Uint16Array(buffer, byteOffset, info.indices) : new Uint32Array(buffer, byteOffset, info.indices);
  const { format, size, levels } = cover as unknown as RecordedTexture;
  const texture: BakedTexture = { format, size, mips: levels.map(({ bytesPerRow, size: side }) => ({ blob: [0, 0], bytesPerRow, size: side })) };
  const box = bytesOf(part);
  const cut = trimmed({ corners: numbers(corners), tints: numbers(tints), indices: list, part: new Float32Array(box.buffer, box.byteOffset, box.byteLength / 4) }, { texture, data: levels.map(({ data }) => data) }, seen);
  const stored = (view: Uint32Array | Uint16Array) => ({ data: new Uint8Array(view.buffer, view.byteOffset, view.byteLength) }) as unknown as GPUBuffer;
  const format_ = cut.indices instanceof Uint16Array ? 'uint16' as const : 'uint32' as const;
  return { ...given, info: { ...info, indices: cut.indices.length }, corners: stored(cut.corners), tints: stored(cut.tints), indices: { buffer: stored(cut.indices), format: format_ } };
}

function partOf(writer: BakedWriter, given: PackedObject['parts'][number], { withThin, aside, seen }: { withThin: boolean; aside: number; seen: Seen }): BakedPart {
  const part = trim(given, seen) ?? given;
  const { info, indices } = part;
  const add = (buffer: unknown) => (buffer ? writer.add(bytesOf(buffer)) : null);
  const bytes = indices && bytesOf(indices.buffer);
  const list = bytes && (indices.format === 'uint16' ? new Uint16Array(bytes.buffer, 0, info.indices) : new Uint32Array(bytes.buffer, 0, info.indices));
  const box = bytesOf(part.part).slice();
  new Float32Array(box.buffer)[LOW_SIDE] -= aside;
  const thin = withThin && !info.strands
    ? thinnessOf({ corners: numbers(part.corners), records: part.records ? numbers(part.records) : null, indices: list, part: new Float32Array(box.buffer, 0, box.byteLength / 4), count: info.indices })
    : null;
  return {
    name: info.name, strands: info.strands, leaves: info.leaves, doubleSided: info.doubleSided, count: info.indices, surface: part.surface,
    part: writer.add(box), corners: add(part.corners)!, tints: add(part.tints)!, records: add(part.records), holds: add(part.holds), thin: thin && writer.add(thin),
    pattern: part.pattern ? textureOf(writer, part.pattern) : null, indices: bytes && { blob: writer.add(bytes), format: indices.format },
  };
}

async function bake(order: ObjectOrder): Promise<{ bytes: Uint8Array; about: string }> {
  const world = createPackedWorld(createRecorder(), { density: order.density, resolution: order.resolution, workers: 2 });
  const { object, preset, settings, seed, moves } = order;
  const built = await Promise.all(order.levels.map((level) => {
    const { triangles, settings: own } = typeof level === 'number' ? { triangles: level, settings: {} } : level;
    return world.build({ object, preset, settings: { ...settings, ...own }, seed, triangles, ...(moves && { moves }) });
  }));
  await Promise.all(built.map(({ sharp }) => sharp));
  const writer = new BakedWriter();
  const surfaces: Record<string, BakedSurface> = {};
  for (const { surface, picture } of built.flatMap(({ parts }) => parts)) {
    const { first, second, palette, cover, how } = picture.now!;
    surfaces[surface] ??= { first: textureOf(writer, first), second: textureOf(writer, second), palette: textureOf(writer, palette), cover: cover && textureOf(writer, cover), how: writer.add(bytesOf(how)) };
  }
  const [{ min, max, matrices, skeleton, moves: clips, boneCount }] = built;
  const aside = matrices ? skeleton[0].at[2] : 0;
  const bones = matrices && straighten({ matrices, skeleton }, aside);
  const { near, next, far } = reachOf(order.id as ObjectId, min, max);
  const ends = [near, next, next * 2, far];
  const levels = built.map(({ triangles, parts }, level) => {
    const seen = { near: level === 0 ? 1.5 : ends[level - 1] * 0.88, far: level === built.length - 1 ? far : ends[level] };
    return { triangles, parts: parts.filter(({ info }) => info.indices > 0).map((part) => partOf(writer, part, { withThin: matrices !== null, aside, seen })) };
  });
  const bytes = await writer.finish({
    id: order.id, min: [min[0], min[1], min[2] - aside], max: [max[0], max[1], max[2] - aside], levels, surfaces,
    rig: matrices && { boneCount, skeleton: bones!, moves: clips, matrices: writer.add(matrices) },
  });
  world.close();
  const size = [0, 1, 2].map((k) => (max[k] - min[k]).toFixed(2)).join(' x ');
  const steps = Object.entries(clips).map(([name, { seconds, speed }]) => `${name} ${seconds.toFixed(2)} s ${speed.toFixed(1)} m/s`).join(', ');
  return { bytes, about: `${size} m, triangles ${levels.map(({ triangles }) => triangles).join(' / ')}, parts ${levels[0].parts.map(({ name }) => name).join(', ')}${steps ? `, ${steps}` : ''}` };
}

Object.assign(globalThis, {
  async bakeOne(id: string): Promise<string> {
    const { bytes, about } = await bake(CATALOGUE.find((order) => order.id === id)!);
    const text = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve((reader.result as string).split(',')[1]); reader.readAsDataURL(new Blob([bytes as BlobPart])); });
    await saveBaked(id, text);
    return about;
  },
});
