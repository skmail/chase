// The height of the top of a baked rock along its long side (x of its form), for some rows of z:   bun scratch/rock/top.ts perch-moss
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';

const manifest = JSON.parse(fs.readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
for (const id of process.argv.slice(2)) {
  const whole = zlib.gunzipSync(fs.readFileSync(`public/world/${manifest[id]}`));
  const length = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + length).toString()) as BakedHead;
  const lists = whole.subarray(Math.ceil((length + 4) / 16) * 16);
  const part = head.levels[0].parts[0];
  const list = (span: readonly [number, number]) => Uint8Array.from(lists.subarray(span[0], span[0] + span[1])).buffer;
  const corners = new Uint32Array(list(part.corners));
  const records = new Uint32Array(list(part.records!));
  const box = new Float32Array(list(part.part));
  const at = (k: number) => {
    const [x, y] = [records[Math.floor(k / 3) * 2], records[Math.floor(k / 3) * 2 + 1]];
    return [x & 8191, (x >>> 13) & 8191, (x >>> 26) | ((y & 127) << 6)][k % 3];
  };
  const place = (c: number) => {
    const [x, y] = [corners[c * 4], corners[c * 4 + 1]];
    return [box[20] + ((x & 0xffff) / 65535) * box[25], box[21] + ((x >>> 16) / 65535) * box[26], box[22] + ((y & 0xffff) / 65535) * box[27]];
  };
  console.log(id, head.min, head.max);
  for (const z of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) {
    const row: string[] = [];
    for (let x = -2.4; x <= 2.41; x += 0.3) {
      let top = Number.NEGATIVE_INFINITY;
      for (let t = 0; t < part.count; t += 3) {
        const [a, b, c] = [place(at(t)), place(at(t + 1)), place(at(t + 2))];
        const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
        if (Math.abs(area) < 1e-9) continue;
        const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
        const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
      }
      row.push(top.toFixed(2).padStart(6));
    }
    console.log(String(z).padStart(4), row.join(''));
  }
}
