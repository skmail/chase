// Triangles that the card draws, by view, kind and level: node scratch/count.mjs [second]
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
  await page.goto('http://localhost:5181/');
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
  const rows = await page.evaluate(async (second) => {
    chase.loop.stop();
    await chase.landAt(second);
    chase.loop.show(second);
    const things = chase.renderer.drawings.find((one) => one.ordered);
    const { device } = chase;
    const size = things.ordered.length * 4 * 20;
    const read = device.createBuffer({ label: 'read', size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    // The orders are not made to be copied, so a shader brings them out.
    const out = device.createBuffer({ label: 'out', size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const module = device.createShaderModule({ label: 'copy', code: '@group(0) @binding(0) var<storage, read> a: array<u32>; @group(0) @binding(1) var<storage, read_write> b: array<u32>; @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) i: vec3u) { if (i.x < arrayLength(&a)) { b[i.x] = a[i.x]; } }' });
    const pipeline = device.createComputePipeline({ label: 'copy', layout: 'auto', compute: { module } });
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ label: 'copy', layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: things.orders } }, { binding: 1, resource: { buffer: out } }] }));
    pass.dispatchWorkgroups(Math.ceil(size / 256));
    pass.end();
    encoder.copyBufferToBuffer(out, 0, read, 0, size);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const orders = new Uint32Array(read.getMappedRange());
    const found = [];
    for (let v = 0; v < 4; v++) for (const { part, number } of things.ordered) {
      const o = (v * things.ordered.length + number) * 5;
      found.push([v, part.group.label, orders[o] / 3, orders[o + 1]]);
    }
    return found;
  }, Number(process.argv[2] ?? 6));
  for (let v = 0; v < 4; v++) {
    const own = rows.filter(([view]) => view === v).map(([, name, one, count]) => ({ name, one, count, all: one * count }));
    console.log(`view ${v}: ${(own.reduce((sum, { all }) => sum + all, 0) / 1e6).toFixed(2)} M triangles`);
    for (const { name, one, count, all } of own.sort((a, b) => b.all - a.all).slice(0, 9)) console.log(`  ${(all / 1e3).toFixed(0).padStart(6)} k  ${name}  ${one} x ${count}`);
  }
} finally { await browser.close(); }
