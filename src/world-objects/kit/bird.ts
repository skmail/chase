/** Birds: a species is a table of measured numbers, and this makes the body, the feathers, the bones and the movements. See docs/animals.md. */
export { birdBones, birdUp, growBird, JAW, legBone, wingBone } from "./bird/bones.ts";
export { feather, type FeatherKind, type Growth, growPlumage, Hull } from "./bird/feathers.ts";
export { addBristles } from "./bird/bristles.ts";
export { against, buildFowl, PATTERNS } from "./bird/fowl.ts";
export { type OnWing, underWing } from "./bird/under.ts";
export { flutter, glide, soar, takeOff } from "./bird/flying.ts";
export { addCrest } from "./bird/crest.ts";
export { addHead, type CombKind } from "./bird/head.ts";
export { addBirdLeg } from "./bird/legs.ts";
export { crow, flap, hiss, hop, legHolds, lookAround, peck, reachesGround, settle, stride, swim } from "./bird/moves.ts";
export { type Bird, type BirdBuild, type BirdMove, type BirdSpecies, shapeBird } from "./bird/species.ts";
export { stance } from "./bird/stance.ts";
export { addTail } from "./bird/tail.ts";
export { FEATHER_TILE, featherPixel, fleshPixel, plumagePixel, scalePixel } from "./bird/textures.ts";
export { addWing } from "./bird/wing.ts";
