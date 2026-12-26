import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';
import { worldWgsl } from '../land/world.wgsl.ts';

/** Numbers of one animal: place and size, turn with pitch and roll, and the two moves that are mixed. */
export const BEAST_FLOATS = 16;

export const LIFE_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}${worldWgsl(3)}
/** place: metres relative to the camera, and the size. turn: cosine and sine, and how it rises along its body and to its side. now, before: see movedAt. */
struct Beast { place: vec4f, turn: vec4f, now: vec4f, before: vec4f }
@group(2) @binding(1) var<storage, read> beasts: array<Beast>;

@vertex fn corner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Point {
  let beast = beasts[number];
  let found = movedAt(packedAt(index), beast.now, beast.before);
  let c = beast.turn.x;
  let n = beast.turn.y;
  var body = found.position * beast.place.w;
  body.y += body.x * beast.turn.z + body.z * beast.turn.w;
  let normal = found.normal - vec3f(beast.turn.z, 0.0, beast.turn.w) * found.normal.y;
  var out: Point;
  out.world = beast.place.xyz + vec3f(body.x * c + body.z * n, body.y, body.z * c - body.x * n);
  out.clip = view.projection * vec4f(out.world, 1.0);
  out.normal = normalize(vec3f(normal.x * c + normal.z * n, normal.y, normal.z * c - normal.x * n));
  out.uv = found.uv;
  out.color = found.color * 2.0;
  out.spot = found.spot;
  return out;
}

/** The belly sees the ground only, and the body hides much of that. */
fn openOf(normal: vec3f) -> f32 { return mix(0.45, 1.0, smoothstep(-0.9, 0.4, normal.y)); }

fn lit(in: Point, seen: Picture, facing: f32) -> vec3f {
  let normal = relief(normalize(in.normal) * facing, in.world, in.uv, seen.slope);
  let tint = tintAt(in, textureSampleLevel(patternMap, once, in.spot, 0.0).rgb);
  let color = graded(seen.color.rgb * tint, part.surface);
  return hazed(surfaced(color, in.world, normal, openOf(normal), 0.72) + color * glowAt(in.world, besideWay(in.world), normal, in.world.y - look.floor), in.world);
}

@fragment fn skin(in: Point, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  return vec4f(lit(in, pictureAt(in.uv), select(-1.0, 1.0, isFront)), 1.0);
}

@fragment fn hairShadow(in: Point) {
  if (textureSample(coverMap, smoothly, in.uv).r < 0.5) { discard; }
}

@fragment fn hair(in: Point) -> @location(0) vec4f {
  let seen = pictureAt(in.uv);
  let cover = strandCover(seen.color.a, in.uv);
  let edge = max(fwidth(cover), 0.0001);
  let light = lit(in, seen, 1.0);
  if (cover <= 0.5) { discard; }
  return vec4f(light, saturate((cover - 0.5) / edge));
}
`;
