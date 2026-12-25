/** The lions that everybody knows, as settings, and new ones. */
import type { Rng } from "../../../kit/rng.ts";

const female = { mane: 0, shoulders: 0, bellyMane: 0, elbows: 0.1, height: 1.02, muscle: 0.5, legThickness: 0.94, neckThickness: 0.95, neckRaise: 0.6, headSize: 0.95, earSize: 1.02, earAside: 0.28, tailThick: 0.6, tuft: 0.8 };

export const LOOKS = {
  lion: {},
  lioness: female,
  "young lion": { tailLength: 0.8, mane: 0.42, maneCrown: 0.75, maneBreast: 0.7, shoulders: 0, bellyMane: 0, elbows: 0.15, maneWild: 0.45, maneDark: 0.3, height: 1.05, muscle: 0.5, belly: 0.2, legThickness: 0.95, neckThickness: 0.95, headSize: 0.97, earSize: 0.9, earAside: 0.45, spots: 0.15, maneFront: "#b8935c", maneBack: "#7d5a35" },
  "old lion": { mane: 0.85, legThickness: 0.94, maneWild: 0.75, maneCrown: 0.8, maneDark: 0.8, shoulders: 0.35, belly: 0.05, muscle: 0.3, hump: 0.35, neckRaise: 0.52, tailRaise: 0.32, eyeOpen: 0.86, scars: 11, nick: 0.8, grey: 0.8, dust: 0.45, cloud: 0.6, coat: "#a5855c", maneFront: "#94795a", maneBack: "#33271f" },
  "white lion": { mane: 0.95, neckRaise: 0.86, headTurn: 0.55, tailRaise: 0.5, tailCurl: 0.45, maneFall: 0.15, maneCrown: 1.3, slope: 0.25, maneDark: 0.45, coat: "#ddd3c0", light: "#f4eee2", dark: "#b9a88d", maneFront: "#e2d8c4", maneBack: "#b3a083", nose: "#a8766a", eye: "#8fb0b8", tip: "#b8a88e", earBack: 0.35, saddle: 0.1 },
  "black-maned lion": { neckRaise: 0.5, headTurn: -0.3, tailRaise: 0.3, tailCurl: 0.3, maneBreast: 1.2, maneNeck: 1.25, shoulders: 0.7, legThickness: 1.08, bodyLength: 1.06, bellyMane: 0.7, elbows: 0.8, maneDark: 1, height: 1.22, muscle: 0.8, coat: "#ab8350", maneFront: "#6b4a2e", maneBack: "#1c1512" },
  cub: { ...female, height: 0.42, bodyLength: 0.88, legLength: 0.9, legThickness: 1.25, pawSize: 1.25, belly: 0.6, muscle: 0.25, neckLength: 0.88, headSize: 1.32, muzzleLong: 0.82, jaw: 0.94, eyeSize: 1.35, earSize: 1.2, earAside: 0.4, tailLength: 0.62, tailThick: 0.75, tuft: 0.25, whiskers: 0.8, spots: 0.75, mask: 0.8, elbows: 0, coat: "#bd9761", eye: "#6f7f86", dust: 0 },
} as const;

const COATS = [["#b08c5c", "#e6d5b5", "#7d5a35"], ["#a5794a", "#dcc49c", "#6a472a"], ["#c9a670", "#efe2c6", "#8f6c42"], ["#ddd3c0", "#f4eee2", "#b9a88d"], ["#9a7c5a", "#d8c8ab", "#5f4a35"]] as const;
const MANES = [["#ad8a5a", "#4a372a"], ["#8a6238", "#231a15"], ["#c29a5e", "#8c6238"], ["#9a5a30", "#4c2718"], ["#d8ccb4", "#a89678"]] as const;

/** A lion that nobody has met yet. */
export function varyLion(rng: Rng) {
  const [coat, light, dark] = rng.pick(COATS);
  const [maneFront, maneBack] = rng.pick(MANES);
  const isMale = rng.chance(0.75);
  const isOld = rng.chance(0.3);
  return {
    ...(isMale ? { mane: rng.range(0.4, 1), shoulders: rng.range(0, 1), bellyMane: rng.chance(0.4) ? rng.range(0.4, 1) : 0 } : female),
    coat, light, dark, maneFront, maneBack, maneCrown: rng.range(0.6, 1.3), maneBreast: rng.range(0.7, 1.4), maneCurl: rng.range(0, 2.4), maneWild: rng.range(0, 0.8), maneDark: rng.range(0.2, 1),
    height: isMale ? rng.range(1, 1.3) : rng.range(0.92, 1.08), muscle: rng.range(0.3, 0.9), belly: rng.range(0.05, 0.6), headSize: rng.range(0.92, 1.08), muzzleLong: rng.range(0.9, 1.08), earAside: rng.range(0.2, 0.8),
    scars: isOld ? Math.round(rng.range(4, 13)) : 0, nick: isOld ? rng.range(0.3, 1) : 0, grey: isOld ? rng.range(0.4, 1) : 0, eye: rng.pick(["#a8853f", "#8a6a2c", "#8fb0b8", "#7d8a4a"]),
  };
}
