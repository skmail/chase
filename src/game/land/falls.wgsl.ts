import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { worldWgsl } from './world.wgsl.ts';

/** Points of the sheet of water across and down, and the clouds of spray at its foot. */
export const SHEET = { across: 24, down: 48 } as const;
export const CLOUDS = 26;

export const FALLS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${worldWgsl(1)}
/** foot: the middle of its foot relative to the camera, and how high the lip is over it. face: which way it looks along x and z, and half its width. */
struct Fall { foot: vec4f, face: vec4f }
@group(2) @binding(0) var<uniform> fall: Fall;

struct Sheet { @builtin(position) clip: vec4f, @location(0) place: vec3f, @location(1) uv: vec2f, @location(2) normal: vec3f }

/** The rock behind it breaks the water at some ledges: metres that it stands out there. */
fn outAt(down: f32, x: f32) -> f32 {
  let ledges = 0.5 * smoothstep(0.3, 0.36, down) + 0.45 * smoothstep(0.62, 0.67, down);
  return 0.25 + 1.1 * sqrt(max(down, 0.0)) + ledges * (0.6 + 0.4 * sin(x * 4.0 + down * 3.0)) + 0.22 * cos(x * 1.5);
}
fn sheetAt(u: f32, down: f32) -> vec3f {
  let x = (u - 0.5) * 2.0;
  let wide = fall.face.z * (0.72 + 0.4 * down);
  let out_ = outAt(down, x);
  let right = vec3f(-fall.face.y, 0.0, fall.face.x);
  // Over the lip it comes flat out of the river above.
  let back = 2.2 * smoothstep(0.06, 0.0, down);
  let high = fall.foot.w * (1.0 - down) - 0.25 * down;
  return fall.foot.xyz + right * x * wide + vec3f(fall.face.x, 0.0, fall.face.y) * (out_ - 1.0 - back) + vec3f(0.0, high, 0.0);
}

@vertex fn sheet(@builtin(vertex_index) index: u32) -> Sheet {
  let cell = index / 6u;
  let corner = array(vec2u(0, 0), vec2u(0, 1), vec2u(1, 0), vec2u(1, 0), vec2u(0, 1), vec2u(1, 1))[index % 6u];
  let at = vec2f(vec2u(cell % ${SHEET.across}u, cell / ${SHEET.across}u) + corner) / vec2f(${SHEET.across}.0, ${SHEET.down}.0);
  let down = at.y * at.y * 0.4 + at.y * 0.6;
  var out: Sheet;
  out.place = sheetAt(at.x, down);
  let across = sheetAt(at.x + 0.02, down) - sheetAt(at.x - 0.02, down);
  let along = sheetAt(at.x, down + 0.01) - sheetAt(at.x, down - 0.01);
  out.normal = normalize(cross(along, across));
  out.normal *= sign(dot(out.normal, vec3f(fall.face.x, 0.4, fall.face.y)));
  out.uv = vec2f(at.x, down);
  out.clip = view.projection * vec4f(out.place, 1.0);
  return out;
}

/** Soft noise that is the same again after 64 cells down. */
fn cells(p: vec2f) -> f32 {
  let i = vec2i(floor(p));
  let f = p - floor(p);
  let u = f * f * (3.0 - 2.0 * f);
  let y = vec2i(i.y & 63, (i.y + 1) & 63);
  return mix(mix(hash2(vec2i(i.x, y.x)), hash2(vec2i(i.x + 1, y.x)), u.x), mix(hash2(vec2i(i.x, y.y)), hash2(vec2i(i.x + 1, y.y)), u.x), u.y);
}

@fragment fn falling(in: Sheet) -> @location(0) vec4f {
  let time = world.eye.w;
  let x = in.uv.x * fall.face.z * 2.0;
  // The water gets faster on its way down, so the veils of it get longer. In 1024 seconds all of them run a whole number of rounds.
  let down = sqrt(in.uv.y + 0.03) * 13.0;
  let veil = cells(vec2f(x * 1.7 + 3.0, down * 0.9 - time * 4.0));
  let lace = cells(vec2f(x * 4.6, down * 2.2 - time * 9.0));
  let drops = cells(vec2f(x * 10.0 + 7.0, down * 5.0 - time * 20.0));
  let body = veil * 0.5 + lace * 0.32 + drops * 0.18;
  // In the middle it is thick, and at its sides it comes apart.
  let side = 1.0 - pow(abs(in.uv.x * 2.0 - 1.0), 2.2);
  let thick = smoothstep(0.3, 0.72, body + side * 0.34 - 0.1 * in.uv.y) * smoothstep(0.0, 0.16, side);
  let normal = normalize(in.normal + vec3f(veil - 0.5, lace - 0.5, drops - 0.5) * 0.7);
  let open = 0.75;
  let around = skylight(normal, open);
  let lit = look.sunLight * sunAt(in.place, normal) * (0.25 + 0.75 * saturate(dot(normal, look.sunDirection) * 0.6 + 0.4));
  // Three tones: dark clear water over the lip, grey green in the thin parts, and white where it is broken.
  let white = smoothstep(0.42, 0.75, body + 0.24 * smoothstep(0.0, 0.5, in.uv.y));
  let color = mix(vec3f(0.1, 0.15, 0.14), vec3f(0.56, 0.6, 0.6), white);
  return vec4f(hazed(color * (around + lit * 0.3), in.place), thick * mix(0.55, 0.94, white) * smoothstep(1.0, 0.97, in.uv.y));
}

struct Cloud { @builtin(position) clip: vec4f, @location(0) across: vec2f, @location(1) light: vec4f, @location(2) high: f32 }
/** Spray that rises from the foot, swells and goes away with the air. */
@vertex fn cloud(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Cloud {
  let corner = array(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[index];
  let luck = vec3f(hash2(vec2i(i32(number), 3)), hash2(vec2i(i32(number), 7)), hash2(vec2i(i32(number), 11)));
  // Whole rounds in 1024 seconds.
  let age = fract(world.eye.w * floor(180.0 + luck.x * 110.0) / 1024.0 + luck.y);
  let right = vec3f(-fall.face.y, 0.0, fall.face.x);
  let ahead = vec3f(fall.face.x, 0.0, fall.face.y);
  let at = fall.foot.xyz + right * (luck.z * 2.0 - 1.0) * fall.face.z * (1.0 + age * 0.9) + ahead * (0.6 + luck.x * 1.2 + age * 3.4) + vec3f(0.0, 0.25 + age * (1.6 + luck.y * 2.6), 0.0);
  let size = 0.7 + age * 2.5;
  let place = at + (normalize(view.right.xyz) * corner.x + normalize(view.up.xyz) * corner.y) * size;
  var out: Cloud;
  out.clip = view.projection * vec4f(place, 1.0);
  out.across = corner;
  let up = vec3f(0.0, 1.0, 0.0);
  let light = vec3f(0.5, 0.54, 0.54) * (skylight(up, 0.8) + look.sunLight * sunAt(at + up, up) * 0.22);
  out.light = vec4f(hazed(light, at), 0.2 * smoothstep(0.0, 0.18, age) * (1.0 - age) * smoothstep(1.5, 5.0, length(at)));
  // Over the water it fades out, so that no line shows where they meet.
  out.high = place.y - fall.foot.y;
  return out;
}
@fragment fn spray(in: Cloud) -> @location(0) vec4f {
  let far = saturate(1.0 - length(in.across));
  return vec4f(in.light.rgb, in.light.a * far * far * (3.0 - 2.0 * far) * smoothstep(-0.1, 0.9, in.high));
}
`;
