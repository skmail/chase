/** Well-known frogs as settings, with their usual size. */
import type { Rng } from "../../../kit/rng.ts";
import { PUPILS } from "./face.ts";
import { FLANKS, PATTERNS } from "./coat.ts";
import { SNOUTS } from "./frame.ts";

const slim = { fat: 0.82, paunch: 0.35, hips: 0.8, waist: 0.55, hump: 0.25, legThick: 0.66, armThick: 0.72, calf: 0.3, drum: 0.25, fold: 0 };

export const LOOKS = {
  "tree frog": { ...slim, length: 0.065, pose: "sitting", upright: 0.5, headWide: 1.06, headLong: 0.92, snout: "blunt", eyeSize: 1.32, eyeOut: 0.95, brow: 0.2, pupil: "slit", pupilWide: 0.72, thigh: 1.05, shank: 1.08, arm: 1.12, toeLong: 1, toeThick: 1.25, pads: 0.95, web: 0.4, skin: "smooth", grain: 0.25, pattern: "plain", legBars: 0, mask: 0, lip: 0.35, flankMark: "bars", blush: 1, speckle: 0.12, bellyFrom: 0.66, back: "#58a82c", flank: "#4c9a2b", belly: "#f1eedd", flankColor: "#e9dc74", rim: "#25406f", mark: "#3d8424", toes: "#e8742a", eye: "#c3201c", ring: "#d43a22", sacColor: "#e6e3c4" },
  "common frog": { stripe: 0.35, legBars: 0.6, markSize: 0.7, markMany: 0.35 },
  toad: { length: 0.1, pose: "sitting", upright: 0.35, fat: 1.28, paunch: 0.75, hips: 1.12, waist: 0, hump: 0.15, headWide: 1.12, headLong: 0.86, drum: 0.35, glands: 0.9, eyeSize: 0.92, eyeOut: 0.55, brow: 0.8, thigh: 0.82, shank: 0.78, arm: 1.08, armThick: 1.2, legThick: 1.02, foot: 0.85, toeLong: 0.76, toeThick: 1.3, web: 0.35, pads: 0, skin: "bumpy", grain: 0.85, warts: 0.85, wartSize: 1.15, fold: 0, pattern: "marbled", marks: 0.45, markMany: 0.35, legBars: 0.35, mask: 0.1, lip: 0, bellyMarks: 0.25, bellyFrom: 0.7, speckle: 0.6, back: "#80694a", flank: "#8f7857", belly: "#cdbf9d", mark: "#54432d", rim: "#3a2c1d", toes: "#8a7350", eye: "#b8702c", ring: "#d9a04c" },
  "poison frog": { ...slim, length: 0.04, upright: 0.6, fat: 0.88, headLong: 0.94, eyeSize: 0.95, eyeOut: 0.45, brow: 0.25, pupil: "round", pupilWide: 1.15, toeLong: 0.82, toeThick: 1, pads: 0.5, web: 0, skin: "smooth", grain: 0.35, pattern: "blotches", marks: 1, markMany: 0.8, markSize: 0.95, markRough: 0.6, legBars: 0, mask: 0, lip: 0, bellyFrom: 0.85, bellyMarks: 0.8, blush: 0, speckle: 0.08, back: "#1d6fd6", flank: "#1a5cc0", belly: "#2c7ee0", mark: "#0d1017", rim: "#0b0d12", toes: "#133f91", eye: "#1a1411", ring: "#2b211b", sacColor: "#1a4a9a" },
  bullfrog: { length: 0.16, upright: 0.4, fat: 1.2, paunch: 0.65, hips: 1.05, waist: 0.05, hump: 0.45, headWide: 1.2, headLong: 1, headHigh: 0.96, drum: 1, eyeSize: 0.8, eyeOut: 0.7, brow: 0.45, legThick: 1.25, calf: 0.8, armThick: 1.3, web: 0.95, toeLong: 1.05, skin: "grained", grain: 0.7, fold: 0, pattern: "spots", marks: 0.55, markMany: 0.45, markSize: 0.8, legBars: 0.6, mask: 0, lip: 0.5, bellyMarks: 0.3, speckle: 0.45, back: "#5f6b2f", flank: "#7b8740", belly: "#dcdba6", mark: "#39401f", rim: "#33391c", toes: "#77803f", eye: "#b08a34", ring: "#dfc060", sacColor: "#d6cf6e" },
  "glass frog": { ...slim, length: 0.028, upright: 0.3, headWide: 1.1, headLong: 0.8, snout: "blunt", eyeSize: 1.12, eyeOut: 0.8, eyeAhead: 0.5, pupil: "level", pupilWide: 0.8, pads: 0.8, toeThick: 1.15, web: 0.55, skin: "smooth", grain: 0.2, pattern: "spots", marks: 0.7, markMany: 0.35, markSize: 0.55, legBars: 0, mask: 0, lip: 0.4, bellyFrom: 0.58, blush: 0.4, speckle: 0.1, back: "#9ecb5a", flank: "#b4d67e", belly: "#e3ecc9", mark: "#e6e06a", rim: "#7fae44", toes: "#cfe0a0", eye: "#d6b13e", ring: "#f0d878", sacColor: "#e3ecc9" },
  "horned frog": { length: 0.11, upright: 0.3, fat: 1.5, paunch: 0.8, hips: 1.2, waist: 0, hump: 0, headWide: 1.38, headLong: 1.05, headHigh: 1.12, snout: "blunt", drum: 0.1, eyeSize: 0.8, eyeOut: 0.7, horns: 0.6, brow: 0.8, pupil: "level", thigh: 0.76, shank: 0.72, foot: 0.8, toeLong: 0.72, toeThick: 1.35, armThick: 1.45, web: 0.3, pads: 0, skin: "bumpy", grain: 0.7, warts: 0.35, fold: 0, pattern: "blotches", marks: 1, markMany: 0.7, markSize: 0.85, markRim: 0.9, legBars: 0.9, mask: 0, lip: 0, bellyFrom: 0.75, speckle: 0.3, back: "#7fae3c", flank: "#a3b84e", belly: "#e6dcb0", mark: "#7a2f1c", rim: "#2a1d12", toes: "#8c9c48", eye: "#a88a3c", ring: "#d8b858" },
} as const;

const COATS = [["#58a82c", "#8cc04a", "#eceacb", "#2b5c20", "#e8742a"], ["#e2b31c", "#e9c74a", "#f0dfa0", "#14110d", "#2d2a26"], ["#c8321f", "#d2492e", "#e8b9a0", "#17100f", "#22408c"], ["#7b6a3c", "#94824f", "#d9d2ae", "#3f3320", "#a08a58"], ["#2f8f7a", "#58b09a", "#dfeee0", "#123a38", "#e6c04a"], ["#8a8fa0", "#a9adb8", "#e4e3dc", "#3b3f52", "#c98a9a"]] as const;

/** A frog that nobody has seen yet. */
export function varyFrog(rng: Rng) {
  const [back, flank, belly, mark, toes] = rng.pick(COATS);
  const isTree = rng.chance(0.5);
  return {
    back, flank, belly, mark, toes, pattern: rng.pick(PATTERNS), flankMark: rng.pick(FLANKS), snout: rng.pick(SNOUTS), pupil: rng.pick(PUPILS), markMany: rng.range(0.2, 0.9), markSize: rng.range(0.6, 1.5), markRim: rng.chance(0.3) ? 0.8 : 0,
    fat: isTree ? rng.range(0.78, 0.95) : rng.range(1, 1.45), pads: isTree ? rng.range(0.5, 1) : 0, legThick: isTree ? rng.range(0.6, 0.8) : rng.range(0.9, 1.35), eyeSize: isTree ? rng.range(1, 1.4) : rng.range(0.75, 1.05), headWide: rng.range(0.9, 1.3),
    warts: !isTree && rng.chance(0.4) ? rng.range(0.3, 1) : 0, horns: rng.chance(0.12) ? rng.range(0.4, 1) : 0, stripe: rng.chance(0.2) ? 1 : 0, sac: rng.chance(0.2) ? rng.range(0.6, 1) : 0,
  };
}
