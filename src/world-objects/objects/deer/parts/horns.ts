/** What stands on the forehead: antlers with tines, or ringed horns as those of a gazelle. Both go with the head. */
import type { Animal } from "../../../kit/animal.ts";
import { addAntlers, addHorns, type Stand } from "../../../kit/horns.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";

export interface Crown {
  horns: "antlers" | "ringed horns";
  antlerSize: number;
  tines: number;
  antlerSpread: number;
  antlerCurve: number;
  palm: number;
  antlerThickness: number;
  hornLength: number;
  hornThickness: number;
  hornLean: number;
  hornBow: number;
  hornTips: number;
  hornSpread: number;
  hornLyre: number;
  hornRings: number;
  hornRelief: number;
}

function standOf({ spine, headKey, scale, build }: Animal): Stand {
  const [root, front] = [spine.at(headKey(0.13), Math.PI), spine.at(headKey(0.8), Math.PI)];
  const side = spine.section(headKey(0.13)).side.clone().normalize();
  const fore = front.sub(root).normalize().applyAxisAngle(side, 0.6 * (side.z > 0 ? 1 : -1));
  const up = side.clone().cross(fore).normalize();
  if (up.y < 0) up.negate();
  return { at: root.addScaledVector(up, -0.012 * scale * build.headSize), fore, up, side, apart: 0.032 * scale * build.headSize };
}

export function addCrown(skin: Skin, deer: Animal, p: Crown, { detail, exaggeration, rng }: { detail: number; exaggeration: number; rng: Rng }): void {
  const stand = standOf(deer);
  const { scale, build } = deer;
  const thick = 1 + exaggeration * 0.4;
  if (p.horns === "antlers") {
    addAntlers(skin, stand, { size: p.antlerSize * scale * (1 + exaggeration * 0.1), tines: p.tines, spread: p.antlerSpread, curve: p.antlerCurve, palm: p.palm, thick: p.antlerThickness * thick }, detail, rng.fork("antlers"));
    return;
  }
  addHorns(skin, { ...stand, apart: stand.apart * 0.72 }, {
    length: p.hornLength * scale * build.headSize, thick: p.hornThickness * thick, lean: p.hornLean, bow: p.hornBow, tip: p.hornTips, spread: p.hornSpread, lyre: p.hornLyre, twist: 0, round: 1, rings: p.hornRings, relief: p.hornRelief,
  }, detail, rng.fork("horns"));
}
