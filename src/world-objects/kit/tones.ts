/** Light in clean steps, dots and hatching, for the three.js material. Everything reads the finished light, so shadows of other things count too. */
import * as MATHS from "../maths/index.ts";
import { diffuseColor, float, floor, fwidth, log2, luminance, max, mix, normalView, output, positionViewDirection, screenCoordinate, screenSize, smoothstep, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import type { Tones } from "./styles.ts";

type Num = MATHS.Node<"float">;
/** A step with an edge that is one point of the screen wide, however far away it is. */
const step = (at: Num, from: number) => {
  const wide = max(fwidth(at).mul(0.8), 0.004);
  return smoothstep(float(from).sub(wide), float(from).add(wide), at);
};

/** Dots on a turned grid. They grow with the dark and flow together in the deepest shadow. */
function dots(dark: Num): Num {
  const pitch = screenSize.y.div(120);
  const { x, y } = screenCoordinate;
  const place = vec2(x.add(y), x.sub(y)).mul(Math.SQRT1_2).div(pitch);
  const far = place.fract().sub(0.5).length();
  const radius = dark.sqrt().mul(0.72);
  const soft = float(0.8).div(pitch);
  return smoothstep(radius.sub(soft), radius.add(soft), far).oneMinus().mul(smoothstep(0.02, 0.1, dark));
}

/** Pencil lines that lie on the form. Their distance on the screen stays about the same, near and far. */
function lines(across: Num, along: Num, dark: Num): Num {
  const wobble = across.add(along.mul(9).sin().mul(0.002));
  const wide = max(fwidth(across).length(), 1e-6);
  const level = log2(wide.mul(7));
  const one = (n: Num) => {
    const pitch = n.exp2();
    const far = wobble.div(pitch).fract().sub(0.5).abs();
    const thick = dark.mul(0.3);
    const soft = wide.div(pitch).mul(0.7);
    return smoothstep(thick.sub(soft), thick.add(soft), far).oneMinus();
  };
  const low = floor(level);
  return mix(one(low), one(low.add(1)), smoothstep(0.35, 0.65, level.sub(low))).mul(smoothstep(0, 0.12, dark));
}

const tint = (colour: string) => uniform(new MATHS.Color(colour)) as unknown as MATHS.Node<"vec3">;

export function toned({ shadow, half, from, rim, ink, inkColor }: Tones): MATHS.Node<"vec4"> {
  const base = diffuseColor.rgb;
  const light = luminance(output.rgb).div(max(luminance(base), 0.004)) as unknown as Num;
  const [low, high] = [step(light, from[0]), step(light, from[1])];
  const facing = normalView.dot(positionViewDirection).clamp(0, 1);
  const edge = step(facing.oneMinus() as unknown as Num, 0.72).mul(rim).mul(low);
  let lit = base.mul(mix(mix(tint(shadow), tint(half), low), vec3(1), high)).add(mix(base, vec3(1), 0.35).mul(edge)) as unknown as MATHS.Node<"vec3">;
  const dark = light.div(from[1] * 1.15).oneMinus().clamp(0, 1) as unknown as Num;
  if (ink === "dots") lit = mix(lit, base.mul(tint(inkColor)), dots(dark).mul(0.85)) as unknown as MATHS.Node<"vec3">;
  if (ink === "hatch") {
    const [u, v] = [uv().x as unknown as Num, uv().y as unknown as Num];
    const first = lines(u.add(v.mul(0.35)) as unknown as Num, v, dark);
    const second = lines(v.sub(u.mul(0.35)) as unknown as Num, u, dark.sub(0.38).mul(1.6).clamp(0, 1) as unknown as Num);
    lit = mix(lit, tint(inkColor), max(first, second).mul(0.8)) as unknown as MATHS.Node<"vec3">;
  }
  // At night there is nothing to see.
  return vec4(lit.mul(smoothstep(0, 0.08, light)), output.a) as unknown as MATHS.Node<"vec4">;
}
