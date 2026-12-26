import { ACTOR_BONES, FACE_BONE } from './hair.wgsl.ts';

/** The face of an animal: eyes, lids, ears, brow, lips and jaw move by the numbers of `writeFace`. All places are those of the object at rest. */
export const FACE_WGSL = /* wgsl */ `
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec3f,
  @location(4) spot: vec2f,
  // The place against the middle of the eye on the eye, and against the nose on all other parts. Both sides count to the right.
  @location(5) rest: vec3f,
  // On the eye: blink, squint. On the skin: how far the mouth is open. The last one says that there is a face.
  @location(6) @interpolate(flat) state: vec4f,
  // 0 on the upper lip and 1 on the lower one.
  @location(7) parted: f32,
}

/** joint: the joint of the head on the object at rest, and how large the face is against that of the lion. */
struct Face { lids: vec4f, lips: vec4f, ears: vec4f, joint: vec4f, late: vec2f, bone: u32, mane: f32 }
/** Places of a face against the joint of the head, in metres of a lion: measured by scratch/gait/face.ts. The last number of the nose is the height of the mouth, and that of the eye its radius. */
const EYE = vec4f(0.1752, 0.027, 0.0682, 0.026);
const EAR = vec3f(0.0522, 0.0993, 0.108);
const NOSE = vec4f(0.3042, -0.0987, 0.0, -0.1817);
const JAW = vec3f(0.0622, -0.1357, 0.0);
fn faceOf(actor: u32) -> Face {
  let first = actor * ${ACTOR_BONES}u + ${FACE_BONE}u;
  let a = boneAt(first);
  let b = boneAt(first + 1u);
  return Face(a[0], a[1], a[2], b[0], b[1].xy, u32(b[1].z), b[1].w);
}

/** From the object at rest to metres of the face of a lion, against the joint of its head. */
fn faceSpace(position: vec3f, face: Face) -> vec3f { return (position - face.joint.xyz) / max(face.joint.w, 0.1); }
fn mirrored(place: vec3f) -> vec3f { return vec3f(place.xy, abs(place.z)); }

fn turned(place: vec2f, angle: f32) -> vec2f {
  let c = cos(angle);
  let n = sin(angle);
  return vec2f(place.x * c - place.y * n, place.x * n + place.y * c);
}

/** Where the lips meet: 0 on the line, above it more. The corners of the mouth are a little higher than its front. */
fn lipLine(rest: vec3f) -> f32 { return rest.y - lipLevel(rest.x); }
fn lipLevel(x: f32) -> f32 { return 0.024 * smoothstep(-0.06, -0.15, x) - 0.007 * smoothstep(-0.012, -0.05, x); }

/** How much of the lower jaw a place has. In front the lips part at one line. Behind the corners of the mouth the cheek gives way softly. */
fn jawAt(rest: vec3f) -> f32 {
  let soft = mix(0.05, 0.0004, smoothstep(-0.16, -0.12, rest.x));
  return smoothstep(soft, -soft, lipLine(rest)) * smoothstep(-0.27, -0.12, rest.x);
}

/** What hangs on the lower jaw: it turns around the joint below the ear. */
fn hung(at: vec2f, face: Face, much: f32) -> vec2f { return JAW.xy + turned(at - JAW.xy, -face.lips.x * 0.5 * much); }

/** A smile: the corners of the mouth go up and back, and the cheeks come up with them. The front of the lips stays. For the right half. */
fn smiled(p: vec3f, face: Face) -> vec3f {
  let corner = smoothstep(0.075, 0.0, length((p - vec3f(NOSE.x - 0.13, NOSE.w + 0.02, 0.058)) * vec3f(0.85, 1.0, 0.9)));
  return p + corner * face.lips.y * vec3f(-0.012, 0.022, 0.007);
}

/** Eyes a little larger than in nature make the character. The skin around an eye goes outward with it, so the lids still fit. */
const EYE_GROWS = 0.16;
fn wideEyed(p: vec3f) -> vec3f {
  let away = p - EYE.xyz;
  return p + away * EYE_GROWS * smoothstep(0.095, 0.03, length(away));
}

/** Works on the right half: the caller mirrors the left one. */
fn skinMoved(at: vec3f, face: Face, earOut: f32) -> vec3f {
  var p = at;
  // The ear: its opening turns to the side, and then it lies back.
  let away = p - EAR;
  let far = length(away);
  let ear = smoothstep(0.015, 0.085, dot(away, vec3f(-0.1, 0.8, 0.55))) * smoothstep(0.23, 0.16, far);
  if (ear > 0.0) {
    var arm = away;
    let around = turned(arm.xz, earOut * 0.75 * ear);
    arm = vec3f(around.x, arm.y, around.y);
    let back = turned(arm.xy, face.ears.z * 0.95 * ear);
    p = EAR + vec3f(back.x, back.y, arm.z + face.ears.z * ear * 0.02);
  }
  // The brow comes down to the nose, and the cheek comes up below the eye.
  let eye = at - EYE.xyz;
  let over = smoothstep(0.075, 0.0, length(eye - vec3f(0.0, 0.045, -0.012)));
  p += over * face.lips.z * vec3f(0.006, -0.015, -0.006);
  // Raised, its inner end goes up the most: that is the kind look.
  let inner = smoothstep(0.06, 0.0, length(eye - vec3f(0.01, 0.045, -0.035)));
  p.y += inner * max(-face.lips.z, 0.0) * 0.014;
  let under = smoothstep(0.06, 0.0, length(eye - vec3f(0.01, -0.045, 0.005)));
  p.y += under * (face.lids.y * 0.008 + face.lips.y * 0.01);
  p += smiled(at, face) - at;
  let nose = at - NOSE.xyz;
  let wing = smoothstep(0.032, 0.0, length(nose - vec3f(-0.012, 0.0, 0.022)));
  p.z += wing * face.lips.w * 0.005;
  // The lower jaw hangs on its joint.
  let rest = vec3f(nose.x, at.y - NOSE.w, 0.0);
  let low = jawAt(rest);
  // The corners next to the line go onto it, so an open lip has a smooth edge.
  let line = lipLine(rest);
  p.y -= line * smoothstep(0.0065, 0.0035, abs(line)) * smoothstep(0.02, 0.1, face.lips.x) * smoothstep(-0.14, -0.12, nose.x);
  p = vec3f(hung(p.xy, face, low), p.z);
  return p;
}

/** The muzzle catches the light as one round form: the small bumps of the old lips and nose would make spots in the shade. */
fn rounded(rest: vec3f, normal: vec3f) -> vec3f {
  let ball = normalize((rest - vec3f(-0.12, 0.035, 0.0)) / vec3f(0.0081, 0.0121, 0.0056));
  let much = smoothstep(-0.15, -0.1, rest.x) * smoothstep(0.095, 0.06, rest.y);
  return normalize(mix(normal, ball, 0.85 * much));
}

fn faced(still: Found, actor: u32, isEye: bool) -> Found {
  var out = still;
  let face = faceOf(actor);
  if (face.ears.w == 0.0) { return out; }
  var p = faceSpace(still.position, face);
  if (p.x < -0.14) { return out; }
  let side = select(-1.0, 1.0, p.z > 0.0);
  p.z *= side;
  if (isEye) {
    var arm = p - EYE.xyz;
    let aside = turned(arm.xz, face.lids.z * side);
    let up = turned(vec2f(aside.x, arm.y), face.lids.w);
    p = EYE.xyz + vec3f(up.x, up.y, aside.y) * (1.0 + EYE_GROWS) - vec3f(0.004, 0.0, 0.003);
  } else {
    out.normal = rounded(p - vec3f(NOSE.x, NOSE.w, 0.0), still.normal * vec3f(1.0, 1.0, side)) * vec3f(1.0, 1.0, side);
    p = skinMoved(wideEyed(p), face, select(face.ears.y, face.ears.x, side > 0.0));
  }
  out.position = vec3f(p.xy, p.z * side) * face.joint.w + face.joint.xyz;
  return out;
}

fn restOf(position: vec3f, actor: u32, isEye: bool) -> vec3f {
  let face = faceOf(actor);
  let p = mirrored(faceSpace(position, face));
  return select(p - vec3f(NOSE.x, NOSE.w, 0.0), (p - EYE.xyz) / max(EYE.w, 0.001), isEye);
}

const MUZZLE = vec3f(0.4, 0.27, 0.145);
/** What the coat of a face shows from near: a dark line of the lips, rows of dark points where the whiskers grow, and a pale upper lip. \`rest\` is against the nose and the mouth. */
fn painted(color: vec3f, rest: vec3f, open: f32) -> vec3f {
  // Behind the eyes there is only the coat.
  if (rest.x < -0.26) { return color; }
  var out = nosed(color, rest);
  let isMuzzle = smoothstep(-0.17, -0.09, rest.x);
  let line = lipLine(rest);
  // One soft pale colour around the mouth: the old picture has blocks of white and dark there.
  let pale = smoothstep(-0.15, -0.09, rest.x) * smoothstep(0.075, 0.03, rest.y) * smoothstep(-0.075, -0.035, line);
  out = mix(out, MUZZLE * (0.92 + 0.16 * saturate(brightness(color) * 3.0)), pale * 0.92);
  // The coat around the eyes is light and even. The old dark lines beside the nose look like a frown.
  let eye = length((rest - vec3f(EYE.x - NOSE.x, EYE.y - NOSE.w, EYE.z)) * vec3f(0.8, 1.0, 1.0));
  let tear = length((rest - vec3f(-0.085, 0.165, 0.04)) * vec3f(0.8, 0.7, 1.0));
  let light = max(smoothstep(0.07, 0.04, eye), smoothstep(0.055, 0.025, tear)) * smoothstep(0.029, 0.036, eye);
  out = mix(out, vec3f(0.33, 0.19, 0.08) * (0.55 + 0.9 * saturate(brightness(color) * 3.0)), light * 0.8);
  // Four rows of points.
  let row = (rest.y - 0.028) / 0.0115;
  let place = vec2f((rest.x + 0.02) / 0.016 + 0.5 * floor(row), row);
  let points = smoothstep(0.3, 0.12, length(fract(place) - 0.5)) * step(0.0, row) * step(row, 4.0) * smoothstep(-0.105, -0.085, rest.x) * smoothstep(-0.02, -0.035, rest.x) * smoothstep(0.02, 0.035, rest.z);
  out *= 1.0 - 0.7 * points;
  let lip = smoothstep(0.0042 + 0.009 * open, 0.0008 + 0.005 * open, abs(line)) * isMuzzle;
  out = mix(out, vec3f(0.02, 0.01, 0.008), lip * 0.8);
  // The groove from the nose to the lip.
  out *= 1.0 - 0.7 * smoothstep(0.004, 0.001, rest.z) * smoothstep(0.075, 0.06, rest.y) * step(0.0, rest.y) * isMuzzle;
  return out;
}

/** The skin of the nose: small cells with fine grooves between them. x is the height, y the distance from the next groove. */
fn leather(at: vec2f) -> f32 {
  let cell = floor(at);
  var near = vec2f(9.0);
  for (var i = -1; i <= 1; i++) { for (var k = -1; k <= 1; k++) {
    let to = vec2f(f32(i), f32(k));
    let own = fract(sin(vec2f(dot(cell + to, vec2f(127.1, 311.7)), dot(cell + to, vec2f(269.5, 183.3)))) * 43758.5);
    let far = length(to + 0.2 + own * 0.6 - fract(at));
    near = select(vec2f(near.x, min(near.y, far)), vec2f(far, near.x), far < near.x);
  } }
  return smoothstep(0.03, 0.25, near.y - near.x);
}

/** The bare nose: broad above, narrow where it meets the groove of the lip, with two openings that go to the outside. */
fn nosed(color: vec3f, rest: vec3f) -> vec3f {
  let y = rest.y - 0.083;
  // The coat around it, without the old spot.
  let around = smoothstep(0.1, 0.045, length((rest - vec3f(-0.012, 0.083, 0.0)) * vec3f(0.7, 1.0, 0.9)));
  let coat = vec3f(0.3, 0.175, 0.075) * (0.75 + 0.5 * saturate(brightness(color) * 3.0));
  var out = mix(color, coat, around);
  let wide = mix(0.006, 0.037, smoothstep(-0.034, 0.012, y)) - 0.012 * smoothstep(0.012, 0.024, y);
  let edge = max(rest.z - wide, max(y - 0.022 + rest.z * 0.12, -0.036 - y));
  let isNose = smoothstep(0.003, -0.003, edge) * smoothstep(-0.075, -0.06, rest.x);
  let cells = leather(vec2f(rest.z, rest.y - 0.4 * rest.x) * 420.0);
  let skin = mix(vec3f(0.085, 0.042, 0.036), vec3f(0.2, 0.098, 0.08), smoothstep(-0.03, 0.02, y)) * mix(0.62, 1.08, cells);
  out = mix(out, skin * mix(0.55, 1.0, smoothstep(0.0, -0.007, edge)), isNose);
  // An opening: round near the middle, with a slit that goes up and out.
  let hole = vec2f(rest.z - 0.0155, y + 0.006);
  let slit = length(vec2f(max(abs(hole.x - 0.007) - 0.009, 0.0), hole.y - 0.004 - 0.25 * hole.x));
  let open = smoothstep(0.008, 0.0045, min(length(hole * vec2f(1.0, 1.15)) - 0.0005, slit + 0.003));
  return mix(out, vec3f(0.006, 0.003, 0.003), open * isNose);
}

/** The slit between the lips: the skin that would be pulled over the open mouth is not there. */
fn isSlit(rest: vec3f, open: f32, parted: f32) -> bool {
  return open > 0.025 && rest.x > -0.128 && abs(lipLine(rest)) < 0.025 && parted > 0.02 && parted < 0.98;
}

/** How the lids cover the eye: x says how much lid is here, y how dark the eye is below the edge of the lid. \`at\` goes from -1 to 1 over the eye. */
fn lidded(at: vec3f, state: vec4f) -> vec3f {
  let bow = at.z * at.z;
  let high = mix(0.74, -0.42, max(state.x, state.y * 0.42)) - 0.34 * bow - 0.16 * at.z;
  let low = mix(-0.66, -0.42, max(state.x, state.y * 0.8)) + 0.3 * bow;
  let soft = fwidth(at.y) + 0.02;
  let lid = max(smoothstep(high - soft, high + soft, at.y), smoothstep(low + soft, low - soft, at.y));
  // Where both lids are, only their one common line is dark.
  let rim = smoothstep(0.2, 0.04, max(at.y - high, low - at.y));
  return vec3f(lid, smoothstep(0.0, 0.5, high - at.y), rim);
}
`;
