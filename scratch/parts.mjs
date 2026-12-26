// The parts of baked objects in two folders, where they are not the same: node scratch/parts.mjs <folder a> <folder b>
import fs from 'node:fs';
import zlib from 'node:zlib';
const read = (folder) => new Map(fs.readdirSync(folder).filter((f) => f.endsWith('.bin')).map((f) => {
  const b = zlib.gunzipSync(fs.readFileSync(`${folder}/${f}`));
  const h = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)));
  return [h.id, h.levels.map(({ parts }) => parts.filter((p) => !p.leaves).map((p) => `${p.name} ${p.count / 3}`).join(', ')).join(' | ')];
}));
const [a, b] = process.argv.slice(2).map(read);
for (const [id, text] of a) if (b.get(id) !== text) console.log(`${id}\n  ${text}\n  ${b.get(id)}`);
