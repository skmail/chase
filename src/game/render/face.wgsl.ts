import { ACTOR_BONES, FACE_BONE } from './hair.wgsl.ts';

/** The soft skin of a face: brow, cheeks and the wings of the nose move by the numbers of `writeFace`. Jaw, ears, eyes and lids are bones, see `poseFace`. All places are those of the object at rest. */
export const FACE_WGSL = /* wgsl */ `
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec3f,
  @location(4) spot: vec2f,
  // The place against the nose. Both sides count to the right.
  @location(5) rest: vec3f,
  // Says that there is a face, and how much of a mane it has.
  @location(6) @interpolate(flat) face: f32,
}

/** joint: the joint of the head on the object at rest, and how large the face is against that of the lion. */
struct Face { squint: f32, smile: f32, brow: f32, flare: f32, joint: vec4f, mane: f32, isThere: bool }
/** Places of a face against the joint of the head, in metres of a lion: measured by scratch/gait/face.ts. The last number of the nose is the height of the mouth. */
const EYE = vec3f(0.166, 0.025, 0.061);
const NOSE = vec4f(0.285, -0.1, 0.0, -0.18);
fn faceOf(actor: u32) -> Face {
  let first = actor * ${ACTOR_BONES}u + ${FACE_BONE}u;
  let a = boneAt(first);
  let b = boneAt(first + 1u);
  return Face(a[0].x, a[0].y, a[0].z, a[0].w, b[0], b[1].w, a[1].x > 0.0);
}

/** From the object at rest to metres of the face of a lion, against the joint of its head. */
fn faceSpace(position: vec3f, face: Face) -> vec3f { return (position - face.joint.xyz) / max(face.joint.w, 0.1); }
fn mirrored(place: vec3f) -> vec3f { return vec3f(place.xy, abs(place.z)); }

/** A smile: the corners of the mouth go up and back, and the cheeks come up with them. The front of the lips stays. For the right half. */
fn smiled(p: vec3f, face: Face) -> vec3f {
  let corner = smoothstep(0.075, 0.0, length((p - vec3f(NOSE.x - 0.13, NOSE.w + 0.02, 0.058)) * vec3f(0.85, 1.0, 0.9)));
  return p + corner * face.smile * vec3f(-0.012, 0.022, 0.007);
}

/** Works on the right half: the caller mirrors the left one. */
fn skinMoved(at: vec3f, face: Face) -> vec3f {
  var p = at;
  // The brow comes down to the nose, and the cheek comes up below the eye.
  let eye = at - EYE.xyz;
  let over = smoothstep(0.075, 0.0, length(eye - vec3f(0.0, 0.045, -0.012)));
  p += over * face.brow * vec3f(0.006, -0.015, -0.006);
  // Raised, its inner end goes up the most: that is the kind look.
  let inner = smoothstep(0.06, 0.0, length(eye - vec3f(0.01, 0.045, -0.035)));
  p.y += inner * max(-face.brow, 0.0) * 0.014;
  let under = smoothstep(0.06, 0.0, length(eye - vec3f(0.01, -0.045, 0.005)));
  p.y += under * (face.squint * 0.008 + face.smile * 0.01);
  p += smiled(at, face) - at;
  let nose = at - NOSE.xyz;
  let wing = smoothstep(0.032, 0.0, length(nose - vec3f(-0.012, 0.0, 0.022)));
  p.z += wing * face.flare * 0.005;
  return p;
}

fn faced(still: Found, actor: u32) -> Found {
  var out = still;
  let face = faceOf(actor);
  if (!face.isThere) { return out; }
  let p = faceSpace(still.position, face);
  if (p.x < -0.14) { return out; }
  let side = select(-1.0, 1.0, p.z > 0.0);
  let moved = skinMoved(mirrored(p), face);
  out.position = vec3f(moved.xy, moved.z * side) * face.joint.w + face.joint.xyz;
  return out;
}

fn restOf(position: vec3f, actor: u32) -> vec3f { return mirrored(faceSpace(position, faceOf(actor))) - vec3f(NOSE.x, NOSE.w, 0.0); }
`;
