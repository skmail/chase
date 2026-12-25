/** Well-known foxes as settings, and the coats that a new variation picks from. */
import type { Rng } from "../../../kit/rng.ts";

const SILVER = { coat: "#2b2a2c", shade: "#1a191b", pale: "#b9b8b8", dark: "#171618", tip: "#e6e3dd", mask: 0.06, stockings: 1, cape: 0.8, frost: 0.85, eye: "#96672c" } as const;
const CROSS = { coat: "#a37450", shade: "#2e2826", pale: "#cbb9a2", dark: "#1e1a1a", tip: "#e8e2d8", mask: 0.35, stockings: 1, cape: 0.42, frost: 0.4 } as const;
const SNOW = { coat: "#e4e1da", shade: "#d2cec6", pale: "#efede8", dark: "#bdb8b0", tip: "#efede8", mask: 0.8, stockings: 0, cape: 0, frost: 0, eye: "#86592a" } as const;
const SUMMER = { coat: "#7d6e60", shade: "#52473f", pale: "#c3b59f", dark: "#574a40", tip: "#8f8072", mask: 0.75, stockings: 0.2, cape: 0.42, frost: 0.1, eye: "#8c602c" } as const;
const SAND = { coat: "#d0b083", shade: "#b08a5c", pale: "#efe5d3", dark: "#a07c55", tip: "#3a2c24", mask: 1, stockings: 0, cape: 0, frost: 0, eye: "#5e3a1c" } as const;
const ARCTIC = { height: 0.29, bodyLength: 1.02, headSize: 0.96, snout: 0.8, jaw: 1.06, width: 1.05, earLength: 0.62, earRound: 1, legLength: 0.92 } as const;

export const KINDS = {
  redFox: {},
  winterCoat: { coat: "#aa6c45", shade: "#70422b", hairLength: 0.95, ruff: 1, brush: 1, belly: 0.4, headTurn: -0.35, neckRaise: 0.62, tailRaise: 0.24, bodyLength: 0.98, stockings: 0.9 },
  silverFox: { ...SILVER, hairLength: 0.7, ruff: 0.75, brush: 0.9, headTurn: 0.3, neckRaise: 0.9, tailRaise: 0.1 },
  arcticWhite: { ...SNOW, ...ARCTIC, hairLength: 1, ruff: 0.8, brush: 1, belly: 0.6, tailLength: 0.92, headTurn: 0.25, neckRaise: 0.6, tailRaise: 0.3 },
  arcticSummer: { ...SUMMER, ...ARCTIC, legLength: 1.04, hairLength: 0.1, ruff: 0.15, brush: 0.3, belly: 0, tailLength: 0.85, headTurn: -0.25, neckRaise: 0.72, tailRaise: 0.06 },
  desertFox: { ...SAND, height: 0.2, bodyLength: 0.94, headSize: 1.16, width: 1.02, snout: 0.76, jaw: 0.86, earLength: 1.75, earWidth: 1.3, earRound: 0.35, eyeSize: 1.22, eyeOpen: 1.05, legLength: 0.98, legThickness: 0.9, hairLength: 0.35, ruff: 0.4, brush: 0.35, tailLength: 0.88, tailTip: 0.55, headTurn: 0.35, neckRaise: 0.88, tailRaise: 0.14 },
  cub: { height: 0.2, bodyLength: 0.86, headSize: 1.22, width: 1.06, snout: 0.7, jaw: 0.95, earLength: 0.82, earRound: 0.4, eyeSize: 1.22, eyeOpen: 1.05, legLength: 0.94, belly: 0.4, hairLength: 0.4, ruff: 0.2, brush: 0.25, tailLength: 0.7, coat: "#a3734a", shade: "#6f4d35", eye: "#8d8468", headTurn: -0.3, neckRaise: 0.85, tailRaise: 0.12, stockings: 0.75, tailTip: 0.5 },
  sneaking: { neckRaise: 0.3, headTurn: 0, earBack: 0.35, tailRaise: 0.4, legLength: 0.94, eyeOpen: 0.85, coat: "#a0694a" },
} as const;

export function varyFox(rng: Rng) {
  // Red foxes from pale to dark are the most, as in the wild.
  const coats = [{}, { coat: "#b07b52", shade: "#7a5138" }, { coat: "#945b3d", shade: "#5a3828" }, { coat: "#a98458", shade: "#76583d" }, CROSS, SILVER, SNOW, SUMMER, SAND];
  return {
    ...rng.pick(coats),
    headTurn: rng.range(-0.5, 0.5),
    neckRaise: rng.range(0.3, 0.95),
    earBack: rng.chance(0.2) ? rng.range(0.3, 0.8) : 0,
    eyeOpen: rng.range(0.85, 1.05),
    headSize: rng.range(0.95, 1.12),
    snout: rng.range(0.82, 1.08),
  };
}
