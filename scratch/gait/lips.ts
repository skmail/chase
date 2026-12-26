// The outline of the muzzle around the line of the lips, in metres of a lion against the nose:   bun scratch/gait/lips.ts lion lioness
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';

const step = (a: number, b: number, x: number): number => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const level = (x: number): number => 0.024 * step(-0.06, -0.15, x) - 0.007 * step(-0.012, -0.05, x);
const manifest = JSON.parse(fs.readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
for (const [id, size] of [['lion', 1], ['lioness', Number(process.argv[2] ?? 0.84)]] as const) {
  const whole = zlib.gunzipSync(fs.readFileSync(`public/world/${manifest[id]}`));
  const length = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + length).toString()) as BakedHead;
  const lists = whole.subarray(Math.ceil((length + 4) / 16) * 16);
  const part = head.levels[0].parts.find((one) => one.name === 'coat')!;
  const list = (span: readonly [number, number]) => Uint8Array.from(lists.subarray(span[0], span[0] + span[1])).buffer;
  const corners = new Uint32Array(list(part.corners));
  const box = new Float32Array(list(part.part));
  const joint = head.rig!.skeleton.find(({ name }) => name === 'head')!.at;
  const points = Array.from({ length: corners.length / 4 }, (_, c) => [box[20] + ((corners[c * 4] & 0xffff) / 65535) * box[25], box[21] + ((corners[c * 4] >>> 16) / 65535) * box[26], box[22] + ((corners[c * 4 + 1] & 0xffff) / 65535) * box[27]])
    .map(([x, y, z]) => [(x - joint[0]) / size - 0.3042, (y - joint[1]) / size + 0.1817, Math.abs(z - joint[2]) / size]);
  for (const above of [0.03, 0.018, 0.009, 0, -0.009, -0.018, -0.03]) {
    const at = (z: number): string => { const near = points.filter((p) => p[0] > -0.2 && Math.abs(p[1] - level(p[0]) - above) < 0.006 && Math.abs(p[2] - z) < 0.005).map((p) => p[0]); return near.length ? Math.max(...near).toFixed(3) : '  -   '; };
    console.log(id, String(above).padStart(6), [0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08].map(at).join(' '), ' corners', points.filter((p) => p[0] > -0.14 && Math.abs(p[1] - level(p[0]) - above) < 0.0045).length);
  }
}
