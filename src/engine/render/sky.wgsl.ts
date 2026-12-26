import { AIR_WGSL } from './air.wgsl.ts';
import { FRAME_WGSL } from './frame.wgsl.ts';

/** Sky from haze, not from a picture: smooth at each angle, so a slow camera move cannot shimmer. */
export const SKY_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}
@fragment fn sky(in: Cover) -> @location(0) vec4f {
  let ray = normalize(view.forward.xyz + view.right.xyz * in.screen.x + view.up.xyz * in.screen.y);
  // A matte disc with a soft edge, about 1.6 degrees wide. No glow around it.
  let disc = smoothstep(0.99988, 0.99992, dot(ray, look.sunDirection)) * smoothstep(-0.002, 0.002, ray.y);
  let night = look.night.x;
  if (night < 0.01) { return vec4f(clouded(mix(airAt(ray), look.sun, disc), ray), 1.0); }
  let air = clouded(mix(airAt(ray), look.sun, disc * (1.0 - night)) + starsAt(ray) * night, ray);
  return vec4f(moonOver(air, ray, night), 1.0);
}

/** How thick the clouds are at a place of their layer. Large banks carry small heaps, and the wind moves them slowly. */
fn cloudAt(p: vec2f) -> f32 {
  let drift = vec2f(view.eye.w * 0.012, view.eye.w * 0.005);
  var sum = 0.0;
  var share = 0.52;
  var at = vec3f(p + drift, view.eye.w * 0.006);
  for (var k = 0; k < 5; k++) {
    sum += lump(at) * share;
    at = vec3f(at.x * 0.8 - at.y * 0.6, at.x * 0.6 + at.y * 0.8, at.z) * 2.07 + 3.7;
    share *= 0.5;
  }
  return smoothstep(0.47, 0.78, sum);
}
/** Clouds are lit from the side of the sun: a bright seam there, a cool belly away from it. The haze takes them at the horizon. */
fn clouded(sky: vec3f, ray: vec3f) -> vec3f {
  let up = smoothstep(0.015, 0.16, ray.y);
  if (up <= 0.0) { return sky; }
  // A layer that bends down to the horizon, else the far clouds would be endless and thin.
  let p = ray.xz / (ray.y + 0.16) * 1.5;
  let thick = cloudAt(p);
  if (thick <= 0.0) { return sky; }
  let sunward = normalize(look.sunDirection.xz) * 0.22;
  let behind = cloudAt(p + sunward);
  let near = pow(saturate(dot(ray, look.sunDirection) * 0.5 + 0.5), 6.0);
  let seam = saturate(1.0 - behind * 1.1) * (0.3 + 1.1 * near) + near * (1.0 - thick) * 0.7;
  let body = mix(look.zenith, look.horizon, 0.62) * mix(1.12, 0.8, thick) + look.sunHaze * seam * 0.85;
  return mix(sky, body, thick * up * 0.88);
}

fn dotted(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn cloudy(p: vec2f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dotted(i), dotted(i + vec2f(1.0, 0.0)), u.x), mix(dotted(i + vec2f(0.0, 1.0)), dotted(i + 1.0), u.x), u.y);
}

/** Few stars, each as wide as some points of the picture, so that they never flicker. The haze at the horizon hides them. */
fn starsAt(ray: vec3f) -> vec3f {
  let p = vec2f(atan2(ray.x, -ray.z), ray.y) * 34.0;
  let cell = floor(p);
  let luck = dotted(cell + 3.0);
  if (luck < 0.62) { return vec3f(0.0); }
  let at = vec2f(dotted(cell + 11.0), dotted(cell + 23.0)) * 0.7 + 0.15;
  let light = smoothstep(0.055 * luck, 0.0, length(p - cell - at)) * (luck - 0.55);
  return mix(vec3f(0.7, 0.8, 1.0), vec3f(1.0, 0.86, 0.7), dotted(cell + 41.0)) * light * smoothstep(0.03, 0.3, ray.y) * 1.3;
}

/** Radius of the moon as a sine: about three degrees, as a long lens shows it. */
const MOON = 0.056;
/** A matte moon with its dark seas. Low over the land it is warm, and the haze eats its lower edge. */
fn moonOver(air: vec3f, ray: vec3f, night: f32) -> vec3f {
  let to = look.sunDirection;
  let right = normalize(cross(to, vec3f(0.0, 1.0, 0.0)));
  let at = vec2f(dot(ray, right), dot(ray, cross(right, to))) / MOON;
  let far = length(at);
  if (dot(ray, to) < 0.0) { return air; }
  // A soft veil of lit mist around it, much weaker than the disc.
  let veil = look.sun * 0.16 * exp(-max(far - 1.0, 0.0) * 0.75) * night;
  let seas = cloudy(at * 1.7 + 4.0) * 0.6 + cloudy(at * 4.1 + 9.0) * 0.27 + cloudy(at * 9.7) * 0.13;
  let form = mix(0.62, 1.0, smoothstep(0.36, 0.6, seas)) * mix(1.0, 0.82, far * far);
  let disc = smoothstep(1.015, 0.985, far) * night * smoothstep(0.0, 0.05, ray.y) * mix(0.72, 1.0, smoothstep(-1.0, 0.4, at.y));
  return mix(air + veil, look.sun * form, disc);
}
`;
