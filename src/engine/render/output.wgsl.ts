import { FRAME_WGSL } from './frame.wgsl.ts';

/** Scene light to the screen: exposure, tone curve, sRGB, dither. */
export const OUTPUT_WGSL = /* wgsl */ `${FRAME_WGSL}
@group(1) @binding(0) var scene: texture_2d<f32>;

// Khronos PBR Neutral: colours below the shoulder stay as they were authored, and only highlights are compressed.
fn neutral(light: vec3f) -> vec3f {
  let start = 0.8 - 0.04;
  let low = min(light.r, min(light.g, light.b));
  let offset = select(0.04, low - 6.25 * low * low, low < 0.08);
  let color = light - offset;
  let peak = max(color.r, max(color.g, color.b));
  if (peak < start) { return color; }
  let room = 1.0 - start;
  let newPeak = 1.0 - room * room / (peak + room - start);
  let pale = 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0);
  return mix(color * newPeak / peak, vec3f(newPeak), pale);
}

fn encode(color: vec3f) -> vec3f {
  return select(1.055 * pow(color, vec3f(1.0 / 2.4)) - 0.055, color * 12.92, color <= vec3f(0.0031308));
}

@fragment fn output(in: Cover) -> @location(0) vec4f {
  let light = textureLoad(scene, vec2u(in.position.xy), 0).rgb * look.exposure;
  let color = encode(saturate(neutral(light)));
  // The same pattern in each frame: it hides the steps of 8 bits and cannot flicker.
  let grain = fract(52.9829189 * fract(dot(floor(in.position.xy), vec2f(0.06711056, 0.00583715))));
  return vec4f(color + (grain - 0.5) / 255.0, 1.0);
}
`;
