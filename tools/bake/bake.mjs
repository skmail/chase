#!/usr/bin/env node
// Makes the finished objects of src/game/objects/catalogue.ts in .baked, only those that are missing or old. Only the tests and the tools need them: the game builds its own.
//   bake [id ...]   these objects, also when they are there     bake --check   only looks, and fails when one is missing
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { missingInLibrary } from '../objects/library-plugin.mjs';
import { folder, missingFiles, wantedFiles, writeManifest } from './files.mjs';

const asked = process.argv.slice(2);
const wanted = await wantedFiles();
if (asked.includes('--check')) {
  const missing = missingFiles(wanted);
  if (missing.length > 0) { console.error(`Finished objects are missing or old: ${missing.join(', ')}. Run: bun run bake`); process.exit(1); }
  console.log(`All ${Object.keys(wanted).length} finished objects are there.`);
  process.exit(0);
}

fs.mkdirSync(folder, { recursive: true });
const ids = asked.length > 0 ? asked : missingFiles(wanted);
if (ids.length === 0) {
  writeManifest(wanted);
  console.log(`All ${Object.keys(wanted).length} finished objects are there.`);
  process.exit(0);
}
console.log(`Making ${ids.length} finished objects.`);
/** Pages that build side by side. Each has two workers of its own, and needs up to 2 GB. */
const HANDS = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2), Math.floor(os.totalmem() / 2 ** 31)));
const worker = { format: 'es', plugins: () => [missingInLibrary()] };
const server = await createServer({ configFile: false, plugins: [missingInLibrary()], server: { port: 5199, hmr: false, watch: null }, worker, optimizeDeps: { noDiscovery: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const failed = [];

async function work() {
  for (let id = ids.shift(); id; id = ids.shift()) {
    const page = await browser.newPage();
    page.on('pageerror', (error) => console.error(`${id}: ${error.message}`));
    await page.exposeFunction('saveBaked', (name, base64) => { fs.writeFileSync(path.join(folder, wanted[name]), Buffer.from(base64, 'base64')); });
    const start = performance.now();
    try {
      await page.goto('http://localhost:5199/tools/bake/bake.html');
      await page.waitForFunction(() => 'bakeOne' in globalThis);
      const about = await page.evaluate((name) => globalThis.bakeOne(name), id);
      const size = fs.statSync(path.join(folder, wanted[id])).size;
      console.log(`${id}: ${(size / 2 ** 20).toFixed(2)} MB in ${((performance.now() - start) / 1000).toFixed(0)} s, ${about}`);
    } catch (error) {
      failed.push(id);
      console.error(`${id} FAILED: ${error.message.split('\n')[0]}`);
    }
    await page.close();
  }
}
try {
  await Promise.all(Array.from({ length: HANDS }, work));
} finally {
  await browser.close();
  await server.close();
}
writeManifest(wanted);
console.log(failed.length > 0 ? `failed: ${failed.join(', ')}` : 'done');
process.exit(failed.length > 0 ? 1 : 0);
