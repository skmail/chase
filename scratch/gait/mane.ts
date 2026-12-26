// Which bones hold the locks of the mane, from the front to the back:   bun scratch/gait/mane.ts
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';

const manifest = JSON.parse(fs.readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
const whole = zlib.gunzipSync(fs.readFileSync(`public/world/${manifest.lion}`));
const length = whole.readUInt32LE(0);
const head = JSON.parse(whole.subarray(4, 4 + length).toString()) as BakedHead;
const lists = whole.subarray(Math.ceil((length + 4) / 16) * 16);
const bones = head.rig!.skeleton;
console.log(bones.map(({ name, parent }) => `${name}<${parent < 0 ? '-' : bones[parent].name}`).slice(0, 11).join(' '), '| mane <', bones[bones.at(-1)!.parent].name);
for (const name of ['fur', 'coat']) {
  const part = head.levels[0].parts.find((one) => one.name === name)!;
  const list = (span: readonly [number, number]) => Uint8Array.from(lists.subarray(span[0], span[0] + span[1])).buffer;
  const [corners, box, holds] = [new Uint32Array(list(part.corners)), new Float32Array(list(part.part)), new Uint32Array(list(part.holds!))];
  const rows = new Map<number, Map<string, number>>();
  for (let c = 0; c < corners.length; c += 4) {
    const x = box[20] + ((corners[c] & 0xffff) / 65535) * box[25];
    if (x < 0.3) continue;
    const row = Math.floor(x * 10) / 10;
    const [which, how] = [0, 1].map((k) => holds[((corners[c + 3] >>> 20) & 2047) * 2 + k]);
    const sums = rows.get(row) ?? rows.set(row, new Map()).get(row)!;
    for (let k = 0; k < 4; k++) {
      const weight = ((how >>> (k * 8)) & 255) / 255;
      if (weight > 0) sums.set(bones[(which >>> (k * 8)) & 255].name, (sums.get(bones[(which >>> (k * 8)) & 255].name) ?? 0) + weight);
    }
  }
  for (const [row, sums] of [...rows].sort(([a], [b]) => b - a)) {
    const all = [...sums.values()].reduce((sum, n) => sum + n, 0);
    console.log(name, row.toFixed(1), [...sums].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([bone, n]) => `${bone} ${((n / all) * 100).toFixed(0)}%`).join('  '));
  }
}
