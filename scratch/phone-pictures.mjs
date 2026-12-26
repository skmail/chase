// Compares the pictures of phones with those of computers on a card that reads both (Apple): the mean and the largest difference of each channel, 0 to 255, and the time to turn them.
//   node scratch/phone-pictures.mjs lion fern      (needs a dev server of the working folder: PORT, default 5181)
import { chromium } from 'playwright-core';
const { wantedFiles } = await import('../tools/bake/files.mjs');
const names = await wantedFiles();
const port = process.env.PORT ?? 5181;
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${port}/package.json`);
for (const id of process.argv.slice(2)) console.log(id, await page.evaluate(async (name) => {
  const { unpackBaked } = await import('/src/game/objects/baked-file.ts');
  const { forPhones } = await import('/src/game/objects/build/phone-pictures.ts');
  const file = new Uint8Array(await (await fetch(`/baked/${name}`)).arrayBuffer());
  const [a, b] = [await unpackBaked(file), await unpackBaked(file)];
  const start = performance.now(); forPhones(b); const took = performance.now() - start;
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice({ requiredFeatures: ['texture-compression-bc', 'texture-compression-astc', 'texture-compression-etc2'] });
  const errors = []; device.onuncapturederror = (e) => errors.push(e.error.message);
  const module = device.createShaderModule({ code: `@group(0) @binding(0) var a: texture_2d<f32>; @group(0) @binding(1) var b: texture_2d<f32>; @group(0) @binding(2) var<storage, read_write> out: array<atomic<u32>, 12>;
    @compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) p: vec3u) { let s = textureDimensions(a); if (p.x >= s.x || p.y >= s.y) { return; }
      let d = vec4u(abs(textureLoad(a, p.xy, 0) - textureLoad(b, p.xy, 0)) * 255.0 * 16.0 + 0.5); for (var k = 0; k < 4; k++) { atomicAdd(&out[k], d[k]); atomicMax(&out[k + 4], d[k]); } }` });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const make = ({ bytes }, t) => { const { size, mips: [{ blob, bytesPerRow }] } = t; const x = device.createTexture({ size, format: t.format, usage: 6 }); device.queue.writeTexture({ texture: x }, bytes.subarray(blob[0], blob[0] + blob[1]), { bytesPerRow }, size); return x; };
  const lines = [];
  for (const [surface, set] of Object.entries(a.head.surfaces)) for (const kind of ['first', 'second', 'cover']) {
    const [one, two] = [set[kind], b.head.surfaces[surface][kind]];
    if (!one) continue;
    const out = device.createBuffer({ size: 48, usage: 0x84 }); const read = device.createBuffer({ size: 48, usage: 9 });
    const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: make(a, one).createView() }, { binding: 1, resource: make(b, two).createView() }, { binding: 2, resource: { buffer: out } }] }));
    pass.dispatchWorkgroups(Math.ceil(one.size[0] / 8), Math.ceil(one.size[1] / 8)); pass.end(); encoder.copyBufferToBuffer(out, 0, read, 0, 48); device.queue.submit([encoder.finish()]);
    await read.mapAsync(1); const n = new Uint32Array(read.getMappedRange()); const points = one.size[0] * one.size[1];
    lines.push(`${surface} ${kind} ${one.format}->${two.format} ${one.size} mean ${[0, 1, 2, 3].map((k) => (n[k] / 16 / points).toFixed(2))} most ${[4, 5, 6, 7].map((k) => (n[k] / 16).toFixed(0))}`);
  }
  return `${(a.bytes.length / 2 ** 20).toFixed(0)} MB, turned in ${took.toFixed(0)} ms ${errors.slice(0, 3)}\n  ${lines.slice(0, 14).join('\n  ')}`;
}, names[id]));
await browser.close();
