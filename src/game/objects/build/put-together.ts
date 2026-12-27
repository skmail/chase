/** Puts one object of the catalogue together from what the workshop made, in the form that the graphics card takes. It runs in a worker. */
import type { Bone } from '../../../engine/animation/skeleton.ts';
import type { PackedMaps } from '../../../world-objects/pack/pictures.ts';
import type { ObjectId } from '../catalogue.ts';
import { BakedWriter, type BakedObject, type BakedPart, type BakedSurface, type BakedTexture } from '../baked-file.ts';
import { reachOf } from '../levels.ts';
import type { LevelPieces, PartPieces, Pieces } from './pieces.ts';
import { thinnessOf } from './thinness.ts';
import { trimmed, type Cover, type Seen } from './trim.ts';

type Blocks = PackedMaps['first'];
/** Points along the side of a pattern. */
const PATTERN = 512;
/** Metres. Bushes, reeds and grass are lower. */
const TREE_HEIGHT = 5;

/** A picture in blocks of 4 by 4 points: 8 bytes each in BC4, and 16 in the others. */
function textureOf(format: GPUTextureFormat, { size, levels }: Blocks, blobOf: (data: Uint8Array) => readonly [number, number]): BakedTexture {
  return { format, size: [size, size], mips: levels.map((data, k) => {
    const side = Math.max(size >> k, 4);
    return { blob: blobOf(data), bytesPerRow: (side / 4) * (format.startsWith('bc4') ? 8 : 16), size: [side, side] };
  }) };
}
function surfaceOf(writer: BakedWriter, { first, second, palette, cover, isDirect, steep, strengths }: PackedMaps): BakedSurface {
  const add = (data: Uint8Array) => writer.add(data);
  return {
    first: textureOf(isDirect ? 'bc4-r-unorm' : 'bc5-rg-unorm', first, add), second: textureOf(isDirect ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm', second, add),
    palette: { format: 'rgba8unorm-srgb', size: [palette.length / 4, 1], mips: [{ blob: add(palette), bytesPerRow: palette.length, size: [palette.length / 4, 1] }] },
    cover: cover && textureOf('bc4-r-unorm', cover, add),
    how: writer.add(new Float32Array([steep, isDirect ? 1 : 0, 0, 0, ...Array.from({ length: 16 }, (_, i) => strengths[i] ?? strengths.at(-1)!)])),
  };
}

/** Where the low corner of a part has its place to the side, in the numbers of `part`. */
const LOW_SIDE = 22;

/** An animal turns and steps around its spine. The library puts the middle of the whole form there, and a mane that hangs to one side moves that. `aside`: metres from the middle to the spine. */
function straighten({ matrices: m, skeleton }: NonNullable<LevelPieces['rig']>, aside: number): Bone[] {
  // Each bone brings a corner from the form at rest to its place: both move by the same way.
  for (let o = 0; o < m.length; o += 12) {
    for (let row = 0; row < 3; row++) m[o + row * 4 + 3] += m[o + row * 4 + 2] * aside - (row === 2 ? aside : 0);
  }
  return skeleton.map((bone) => ({ ...bone, at: [bone.at[0], bone.at[1], bone.at[2] - aside] as const }));
}

/** The cards of leaves without their empty parts. An animal keeps its own: bones hold its hair. */
function trim(part: PartPieces, cover: Blocks | null, seen: Seen): PartPieces {
  const { leaves, corners, tints, indices, numbers, holds, count } = part;
  if (!leaves || !cover || !indices || holds) return part;
  const picture: Cover = { texture: textureOf('bc4-r-unorm', cover, () => [0, 0]), data: cover.levels };
  const cut = trimmed({ corners, tints, indices: indices.subarray(0, count), part: numbers }, picture, seen);
  return { ...part, count: cut.indices.length, corners: cut.corners as PartPieces['corners'], tints: cut.tints as PartPieces['tints'], indices: cut.indices as PartPieces['indices'] };
}

function partOf(writer: BakedWriter, part: PartPieces, { withThin, aside }: { withThin: boolean; aside: number }): BakedPart {
  const { name, strands, leaves, doubleSided, count, surface, corners, records, indices, pattern } = part;
  const add = (list: ArrayBufferView | null) => list && writer.add(list);
  const numbers = part.numbers.slice();
  numbers[LOW_SIDE] -= aside;
  const thin = withThin && !strands ? thinnessOf({ corners, records, indices, part: numbers, count }) : null;
  return {
    name, strands, leaves, doubleSided, count, surface,
    part: writer.add(numbers), corners: writer.add(corners), tints: writer.add(part.tints), records: add(records), holds: add(part.holds), thin: add(thin),
    pattern: pattern && textureOf('bc7-rgba-unorm', { size: PATTERN, levels: [pattern] }, (data) => writer.add(data)),
    indices: indices && { blob: writer.add(indices), format: indices instanceof Uint16Array ? 'uint16' : 'uint32' },
  };
}

/** With small pictures the leaves stay on whole cards: only the sharp picture says where a card can be cut, and it looks the same. */
export function putTogether({ id, levels: built, surfaces: maps, isFinal }: Pieces): BakedObject {
  const writer = new BakedWriter();
  const surfaces: Record<string, BakedSurface> = {};
  for (const { surface } of built.flatMap(({ parts }) => parts)) surfaces[surface] ??= surfaceOf(writer, maps[surface]);
  const [{ min, max, rig }] = built;
  const aside = rig ? rig.skeleton[0].at[2] : 0;
  const bones = rig && straighten(rig, aside);
  const { near, next, far } = reachOf(id as ObjectId, [min[0], min[1], min[2]], [max[0], max[1], max[2]]);
  const ends = [near, next, next * 2, far];
  const isTree = max[1] - min[1] > TREE_HEIGHT;
  const levels = built.map(({ triangles, parts }, level) => {
    const seen = { isTree, near: level === 0 ? 1.5 : ends[level - 1] * 0.88, far: level === built.length - 1 ? far : ends[level] };
    return { triangles, parts: parts.filter(({ count }) => count > 0).map((part) => partOf(writer, isFinal ? trim(part, maps[part.surface].cover, seen) : part, { withThin: rig !== null, aside })) };
  });
  return writer.finish({
    id, min: [min[0], min[1], min[2] - aside], max: [max[0], max[1], max[2] - aside], levels, surfaces,
    rig: rig && { boneCount: rig.boneCount, skeleton: bones!, moves: rig.moves, matrices: writer.add(rig.matrices) },
  });
}
