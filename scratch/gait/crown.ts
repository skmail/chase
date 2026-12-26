// How high the locks lie over the coat along the middle of the neck, in metres of the animal at rest:   bun scratch/gait/crown.ts lion
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';

const manifest = JSON.parse(fs.readFileSync('.baked/manifest.json', 'utf8')) as Record<string, string>;
const whole = zlib.gunzipSync(fs.readFileSync(`.baked/${manifest[process.argv[2]]}`));
const length = whole.readUInt32LE(0);
const head = JSON.parse(whole.subarray(4, 4 + length).toString()) as BakedHead;
const lists = whole.subarray(Math.ceil((length + 4) / 16) * 16);
const places = (name: string) => {
  const part = head.levels[0].parts.find((one) => one.name === name)!;
  const list = (span: readonly [number, number]) => Uint8Array.from(lists.subarray(span[0], span[0] + span[1])).buffer;
  const corners = new Uint32Array(list(part.corners));
  const box = new Float32Array(list(part.part));
  return Array.from({ length: corners.length / 4 }, (_, c) => [box[20] + ((corners[c * 4] & 0xffff) / 65535) * box[25], box[21] + ((corners[c * 4] >>> 16) / 65535) * box[26], box[22] + ((corners[c * 4 + 1] & 0xffff) / 65535) * box[27]]);
};
const [coat, fur] = [places('coat'), places('fur')];
for (let x = 1.05; x > 0.1; x -= 0.05) {
  const top = (list: number[][]) => list.filter((p) => Math.abs(p[0] - x) < 0.025 && Math.abs(p[2]) < 0.05).map((p) => p[1]).sort((a, b) => b - a);
  const [skin, hair] = [top(coat), top(fur).filter((y) => y > 0.9)];
  console.log(x.toFixed(2), 'coat', skin[0]?.toFixed(3), 'hair', hair[0]?.toFixed(3), 'corners', hair.length);
}
