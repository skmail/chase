import { ACTOR_BONES, FACE_BONE } from './hair.wgsl.ts';

/** Layers of the short fur, seen from near. */
export const LAYERS = 14;
/** Metres up to which all layers are drawn. From there on the hairs get shorter on the screen, and fewer layers lie as close together on it as before. */
const ALL_LAYERS = 3.4;
const LEAST = 5;
/** Layers at a distance. It is no whole number, so that the layers move together slowly and none comes at once. */
export const layersAt = (far: number): number => Math.min(Math.max((LAYERS * ALL_LAYERS) / far, LEAST), LAYERS);
/** Metres from the camera at which the fur is gone, with room for the length of the body. */
export const FUR_ENDS = 10.5;

/**
 * Short fur in layers over the skin of the head, neck and back. Each layer shows only the hairs that are still there at its height, so the outline is
 * soft. The fur gets long at the cheeks, where the mane begins: the coat goes over into the mane there and has no border.
 */
export const FUR_WGSL = /* wgsl */ `
struct Hair {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec3f,
  @location(4) spot: vec2f,
  @location(5) rest: vec3f,
  // The place of the root on the object at rest, and the height of this layer from 0 to 1.
  @location(6) root: vec4f,
  @location(7) long: f32,
  @location(8) @interpolate(flat) open: f32,
  @location(9) parted: f32,
  @location(10) @interpolate(flat) mane: f32,
  // The corners lie closer together than the edge of a shadow is wide, so the light goes from corner to corner.
  @location(11) light: vec3f,
}

/** How long the fur is, in metres. rest is against the nose and the mouth. */
fn furLong(rest: vec3f, at: vec3f, mane: f32) -> f32 {
  let isHead = smoothstep(-0.4, -0.3, rest.x);
  // Bare: the nose and the edges of the eyes. At the lips the hair is short.
  let nose = smoothstep(0.03, 0.055, length((rest - vec3f(-0.012, 0.083, 0.0)) * vec3f(0.7, 1.0, 0.8)));
  let eye = smoothstep(0.024, 0.05, length(at - EYE.xyz));
  let lips = 0.7;
  let cheek = smoothstep(-0.11, -0.25, rest.x) * smoothstep(0.07, 0.15, rest.z + 0.4 * smoothstep(0.05, -0.05, rest.y));
  let crown = smoothstep(-0.2, -0.3, rest.x) * smoothstep(0.25, 0.32, rest.y);
  let head = (0.005 + 0.004 * smoothstep(-0.05, -0.2, rest.x) + mix(0.007, 0.034, mane) * cheek + 0.05 * crown * mane) * nose * eye * mix(lips, 1.0, smoothstep(-0.1, -0.16, rest.x));
  return mix(0.009, head, isHead) + 0.03 * woolAt(rest) * mane;
}

@vertex fn furCorner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Hair {
  let actor = number / 64u;
  // The highest layer comes first: it hides the lower ones before those are painted.
  let layers = boneAt(actor * ${ACTOR_BONES}u + ${FACE_BONE + 1}u)[2].x;
  let height = (ceil(layers) - f32(number % 64u)) / layers;
  let first = packedAt(index);
  let face = faceOf(actor);
  let still = faced(first, actor, false);
  let rest = restOf(first.position, actor, false);
  let long = furLong(rest, mirrored(faceSpace(first.position, face)), face.mane) * face.joint.w;
  // It is combed from the nose to the back and a little down.
  let comb = vec3f(-1.0, -0.35, 0.0);
  let flat_ = comb - first.normal * dot(comb, first.normal);
  var grown = still;
  grown.position += (first.normal * height * 0.75 + flat_ * height * height * 0.9) * long;
  let found = movedAt(grown, vec4f(f32(actor * ${ACTOR_BONES}u), 0.0, 0.0, 1.0), vec4f(0.0));
  var out: Hair;
  out.world = found.position;
  out.clip = view.projection * vec4f(found.position, 1.0);
  out.normal = found.normal;
  out.uv = found.uv;
  out.color = found.color * 2.0;
  out.spot = found.spot;
  out.rest = rest;
  out.root = vec4f(first.position, height);
  out.long = long;
  out.open = face.lips.x;
  out.parted = jawAt(rest);
  out.mane = face.mane;
  out.light = coatLight(found.position, normalize(found.normal), Looks(5.0, 4.0, 8.0, 0.0));
  return out;
}

fn furHash(cell: vec3f) -> vec2f {
  var p = fract(cell * vec3f(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xx + p.yz) * p.zy);
}

@fragment fn fur(in: Hair) -> @location(0) vec4f {
  if (isSlit(in.rest, in.open, in.parted)) { discard; }
  let height = in.root.w;
  let away = length(in.world);
  // Long hairs are thicker, and they stand in bunches.
  let size = mix(0.0021, 0.0036, smoothstep(0.012, 0.03, in.long));
  let place = in.root.xyz / size;
  let own = furHash(floor(place));
  let bunch = furHash(floor(in.root.xyz / (size * 5.0)) + 7.0).x;
  let long = (0.45 + 0.55 * own.x) * mix(1.0, 0.55 + 0.45 * bunch, 0.8);
  let off = length(fract(place) - 0.5 - (own.y - 0.5) * 0.3);
  let thick = 0.72 * (1.0 - height / max(long, 0.01));
  let sharp = max(fwidth(place.x) + fwidth(place.y) + fwidth(place.z), 0.02);
  let cover = smoothstep(-0.5, 0.5, (thick - off) / min(sharp, 1.0)) * step(0.0008, in.long);
  // From far away there is no single hair, and the layers end softly.
  let alpha = mix(cover, saturate(1.0 - height * 1.6), smoothstep(0.7, 2.0, sharp)) * smoothstep(9.0, 5.0, away);
  if (alpha < 0.12) { discard; }
  let seen = pictureAt(in.uv);
  let point = Point(in.clip, in.world, in.normal, in.uv, in.color, in.spot);
  let coat = undercoat(painted(coatAt(point, seen) * combed(in.rest), in.rest, 0.0), in.rest, in.mane);
  // It is dark between the roots, and the ends catch the light. At the cheeks the hairs take the gold of the mane.
  let gold = mix(vec3f(1.0), vec3f(1.04, 0.97, 0.86) * (0.7 + 0.6 * bunch), smoothstep(0.012, 0.032, in.long));
  // Very short hair hides no light, so it goes over into the bare skin without an edge.
  let depth = smoothstep(0.003, 0.011, in.long);
  let light = hazed(graded(coat, part.surface) * in.light, in.world) * mix(1.0, mix(0.5, 1.22, height) * (0.82 + 0.36 * own.y), depth) * gold;
  return vec4f(light, alpha);
}
`;
