import { surfaceNumbers } from '../../../world-objects/draw.ts';
import type { RawObject } from '../../../world-objects/kit/raw.ts';
import type { PackedShapes } from '../../../world-objects/pack/packer.ts';
import type { PackedMaps } from '../../../world-objects/pack/pictures.ts';

/** What the library made for one part, in the lists that the card reads. */
export interface PartPieces {
  name: string; strands: boolean; leaves: boolean; doubleSided: boolean; count: number; surface: string;
  numbers: Float32Array<ArrayBuffer>; corners: Uint32Array<ArrayBuffer>; tints: Uint32Array<ArrayBuffer>; records: Uint32Array<ArrayBuffer> | null; holds: Uint32Array<ArrayBuffer> | null;
  indices: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> | null; pattern: Uint8Array<ArrayBuffer> | null;
}
export interface LevelPieces { triangles: number; parts: PartPieces[]; min: number[]; max: number[]; rig: RawObject['rig'] }
/** An object as it comes out of the workshop. */
export interface Pieces { id: string; levels: LevelPieces[]; surfaces: Record<string, PackedMaps>; isFinal: boolean }

/** The card cannot take an empty list. */
const some = (list: Uint32Array<ArrayBuffer>): Uint32Array<ArrayBuffer> => (list.length > 0 ? list : new Uint32Array(4));
/** A list on the card has whole steps of four bytes, and three numbers of two bytes end in between. */
const whole = (list: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) => (list instanceof Uint16Array && list.length % 2 === 1 ? Uint16Array.from([...list, 0]) : list);

/** Without the mesh before it was packed, which needs most of the memory. */
export function levelPieces({ raw: { parts, min, max, rig }, meshes, patterns }: PackedShapes): LevelPieces {
  return {
    min, max, rig, triangles: parts.reduce((sum, { indices }) => sum + indices.length / 3, 0),
    parts: parts.flatMap((info, i) => {
      // A film for the family: the lion shows no fangs.
      if (info.name === 'teeth') return [];
      const { box, corners, tints, records, holds, indices, isWide } = meshes[i];
      const kind = records ? (isWide ? 2 : 1) : 0;
      return [{
        name: info.name, strands: info.strands, leaves: info.leaves, doubleSided: info.doubleSided, count: info.indices.length, surface: info.mapsKey,
        numbers: new Float32Array([...surfaceNumbers(info), ...box, 0, 0, kind, info.strands ? 1 : 0, holds ? 1 : 0, 0]),
        corners: some(corners), tints: some(tints), records: records && some(records), holds: holds && some(holds),
        indices: indices && indices.length > 0 ? whole(indices) : null, pattern: patterns[i],
      }];
    }),
  };
}
