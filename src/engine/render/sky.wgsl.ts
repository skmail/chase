import { AIR_WGSL } from './air.wgsl.ts';
import { FRAME_WGSL } from './frame.wgsl.ts';

/** Sky from haze, not from a picture: smooth at each angle, so a slow camera move cannot shimmer. */
export const SKY_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}
@fragment fn sky(in: Cover) -> @location(0) vec4f {
  let ray = normalize(view.forward.xyz + view.right.xyz * in.screen.x + view.up.xyz * in.screen.y);
  // A matte disc with a soft edge, about 1.6 degrees wide. No glow around it.
  let disc = smoothstep(0.99988, 0.99992, dot(ray, look.sunDirection)) * smoothstep(-0.002, 0.002, ray.y);
  return vec4f(mix(airAt(ray), look.sun, disc), 1.0);
}
`;
