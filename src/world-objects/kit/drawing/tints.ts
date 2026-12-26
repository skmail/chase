/** The tints of patterns on the graphics card: each point of the picture asks the points of the fine mesh around it, see `Pattern.tint` in ../patches.ts. */
import { PATCH_RANGE, PATCH_SIZE, type Later, type Patches, type Pattern, settled } from "../patches.ts";
import { answered, openedCard, silence } from "./card.ts";

export { hasCard } from "./card.ts";

const POINTS = PATCH_SIZE * PATCH_SIZE;
const GROUP = 64;
const CODE = /* wgsl */ `
struct Work { cell: f32, soft: f32, mask: u32, range: f32 }
@group(0) @binding(0) var<uniform> work: Work;
@group(0) @binding(1) var<storage, read> samples: array<f32>;
@group(0) @binding(2) var<storage, read> starts: array<u32>;
@group(0) @binding(3) var<storage, read> faces: array<f32>;
@group(0) @binding(4) var<storage, read> owners: array<u32>;
@group(0) @binding(5) var<storage, read_write> picture: array<u32>;

fn sampled(at: u32) -> vec3f { return vec3f(samples[at], samples[at + 1u], samples[at + 2u]); }
fn cornered(at: u32, share: vec3f) -> vec3f {
  let a = vec3f(faces[at], faces[at + 1u], faces[at + 2u]);
  let b = vec3f(faces[at + 3u], faces[at + 4u], faces[at + 5u]);
  return a * share.x + b * share.y + vec3f(faces[at + 6u], faces[at + 7u], faces[at + 8u]) * share.z;
}
fn slotOf(place: vec3i) -> u32 {
  let mixed = bitcast<u32>((place.x * 73856093) ^ (place.y * 19349663) ^ (place.z * 83492791));
  return (mixed ^ (mixed >> 15u)) & work.mask;
}

@compute @workgroup_size(${GROUP}) fn main(@builtin(global_invocation_id) id: vec3u) {
  let owner = owners[id.x];
  if (owner == 0u) { picture[id.x] = 0u; return; }
  let face = (owner - 1u) * 32u;
  let far = vec2f(f32(id.x % ${PATCH_SIZE}u), f32(id.x / ${PATCH_SIZE}u)) - vec2f(faces[face + 27u], faces[face + 28u]);
  let turned = faces[face + 29u];
  let on = select(far, vec2f(turned) - far, turned > 0.0) / faces[face + 30u];
  let share = vec3f(1.0 - on.x - on.y, on);
  let place = cornered(face, share);
  let normal = cornered(face + 9u, share);
  let corner = vec3i(floor(place / work.cell - 0.5));
  var all = vec4f(0.0);
  for (var k = 0; k < 8; k++) {
    let slot = slotOf(corner + vec3i(k & 1, (k >> 1u) & 1, k >> 2u));
    let end = starts[slot + 1u];
    for (var i = starts[slot]; i < end; i++) {
      let at = i * 9u;
      let way = sampled(at) - place;
      let distance = dot(way, way) + work.soft;
      let weight = select(0.002, 1.0, dot(sampled(at + 3u), normal) > 0.2) / (distance * distance);
      all += vec4f(sampled(at + 6u), 1.0) * weight;
    }
  }
  var tint = max(cornered(face + 18u, share), vec3f(0.0));
  if (all.w > 0.0) { tint = all.xyz / all.w; }
  let bytes = vec3u(min(sqrt(max(tint, vec3f(0.0)) / work.range), vec3f(1.0)) * 255.0 + 0.5);
  picture[id.x] = bytes.x | (bytes.y << 8u) | (bytes.z << 16u);
}`;

const programs = new WeakMap<GPUDevice, Promise<GPUComputePipeline>>();
function programFor(device: GPUDevice): Promise<GPUComputePipeline> {
  let own = programs.get(device);
  if (!own) programs.set(device, (own = device.createComputePipelineAsync({ layout: "auto", compute: { module: device.createShaderModule({ code: CODE }), entryPoint: "main" } })));
  return own;
}

async function onCard(device: GPUDevice, all: readonly Later[]): Promise<void> {
  const pipeline = await answered(programFor(device));
  const { COPY_DST, COPY_SRC, MAP_READ, STORAGE, UNIFORM } = GPUBufferUsage;
  const made: GPUBuffer[] = [];
  const buffer = (size: number, usage: number) => {
    const own = device.createBuffer({ size, usage });
    made.push(own);
    return own;
  };
  const filled = (values: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number = STORAGE) => {
    const own = buffer(Math.max(values.byteLength, 16), usage | COPY_DST);
    device.queue.writeBuffer(own, 0, values);
    return own;
  };
  // The levels of one object ask the same fine mesh.
  const fine = new Map<Pattern, readonly GPUBuffer[]>();
  try {
    const picture = buffer(POINTS * 4, STORAGE | COPY_SRC);
    const back = buffer(POINTS * 4 * all.length, MAP_READ | COPY_DST);
    for (const [i, { pattern, faces, owners }] of all.entries()) {
      const { samples, starts, cell, soft, gain } = pattern;
      const work = new Float32Array([cell, soft, 0, PATCH_RANGE * gain, 0, 0, 0, 0]);
      new Uint32Array(work.buffer)[2] = starts.length - 2;
      const known = fine.get(pattern) ?? [filled(samples), filled(starts)];
      fine.set(pattern, known);
      const entries = [filled(work, UNIFORM), ...known, filled(faces), filled(owners), picture].map((own, binding) => ({ binding, resource: { buffer: own } }));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
      pass.dispatchWorkgroups(POINTS / GROUP);
      pass.end();
      encoder.copyBufferToBuffer(picture, 0, back, i * POINTS * 4, POINTS * 4);
      device.queue.submit([encoder.finish()]);
    }
    await answered(back.mapAsync(GPUMapMode.READ));
    const got = new Uint8Array(back.getMappedRange());
    all.forEach(({ pixels }, i) => pixels.set(got.subarray(i * POINTS * 4, (i + 1) * POINTS * 4)));
  } finally {
    for (const own of made) own.destroy();
  }
}

/** So many pictures wait together for the card. */
const TOGETHER = 8;
/** Paints the patterns of these parts that were left for later, on the card or, where there is none, on the processor. */
export async function paintLater(parts: readonly { patches?: Patches }[]): Promise<void> {
  const waiting = parts.flatMap(({ patches }) => (patches?.later ? [patches] : []));
  if (waiting.length === 0) return;
  const device = await openedCard();
  if (device) await paintAll(device, waiting).catch(silence);
  waiting.forEach(settled);
}
async function paintAll(device: GPUDevice, waiting: readonly Patches[]): Promise<void> {
  for (let i = 0; i < waiting.length; i += TOGETHER) {
    const now = waiting.slice(i, i + TOGETHER);
    await onCard(device, now.map(({ later }) => later!));
    for (const patches of now) delete patches.later;
  }
}
