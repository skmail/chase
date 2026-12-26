import { ACTOR_BONES } from './hair.wgsl.ts';

/** Each piece of a mouth is one bent sheet of squares, made in the vertex shader. */
const [LONG, WIDE] = [14, 12];
export const MOUTH = { corners: LONG * WIDE * 6, pieces: 31 };

/**
 * The inside of a mouth, seen only through the slit between open lips: roof, floor, tongue and teeth. The roof and the upper teeth belong to the
 * head, all others to the jaw. All lengths are metres, against the front of the nose and the line of the mouth.
 */
export const MOUTH_WGSL = /* wgsl */ `
/** Ahead, to the side, length, radius. A length below 0 stands up from the lower jaw. */
const TEETH = array<vec4f, 14>(
  vec4f(-0.057, 0.0285, 0.037, 0.0068), vec4f(-0.05, 0.022, -0.029, 0.006),
  vec4f(-0.044, 0.0035, 0.009, 0.0033), vec4f(-0.0445, 0.01, 0.01, 0.0034), vec4f(-0.047, 0.0168, 0.012, 0.0038),
  vec4f(-0.048, 0.003, -0.008, 0.003), vec4f(-0.0485, 0.0085, -0.0085, 0.003), vec4f(-0.05, 0.014, -0.0095, 0.0032),
  vec4f(-0.082, 0.041, 0.011, 0.0065), vec4f(-0.097, 0.044, 0.016, 0.0085), vec4f(-0.117, 0.047, 0.018, 0.0095),
  vec4f(-0.08, 0.035, -0.011, 0.0065), vec4f(-0.096, 0.038, -0.015, 0.0085), vec4f(-0.116, 0.041, -0.016, 0.0095));

struct Inside {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  // Along and across the piece, from 0 to 1 and from -1 to 1.
  @location(2) at: vec2f,
  // How far behind the lips it is.
  @location(3) deep: f32,
  @location(4) @interpolate(flat) kind: u32,
}

/** Half of the room between the cheeks. */
fn roomAt(x: f32) -> f32 { return mix(0.036, 0.059, smoothstep(-0.034, -0.068, x)); }

/** A place of a piece. \`u\` goes along it and \`v\` across, both as in Inside.at. */
fn insideAt(piece: u32, u: f32, v: f32, face: Face) -> vec3f {
  let place = pieceAt(piece, u, v, face);
  return place + vec3f(0.0, lipLevel(place.x), 0.0);
}
fn pieceAt(piece: u32, u: f32, v: f32, face: Face) -> vec3f {
  if (piece < 2u) {
    let x = -0.035 - 0.15 * u;
    let wide = roomAt(x);
    let bow = 1.0 - v * v;
    // The front goes back to both sides, as the lips do.
    let front = 0.016 * v * v * (1.0 - u);
    // Both sheets meet at the back and at the cheeks.
    let high = (0.004 + 0.026 * bow) * smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.75, u);
    return vec3f(x - front, select(-0.004 - high * 0.75, high, piece == 0u), wide * v);
  }
  if (piece == 2u) {
    let x = mix(-0.052, -0.175, u);
    let wide = 0.027 * sqrt(saturate(u * 9.0 + 0.02)) * mix(1.0, 0.85, u);
    // It lies in the lower jaw, with a groove, and comes up and forward with the breath.
    let comes = face.lips.x * (1.0 - u) * (1.0 - u);
    let y = -0.013 + 0.012 * sin(u * 2.6) + 0.006 * (1.0 - v * v) - 0.004 * exp(-v * v * 30.0) - 0.012 * v * v;
    return vec3f(x + comes * 0.02, y + comes * 0.006, wide * v);
  }
  let number = piece - 3u;
  let tooth = TEETH[number % 14u];
  let side = select(-1.0, 1.0, number < 14u);
  let up = select(1.0, -1.0, tooth.z > 0.0);
  let turn_ = v * 3.14159;
  let radius = tooth.w * pow(1.0 - u * u, 0.7);
  // The canines bend back to the throat.
  let bend = -0.22 * abs(tooth.z) * u * u;
  // While the mouth is closed the teeth lie inside: the lips are thinner than a canine is long.
  let root = up * mix(-abs(tooth.z) - 0.004, -0.004, smoothstep(0.04, 0.3, face.lips.x));
  return vec3f(tooth.x + bend + radius * 1.2 * cos(turn_), root + up * abs(tooth.z) * u, (tooth.y + 0.85 * radius * sin(turn_)) * side);
}

@vertex fn insideCorner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Inside {
  let actor = number / 64u;
  let piece = number % 64u;
  let face = faceOf(actor);
  let square = index / 6u;
  let which = array<vec2u, 6>(vec2u(0, 0), vec2u(1, 0), vec2u(0, 1), vec2u(0, 1), vec2u(1, 0), vec2u(1, 1))[index % 6u];
  let grid = vec2f(vec2u(square % ${LONG}u, square / ${LONG}u) + which);
  let u = grid.x / ${LONG}.0;
  let v = grid.y / ${WIDE}.0 * 2.0 - 1.0;
  let place = insideAt(piece, u, v, face);
  let a = insideAt(piece, u + 0.01, v, face) - insideAt(piece, u - 0.01, v, face);
  let b = insideAt(piece, u, v + 0.02, face) - insideAt(piece, u, v - 0.02, face);
  var normal = normalize(cross(a, b) + vec3f(0.0, 1e-9, 0.0));
  let isLow = piece == 1u || piece == 2u || (piece > 2u && TEETH[(piece - 3u) % 14u].z < 0.0);
  var still: Found;
  var at = place + vec3f(NOSE.x, NOSE.w, 0.0);
  if (isLow) { at = vec3f(hung(at.xy, face, 1.0), at.z); }
  still.position = at * face.joint.w + face.joint.xyz;
  still.normal = normal;
  still.hold = vec2u(face.bone, 255u);
  let found = movedAt(still, vec4f(f32(actor * ${ACTOR_BONES}u), 0.0, 0.0, 1.0), vec4f(0.0));
  var out: Inside;
  out.world = found.position;
  out.clip = view.projection * vec4f(found.position, 1.0);
  out.normal = found.normal;
  out.at = vec2f(u, v);
  out.deep = -0.037 - place.x;
  out.kind = min(piece, 3u);
  return out;
}

/** Wet skin and old teeth, matte. The deeper it lies the less light comes in. */
@fragment fn inside(in: Inside) -> @location(0) vec4f {
  let eye = -normalize(in.world);
  var normal = normalize(in.normal);
  normal = select(-normal, normal, dot(normal, eye) > 0.0);
  var color: vec3f;
  var open = mix(0.75, 0.05, smoothstep(0.0, 0.11, in.deep));
  switch in.kind {
    case 0u: { color = vec3f(0.3, 0.12, 0.1) * (0.75 + 0.3 * sin(in.at.x * 75.0 - in.at.y * in.at.y * 6.0)); }
    case 1u: { color = vec3f(0.17, 0.05, 0.045); }
    case 2u: {
      // Short thorns point to the throat.
      let points = furHash(floor(vec3f(in.at.x * 60.0, in.at.y * 16.0, 3.0))).x;
      color = vec3f(0.42, 0.16, 0.14) * (0.8 + 0.3 * points) * (1.0 - 0.35 * exp(-in.at.y * in.at.y * 40.0));
    }
    default: {
      color = mix(vec3f(0.26, 0.12, 0.08), mix(vec3f(0.52, 0.4, 0.22), vec3f(0.72, 0.64, 0.48), smoothstep(0.2, 0.7, in.at.x)), smoothstep(0.02, 0.14, in.at.x));
      open = max(open, 0.3);
    }
  }
  let light = daylight(normal, in.world, 0.8) * open + skylight(normal, 1.0) * pow(1.0 - saturate(dot(normal, eye)), 4.0) * 0.12 * open;
  return vec4f(hazed(graded(color, part.surface) * light, in.world), 1.0);
}
`;
