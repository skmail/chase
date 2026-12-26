/** The measured body of a lion with its own proportions: from the settings to a species that all kit parts understand. */
import { type Build, clamp, mix, movesOf, type Species, VOICES } from "../../../kit/animal.ts";
import { type FaceTraits, type HeadLines, mixOf, rowsOf, STATIONS } from "../../../kit/species.ts";

export interface Form {
  height: number; bodyLength: number; belly: number; muscle: number; chest: number; slope: number; hump: number; legLength: number; legThickness: number; pawSize: number;
  neckLength: number; neckThickness: number; neckRaise: number; headTurn: number; headSize: number; headWide: number; muzzleLong: number; jaw: number; bridge: number; tailThick: number; mane: number;
}
export interface LionBody { species: Species; lines: HeadLines; traits: FaceTraits; build: Build; /** Half the thickness of the tail along it, in parts of the height. */ tail: (t: number) => number }

const bell = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));

export function lionBody(p: Form): LionBody {
  const { species, lines: traced, traits } = mixOf([["lion", 1]], "paw");
  const long = traced.nose * p.muzzleLong;
  const lines: HeadLines = {
    ...traced,
    nose: long,
    top: traced.top.map((y, i) => y + p.bridge * 0.085 * long * (STATIONS[i]! > 0 ? Math.sin(Math.PI * STATIONS[i]!) : 0)),
    bottom: traced.bottom.map((y, i) => mix(y, traced.top[i]! + (y - traced.top[i]!) * p.jaw, clamp(STATIONS[i]! * 2 + 1.5))),
    half: traced.half.map((half) => half * p.headWide),
  };
  const last = species.trunk.length - 1;
  const trunk = species.trunk.map(([x, back, belly, half, top, bottom], i) => {
    const more = p.hump * 0.05 * bell(i - last + 1, 1.3);
    const fall = p.slope * 0.12 * clamp((last - i) / last) ** 1.2;
    return [x, back + more - fall, belly - fall * 0.45, half, top, bottom] as const;
  });
  const { hind } = species;
  const fall = p.slope * 0.1;
  return {
    lines,
    traits,
    tail: (t) => p.tailThick * mix(1.25, 0.8, t) * (0.056 - 0.014 * t),
    species: {
      ...species,
      trunk,
      ...rowsOf(lines),
      hind: { ...hind, root: [hind.root[0], hind.root[1] - fall], pivot: [hind.pivot[0], hind.pivot[1] - fall * 1.1], joint: [hind.joint[0], hind.joint[1] - fall * 0.45] },
      tail: { ...species.tail, thick: 0.05 * p.tailThick },
      moves: { ...movesOf({ eats: "meat", soft: true, mane: Math.min(p.mane, 1) }), ...VOICES },
    },
    build: { height: p.height, bodyLength: p.bodyLength, belly: p.belly, muscle: p.muscle, chest: p.chest, neckLength: p.neckLength, neckThickness: p.neckThickness, neckRaise: p.neckRaise, headSize: p.headSize, headTurn: p.headTurn, legLength: p.legLength, legThickness: p.legThickness, footSize: p.pawSize, raiseLeg: 0, walk: 0, age: 0 },
  };
}
