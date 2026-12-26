// Leaf cards of an object: number of triangles and square metres of each level: node scratch/cardsum.mjs <folder> <name>...
import fs from 'node:fs';
import zlib from 'node:zlib';
const [folder, ...names] = process.argv.slice(2);
for (const file of fs.readdirSync(folder).filter((one) => names.some((name) => one.startsWith(`${name}.`)))) {
  const whole = zlib.gunzipSync(fs.readFileSync(`${folder}/${file}`));
  const n = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + n));
  const base = Math.ceil((n + 4) / 16) * 16;
  const at = ([from, size]) => new Uint8Array(whole.subarray(base + from, base + from + size)).buffer;
  console.log(file.split('.')[0].padEnd(14), head.levels.map(({ parts }) => parts.filter(({ leaves, indices }) => leaves && indices).map((part) => {
    const [c, box] = [new Uint32Array(at(part.corners)), new Float32Array(at(part.part))];
    const list = part.indices.format === 'uint16' ? new Uint16Array(at(part.indices.blob)) : new Uint32Array(at(part.indices.blob));
    let area = 0;
    for (let t = 0; t < part.count; t += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => { const i = list[t + k] * 4; return [((c[i] & 0xffff) / 65535) * box[25], ((c[i] >>> 16) / 65535) * box[26], ((c[i + 1] & 0xffff) / 65535) * box[27]]; });
      const [e, f] = [b.map((v, k) => v - a[k]), d.map((v, k) => v - a[k])];
      area += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
    }
    return `${part.count / 3} / ${area.toFixed(2)} m2`;
  }).join(' + ')).join(' | '));
}
