// The bones and parts of baked animals: node scratch/bones.mjs lion lioness
import fs from 'node:fs';
import zlib from 'node:zlib';
const manifest = JSON.parse(fs.readFileSync('.baked/manifest.json', 'utf8'));
for (const id of process.argv.slice(2)) {
  const b = zlib.gunzipSync(fs.readFileSync(`.baked/${manifest[id]}`));
  const h = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)));
  console.log(id, h.rig?.skeleton.length, h.rig?.skeleton.map(({ name, parent, at }, i) => `${i}${name}<${parent}(${at.map((n) => n.toFixed(3)).join(' ')})`).join('  '));
  console.log('  ', h.levels[0].parts.map((p) => `${p.name} ${p.count / 3}${p.strands ? ' hair' : ''}`).join(', '));
}
