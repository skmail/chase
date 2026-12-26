// Time and result of trim.ts for the saved inputs of scratch/trim-input.mjs: bun scratch/trim-time.ts <folder> forest-oak
import fs from 'node:fs';
import { trimmed } from '../src/game/objects/build/trim.ts';
const [folder, ...ids] = process.argv.slice(2);
const bytes = (text: string) => new Uint8Array(Buffer.from(text, 'base64')).slice();
for (const id of ids) for (const one of JSON.parse(fs.readFileSync(`${folder}/trim-${id}.json`, 'utf8'))) {
  const raw = bytes(one.indices);
  const indices = one.wide === 'uint16' ? new Uint16Array(raw.buffer, 0, one.count) : new Uint32Array(raw.buffer, 0, one.count);
  const cards = { corners: new Uint32Array(bytes(one.corners).buffer), tints: new Uint32Array(bytes(one.tints).buffer), indices, part: new Float32Array(bytes(one.part).buffer) };
  const cover = { texture: { format: one.format, size: one.size, mips: one.levels.map((l: { bytesPerRow: number; size: [number, number] }) => ({ blob: [0, 0] as const, bytesPerRow: l.bytesPerRow, size: l.size })) }, data: one.levels.map((l: { data: string }) => bytes(l.data)) };
  const start = performance.now();
  const cut = trimmed(cards, cover, one.seen);
  console.log(id, one.level, one.name, one.size[0], `${one.count / 3} -> ${cut.indices.length / 3} triangles, ${(performance.now() - start).toFixed(0)} ms, ${Bun.hash(new Uint8Array(cut.corners.buffer)).toString(16)}`);
}
