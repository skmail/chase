/** Runs in the browser of `bun run bake`: builds one object of the catalogue in all its levels, and hands the finished file to the runner. */
import { CATALOGUE, type ObjectOrder } from '../../src/game/objects/catalogue.ts';
import { BakedWriter, type BakedPart, type BakedSurface, type BakedTexture } from '../../src/game/objects/baked-file.ts';
import { createPackedWorld, type PackedObject } from '../../src/world-objects/pack/world.ts';
import { createRecorder, type RecordedBuffer, type RecordedTexture } from './recorder.ts';
import { thinnessOf } from './thinness.ts';

declare global { function saveBaked(id: string, base64: string): Promise<void> }

const bytesOf = (buffer: unknown) => (buffer as RecordedBuffer).data;
const numbers = (buffer: unknown) => { const { buffer: raw, byteOffset, byteLength } = bytesOf(buffer); return new Uint32Array(raw, byteOffset, byteLength / 4); };

function textureOf(writer: BakedWriter, texture: unknown): BakedTexture {
  const { format, size, levels } = texture as RecordedTexture;
  return { format, size, mips: levels.map(({ data, bytesPerRow, size: side }) => ({ blob: writer.add(data), bytesPerRow, size: side })) };
}

function partOf(writer: BakedWriter, part: PackedObject['parts'][number], withThin: boolean): BakedPart {
  const { info, indices } = part;
  const add = (buffer: unknown) => (buffer ? writer.add(bytesOf(buffer)) : null);
  const bytes = indices && bytesOf(indices.buffer);
  const list = bytes && (indices.format === 'uint16' ? new Uint16Array(bytes.buffer, 0, info.indices) : new Uint32Array(bytes.buffer, 0, info.indices));
  const box = bytesOf(part.part);
  const thin = withThin && !info.strands
    ? thinnessOf({ corners: numbers(part.corners), records: part.records ? numbers(part.records) : null, indices: list, part: new Float32Array(box.buffer, 0, box.byteLength / 4), count: info.indices })
    : null;
  return {
    name: info.name, strands: info.strands, leaves: info.leaves, doubleSided: info.doubleSided, count: info.indices, surface: part.surface,
    part: add(part.part)!, corners: add(part.corners)!, tints: add(part.tints)!, records: add(part.records), holds: add(part.holds), thin: thin && writer.add(thin),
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
  const levels = built.map(({ triangles, parts }) => ({ triangles, parts: parts.filter(({ info }) => info.indices > 0).map((part) => partOf(writer, part, matrices !== null)) }));
  const bytes = await writer.finish({
    id: order.id, min: min as [number, number, number], max: max as [number, number, number], levels, surfaces,
    rig: matrices && { boneCount, skeleton: [...skeleton], moves: clips, matrices: writer.add(matrices) },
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
