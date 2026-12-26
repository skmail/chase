import { ACTOR_BONES } from './hair.wgsl.ts';

/** Each piece of a mouth is one bent sheet of squares, made in the vertex shader. */
const [LONG, WIDE] = [28, 12];
export const MOUTH = { corners: LONG * WIDE * 6, pieces: 13 };

/**
 * The lips, and what is seen between them: roof, floor, tongue and teeth. The skin of the library has few corners at the mouth, so the lips cover its edge. The roof and the teeth belong to the
 * head, all others to the jaw. All lengths are metres, against the front of the nose and the line of the mouth.
 */
export const MOUTH_WGSL = /* wgsl */ `
/** Ahead, to the side, length, radius. Only small round upper teeth: the lion plays, so it shows no fangs. */
const TEETH = array<vec4f, 4>(
  vec4f(-0.044, 0.0037, 0.009, 0.0042), vec4f(-0.0445, 0.0112, 0.009, 0.0042), vec4f(-0.047, 0.0187, 0.009, 0.0042), vec4f(-0.052, 0.027, 0.011, 0.0048));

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

/** The line where the lips meet, seen from above: from the middle at 0 to the corners of the mouth at -1 and 1. Measured by scratch/gait/lips.ts. */
fn outline(t: f32) -> vec2f {
  let p = min(abs(t), 1.0);
  return vec2f(-0.045 - 0.085 * pow(p, 1.7), sign(t) * 0.069 * (1.0 - pow(1.0 - p, 2.2)));
}
/** A lip: from the coat, over its round edge, into the mouth. */
fn lipAt(t: f32, over: f32, up: f32) -> vec3f {
  let line = outline(t);
  let thin = 1.0 - 0.75 * smoothstep(0.7, 1.0, abs(t));
  let away = normalize(vec2f(0.05, line.y * 1.1));
  let out = (-0.0035 + 0.0055 * sin(min(over * 1.2, 1.0) * 3.14159) - 0.008 * smoothstep(0.75, 1.0, over)) * thin;
  let high = (0.011 * pow(1.0 - over, 1.3) + 0.013 * pow(saturate(1.0 - over * 2.2), 1.2)) * thin;
  // The chin goes back below the lip, and the cheek comes out above it.
  let side = abs(t);
  let back = select(mix(0.45, 0.85, side), -mix(0.12, 0.6, side), up > 0.0) * high;
  let at = line + away * (out - back);
  return vec3f(at.x, up * (high + 0.0003), at.y);
}
/** How much of the jaw a lip has. At the corners of the mouth both are one. */
fn lipHangs(t: f32, up: f32) -> f32 {
  let one = 0.5 * smoothstep(0.65, 1.0, abs(t));
  return select(1.0 - one, one, up > 0.0);
}

/** A place of a piece. \`u\` goes along it and \`v\` across, both as in Inside.at. */
fn insideAt(piece: u32, u: f32, v: f32, face: Face) -> vec3f {
  // In a closed mouth there is no room: all of it folds up behind the lips.
  let open = select(smoothstep(0.01, 0.16, face.lips.x), 1.0, piece > 10u);
  let place = pieceAt(piece, u, v, face) * vec3f(1.0, mix(0.08, 1.0, open), mix(0.62, 1.0, open)) - vec3f(0.03 * (1.0 - open), 0.0, 0.0);
  return place + vec3f(0.0, lipLevel(place.x), 0.0);
}
fn pieceAt(piece: u32, u: f32, v: f32, face: Face) -> vec3f {
  if (piece < 2u) {
    // It begins behind the lips, so nothing of it is ever outside of them.
    let line = outline(v);
    let start = vec2f(line.x - 0.007, line.y * 0.9);
    let place = mix(start, vec2f(-0.19, line.y * 0.55), u);
    let high = 0.026 * (1.0 - v * v) * smoothstep(0.0, 0.45, u) * smoothstep(1.0, 0.75, u);
    return vec3f(place.x, select(-0.002 - high * 0.75, 0.002 + high, piece == 0u), place.y);
  }
  if (piece == 2u) {
    let x = mix(-0.062, -0.175, u);
    let wide = 0.033 * sqrt(saturate(u * 9.0 + 0.02)) * mix(1.0, 0.85, u);
    // It lies in the lower jaw, with a groove, and comes up and forward with the breath.
    let comes = face.lips.x * (1.0 - u) * (1.0 - u);
    let y = -0.009 + 0.012 * sin(u * 2.6) + 0.006 * (1.0 - v * v) - 0.004 * exp(-v * v * 30.0) - 0.012 * v * v;
    return vec3f(x + comes * 0.02, y + comes * 0.006, wide * v);
  }
  if (piece > 10u) { return lipAt(u * 2.0 - 1.0, v * 0.5 + 0.5, select(-1.0, 1.0, piece == 11u)); }
  let number = piece - 3u;
  let tooth = TEETH[number % 4u];
  let side = select(-1.0, 1.0, number < 4u);
  let turn_ = v * 3.14159;
  let radius = tooth.w * pow(1.0 - u * u, 0.45);
  // While the mouth is closed the teeth lie inside: the lips are thinner than a tooth is long.
  let root = mix(tooth.z + 0.004, 0.0078, smoothstep(0.04, 0.3, face.lips.x));
  return vec3f(tooth.x - 0.021 + radius * 1.2 * cos(turn_), root - tooth.z * u, (tooth.y + 0.85 * radius * sin(turn_)) * side);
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
  let isLow = piece == 1u || piece == 2u;
  var still: Found;
  var at = place + vec3f(NOSE.x, NOSE.w, 0.0);
  let side = select(-1.0, 1.0, at.z > 0.0);
  at = smiled(vec3f(at.xy, at.z * side), face) * vec3f(1.0, 1.0, side);
  let hangs = select(select(0.0, 1.0, isLow), lipHangs(u * 2.0 - 1.0, select(-1.0, 1.0, piece == 11u)), piece > 10u);
  at = vec3f(hung(at.xy, face, hangs), at.z);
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
  out.kind = select(min(piece, 3u), 4u, piece > 10u);
  return out;
}

/** Wet skin and small teeth, matte. The deeper it lies the less light comes in. */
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
      color = vec3f(0.36, 0.17, 0.155) * (0.8 + 0.3 * points) * (1.0 - 0.35 * exp(-in.at.y * in.at.y * 40.0));
    }
    default: {
      color = mix(vec3f(0.26, 0.12, 0.08), mix(vec3f(0.52, 0.4, 0.22), vec3f(0.72, 0.64, 0.48), smoothstep(0.2, 0.7, in.at.x)), smoothstep(0.02, 0.14, in.at.x));
      open = max(open, 0.3);
    }
  }
  if (in.kind == 4u) {
    // Short pale hair goes over into the dark, bare edge.
    let over = in.at.y * 0.5 + 0.5;
    let hair = 0.86 + 0.28 * furHash(floor(vec3f(in.at.x * 420.0, over * 9.0, 1.0))).x;
    let skin = mix(MUZZLE * hair, vec3f(0.075, 0.042, 0.036), smoothstep(0.5, 0.66, over));
    return vec4f(hazed(graded(skin, part.surface) * (daylight(normal, in.world, 0.9)), in.world), 1.0);
  }
  let light = daylight(normal, in.world, 0.8) * open + skylight(normal, 1.0) * pow(1.0 - saturate(dot(normal, eye)), 4.0) * 0.12 * open;
  return vec4f(hazed(graded(color, part.surface) * light, in.world), 1.0);
}
`;
