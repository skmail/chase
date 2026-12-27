import { BUNDLES } from '../../world-objects/kit/animal/strands.ts';

/** Bones that each actor has room for in the one list of all bones. The instance number of a draw is the number of the actor. */
export const ACTOR_BONES = 44;
/** The places after the last bone hold what moves in the face. */
export const FACE_BONE = 42;

/** Metres that the end of a lock goes: with the wind, and with the step of the animal. */
const WIND = 0.034;
const STEP = 0.11;
/** Metres that the run presses the ends back, that each stride throws them up and to the back, and that they flutter to the side. And how much of a fall they float up. */
const RUN = { back: 0.2, up: 0.1, throw: 0.09, flutter: 0.035, float: 0.5 };
/** Radians of a stride by which the end of a lock is behind its root: so a wave goes through it. */
const WAVE = 1.7;
/** Metres between the lowest and the highest hair of a card. */
const DEEP = 0.05;

/** Long hair on cards: how it moves, where a card ends, and how it takes the light. Each card shows one bundle of the picture, from the root to the end. */
export const HAIR_WGSL = /* wgsl */ `
struct Lock {
  // From -1 to 1 over the card, and from 0 at the root to 1 at the end.
  across: f32,
  down: f32,
  // Which bundle of the picture it is.
  own: f32,
}
fn lockAt(uv: vec2f) -> Lock {
  let u = fract(uv.x);
  let isShort = u > ${BUNDLES.long * BUNDLES.width};
  let wide = select(${BUNDLES.width}, ${BUNDLES.short}, isShort);
  return Lock(fract(u / wide) * 2.0 - 1.0, fract((1.0 - fract(uv.y)) / select(1.0, ${BUNDLES.short}, isShort)), floor(u / wide));
}

/** The end of a lock swings and its root stays. The steps come from the pitch of the bone that holds the lock, so the hair is always in time with the body. */
fn swing(still: Found, actor: u32) -> vec3f {
  let end = lockAt(still.uv).down;
  let free = end * end;
  let ahead = boneAt(actor * ${ACTOR_BONES}u + (still.hold.x & 255u));
  let phase = dot(still.position, vec3f(5.0, 3.0, 7.0));
  let now = view.eye.w;
  // Gusts go over the mane from its front to its back.
  let gust = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(now * 1.7 + dot(still.position, vec3f(3.2, 1.1, 1.4))), 2.0);
  let blown = vec3f(sin(now * 5.1 + phase), 0.7 * sin(now * 6.7 + phase * 1.4), 0.5 * sin(now * 4.3 + phase * 0.8)) * gust * ${WIND};
  // The ends stay behind when the head turns, and come after it.
  let late = boneAt(actor * ${ACTOR_BONES}u + ${FACE_BONE + 1}u)[1];
  let arm = still.position - vec3f(0.85, 0.95, 0.0);
  let behind = free * (vec3f(arm.z, 0.0, -arm.x) * late.x + vec3f(-arm.y, arm.x, 0.0) * late.y);
  let way = vec3f(dot(ahead[0].xyz, behind), dot(ahead[1].xyz, behind), dot(ahead[2].xyz, behind));
  // The stride: each lock is a soft rope that hangs at the neck. The neck pulls it along, and its end comes later. No two locks are equally late.
  let face = boneAt(actor * ${ACTOR_BONES}u + ${FACE_BONE}u);
  let runs = face[1].z;
  let own = fract(sin(floor(phase * 1.7) * 12.9898) * 43758.5453);
  let beat = face[1].y * 6.2831853 - end * ${WAVE} - own * 0.9;
  let forward = vec3f(ahead[0].x, ahead[1].x, ahead[2].x);
  let aside = vec3f(ahead[0].z, ahead[1].z, ahead[2].z);
  let thrown = vec3f(0.0, ${RUN.up} * (sin(beat) + 0.45 * sin(2.0 * beat + 0.8)) * (0.75 + 0.5 * own), 0.0)
    - forward * (${RUN.back} * runs + ${RUN.throw} * sin(beat + 1.1))
    + aside * ${RUN.flutter} * sin(now * 13.0 + own * 6.3 - end * 3.0);
  let floats = vec3f(0.0, face[1].w * ${RUN.float}, 0.0);
  return free * (thrown * runs + floats + blown + vec3f(0.0, -ahead[1].x * ${STEP}, 0.0)) + way;
}

/** One of the thin locks into which the hair of a card parts on its way to the end. */
struct Wisp { /** From -1 to 1 over it. */ across: f32, /** From 0 to 1, where it ends. */ down: f32, own: f32 }
fn wispOf(lock: Lock) -> Wisp {
  // They bend over each other a little, so no two borders are parallel.
  let bent = (lock.across * 0.5 + 0.5) * WISPS + sin(lock.down * 4.7 + lock.own * 2.4) * 0.45 * lock.down;
  let number = floor(bent);
  let own = fract(sin(number * 12.9898 + lock.own * 78.233) * 43758.5453);
  return Wisp(fract(bent) * 2.0 - 1.0, lock.down / mix(0.66, 1.0, own), own);
}
const WISPS = 7.0;

/** How much hair a card loses at its two long sides, between its wisps and towards their ends: the low hairs go first, so no card shows a straight edge and each wisp ends in a point of its own. */
fn frayed(lock: Lock) -> f32 {
  let wisp = wispOf(lock);
  let end = smoothstep(0.45, 1.0, wisp.down);
  let parted = smoothstep(0.22, 0.62, lock.down);
  return 0.42 * smoothstep(0.4, 1.0, abs(lock.across) + 0.8 * end) + 0.5 * parted * smoothstep(0.45, 1.0, abs(wisp.across) + 0.9 * end) + 0.4 * end * end;
}

struct Strand { @location(0) color: vec4f, @builtin(frag_depth) depth: f32 }
/** Each hair lies at its own depth. Two cards that go through each other so mix hair by hair, and no straight line shows where they meet. */
fn depthOf(clip: vec4f, height: f32, lock: Lock) -> f32 {
  let side = lock.across * lock.across * 0.35;
  // The roots sink into the coat, hair by hair, so the mane has no border at the face.
  let sunk = 0.7 * smoothstep(0.42, 0.04, lock.down);
  return clip.z * (1.0 + (height - 0.6 - side - sunk) * ${DEEP} * clip.w);
}

/** The way of the strands in the world, from the root to the end. */
fn strandWay(place: vec3f, uv: vec2f) -> vec3f {
  let across = dpdx(uv);
  let down = dpdy(uv);
  let way = (dpdy(place) * across.x - dpdx(place) * down.x) * sign(across.x * down.y - across.y * down.x);
  return -way / max(length(way), 1e-9);
}

/** Deep between the strands it is dark, and at the roots too. The ends are bleached. */
fn strandColor(seen: vec3f, lock: Lock) -> vec3f {
  let deep = smoothstep(0.3, 0.85, brightness(seen));
  // Each wisp has a tone of its own, and it is round: darker at its sides.
  let wisp = wispOf(lock);
  let tone = mix(0.78, 1.22, wisp.own) * mix(1.08, 0.72, wisp.across * wisp.across * smoothstep(0.1, 0.5, lock.down));
  // Single hairs: each has its own brightness from the root to the end. From far away they melt into one tone.
  let hair = lock.across * 34.0 + sin(lock.down * 9.0 + lock.own) * 0.8;
  let own = fract(sin(floor(hair) * 91.7 + lock.own * 37.3) * 43758.5453);
  let fine = mix(0.62 + 0.76 * own, 1.0, smoothstep(0.35, 1.1, fwidth(hair)));
  return seen * tone * fine * mix(0.45, 1.2, deep) * mix(0.6, 1.15, smoothstep(0.1, 0.85, lock.down));
}

/** Light along a strand, as wide as \`narrow\` lets it be. shift: how far it lies to the end of the hair. */
fn band(way: vec3f, normal: vec3f, half_: vec3f, shift: f32, narrow: f32) -> f32 {
  let t = dot(normalize(way + normal * shift), half_);
  return pow(max(1.0 - t * t, 0.0), narrow * 0.5);
}

/** A matte hair: broad light from the form, two weak and wide bands, and the sun that comes through the thin ends from behind. */
fn strandLight(normal: vec3f, way: vec3f, place: vec3f, lock: Lock) -> vec3f {
  let eye = -normalize(place);
  let sun = look.sunDirection;
  let form = dot(normal, sun);
  let around = sqrt(max(1.0 - dot(way, sun) * dot(way, sun), 0.0));
  let soft = saturate((form + 0.25) / 1.25) * mix(0.75, 1.0, around);
  let half_ = normalize(sun + eye);
  let bands = 0.3 * band(way, normal, half_, -0.12, 24.0) + 0.36 * band(way, normal, half_, 0.18, 9.0);
  let through = pow(saturate(dot(-eye, sun) * 0.6 + 0.4), 3.0) * 1.3 * smoothstep(0.35, 1.0, lock.down);
  let seen = sunAt(place, normal) * (soft + bands * saturate(form + 0.4) + through);
  let open = openOf(normal) * mix(0.6, 1.0, lock.down);
  return seen * look.sunLight + skylight(normal, open);
}
`;
