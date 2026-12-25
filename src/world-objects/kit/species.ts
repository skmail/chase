/** The measured tables of the four-legged animals, and the space between them: `mixOf` makes a new species out of several. See docs/animals.md. */
export { COW } from "./animal/tables/cow.ts";
export { PIG } from "./animal/tables/pig.ts";
export { SHEEP } from "./animal/tables/sheep.ts";
export { goatOf } from "./animal/tables/goat.ts";
export { CAT, CM as CAT_CM, POLL as CAT_POLL, TAIL_THICK as CAT_TAIL } from "./animal/tables/cat.ts";
export { deerOf } from "./animal/tables/deer.ts";
export { canStride, type Feet, type Kin, KIN, mixOf, type Mixed, type Part, standing } from "./animal/mix.ts";
export { atStation, type HeadLines, rowsOf, STATIONS } from "./animal/head-lines.ts";
export type { FaceTraits } from "./animal/tables/heads.ts";
export { type Traced, traced } from "./animal/traced.ts";
