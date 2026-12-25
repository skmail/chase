import type { RawObject } from "./raw.ts";

/** Everything of an object that can go to another worker without a copy. */
export const buffersOf = ({ parts, rig }: RawObject): ArrayBuffer[] =>
  [...parts.flatMap(({ vertices, indices, holds, spots, pattern, tints }) => [vertices, indices, holds, spots, pattern, tints]), rig?.matrices].flatMap((list) => (list ? [list.buffer as ArrayBuffer] : []));
