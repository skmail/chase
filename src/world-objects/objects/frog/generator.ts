import { clamp, mix, nothing } from "../../kit/animal.ts";
import { defineGenerator } from "../../kit/contract.ts";
import { against, blend, LIGHT } from "../../kit/creature.ts";
import { setRig } from "../../kit/rig.ts";
import { Skin } from "../../kit/shape.ts";
import { Box3, Group, Line3, Mesh, Vector3 } from "../../maths/index.ts";
import { bonesOf } from "./parts/bones.ts";
import { coatOf } from "./parts/coat.ts";
import { CONTROLS, GROUPS } from "./parts/controls.ts";
import { addGear } from "./parts/gear.ts";
import { addEyeballs, addMouth, addSac, addWebs } from "./parts/face.ts";
import { clayOf, mouthLine, shapeFrog } from "./parts/form.ts";
import { frameOf, NECK } from "./parts/frame.ts";
import { addSticks, growHide } from "./parts/hide.ts";
import { LOOKS, varyFrog } from "./parts/looks.ts";
import { frogMoves } from "./parts/moves.ts";
import { frogPixel, SKINS, wetPixel } from "./textures/skin.ts";

/** Short edges in these balls, and longer ones little by little around them. */
const fineIn = (balls: readonly { at: Vector3; reach: number }[], least: number, most: number) => (x: number, y: number, z: number) => balls.reduce((own, { at, reach }) => Math.min(own, mix(least, most, clamp((Math.hypot(x - at.x, y - at.y, z - at.z) / reach - 1) / 0.6, 0, 1))), most);

export default defineGenerator({
  params: CONTROLS,
  presets: LOOKS,
  groups: GROUPS,
  vary: varyFrog,
  build(p, { rng, style, theme, surface }) {
    const { detail, exaggeration } = style;
    const scale = p.length;
    // Few large faces cannot show thin toes.
    const stout = 1 + 1.7 * clamp((0.9 - detail) / 0.6, 0, 1);
    const shape = { ...p, headWide: p.headWide * (1 + exaggeration * 0.12), eyeSize: p.eyeSize * (1 + exaggeration * 0.25), toeThick: p.toeThick * stout, legThick: Math.max(Math.min(p.legThick, 0.15 + 1.3 * Math.min(p.thigh, p.shank, p.foot)), 0.55 * stout), armThick: Math.max(p.armThick, 0.6 * stout) };
    const placed = rng.fork("feet");
    const frame = frameOf(shape, [0, 1, 2, 3].map(() => placed.range(-1, 1)));
    const { trunk, limbs, toes, eyes, feet } = shapeFrog(shape, frame, rng.fork("warts"), detail);
    const bones = bonesOf(frame, NECK);
    const skins = { skin: new Skin(), wet: new Skin(), gear: new Skin() };

    const line = mouthLine(trunk, frame, 0);
    const pieces = line.slice(1).map((to, i) => new Line3(line[i], to));
    const [near, ball] = [new Vector3(), new Vector3()];
    const mouth = (at: Vector3) => pieces.reduce((least, piece) => Math.min(least, piece.closestPointToPoint(ball.copy(at), true, near).distanceTo(at)), Infinity);
    const size = 0.0215 / Math.max(detail, 0.12) ** 0.9;
    const look = { frame, toes, scale, paint: coatOf(p, eyes, mouth, rng.fork("marks").range(0, 40)) };
    growHide(skins.skin, trunk, { ...look, size, fine: fineIn(eyes.map(({ at, r }) => ({ at, reach: r * 1.6 })), size * 0.45, size), most: 16000 * Math.min(detail, 1.2) });
    limbs.forEach((bars, limb) => {
      if (detail < 0.5) return addSticks(skins.skin, bars, limb, look);
      for (const bar of bars) growHide(skins.skin, clayOf(bar), { ...look, piece: { limb, bone: bar.bone }, size: size * 0.55, fine: fineIn(bar.bone < 2 ? [] : [feet[limb]!], size * 0.4, size * 0.55), most: 5000 * Math.min(detail, 1.2) });
    });
    addEyeballs(skins.wet, { eyes }, { pupil: p.pupil, wide: p.pupilWide, iris: against(p.eye), ring: against(p.ring), detail, scale });
    addMouth(skins.wet, line, { wide: p.mouth, detail, scale });
    addWebs(skins.wet, frame, toes, { web: p.web, tint: blend(against(p.toes), against(p.flank), 0.4), detail, scale });
    const sac = addSac(skins.wet, frame, eyes, { size: p.sacSize, out: p.sac, tint: against(p.sacColor), detail, scale });

    addGear(skins.gear, trunk, frame, { theme, detail, scale, rng: rng.fork("theme") });

    const plain = { draw: nothing, relief: nothing };
    const materials = {
      skin: surface({ name: "skin", color: LIGHT, texture: { pixel: frogPixel, metres: scale * 0.8, reliefDepth: scale * mix(0.004, 0.012, p.grain), vars: { kind: SKINS.indexOf(p.skin), grain: p.grain }, tuning: { wear: 0.05, gaps: 0.2 }, ...plain } }),
      wet: surface({ name: "wet", color: LIGHT, texture: { pixel: wetPixel, metres: scale * 0.4, reliefDepth: scale * 0.0006, tuning: { wear: 0.03, gaps: 0.1 }, ...plain } }),
      gear: surface({ name: "gear", color: LIGHT, texture: { pixel: wetPixel, metres: scale * 0.4, reliefDepth: scale * 0.0006, tuning: { wear: 0.6 }, ...plain } }),
    };
    const body = new Group().add(new Mesh(skins.skin.geometry(), materials.skin), new Mesh(skins.wet.geometry(), materials.wet));
    if (skins.gear.triangles > 0) body.add(new Mesh(skins.gear.geometry(), materials.gear));
    const floor = new Box3().setFromObject(body).min.y;
    body.position.y = -floor;
    const rig = bones.map((bone) => ({ ...bone, at: [bone.at[0] * scale, bone.at[1] * scale - floor, bone.at[2] * scale] as const }));
    // Long legs throw a light body far.
    const hop = clamp((1.2 * (shape.thigh + shape.shank)) / shape.fat ** 1.3, 1, 3.4);
    const group = new Group().add(body);
    setRig(group, { bones: rig, clips: frogMoves({ frame, bones: rig, scale, floor, sac, hop, tail: p.tail, thick: 0.034 * p.legThick, toes: 0.34 * p.toeLong + 0.03, high: 0.21 * hop, breath: p.breath }) });
    return group;
  },
});
