// Where the body of the lion comes into bark or stone in the entrance and just after it:   bun scratch/gait/trunks.ts
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';
import { CATALOGUE } from '../../src/game/objects/catalogue.ts';
import { besideAt } from '../../src/game/chase/story.ts';
import { makeChunk, THING_FLOATS } from '../../src/game/world/chunk-job.ts';
import { CHUNK, heightAt, wayX } from '../../src/game/world/land.ts';

const manifest = JSON.parse(readFileSync('.baked/manifest.json', 'utf8')) as Record<string, string>;
const pointsOf = (id: string): number[][] => {
  const file = gunzipSync(readFileSync(`.baked/${manifest[id]}`));
  const long = file.readUInt32LE(0);
  const head = JSON.parse(file.subarray(4, 4 + long).toString()) as BakedHead;
  const bytes = file.subarray(Math.ceil((long + 4) / 16) * 16);
  return head.levels[0].parts.flatMap(({ corners, part }) => Array.from({ length: corners[1] / 16 }, (_, c) => [0, 1, 2].map((k) => bytes.readFloatLE(part[0] + (20 + k) * 4) + (bytes.readUInt16LE(corners[0] + c * 16 + k * 2) / 65535) * bytes.readFloatLE(part[0] + (25 + k) * 4))));
};
// The line of the middle of its body, each 10 cm.
const line = Array.from({ length: 480 }, (_, k) => 51 + k * 0.1).map((s) => [wayX(s) + besideAt('lion', s), s]);
for (const number of [1, 2]) {
  const { things } = makeChunk({ chunk: number, stays: [0, 0, 0, 0] });
  for (let i = 0; i < things.length; i += THING_FLOATS) {
    const [px, py, pz, size, turn] = things.subarray(i, i + 5);
    const { id } = CATALOGUE[Math.floor(things[i + 7])];
    const s = -(pz - number * CHUNK);
    if (!line.some(([x, at]) => Math.hypot(x - px, at - s) < 5) || /fern|grass|litter|leaf|flower|moss|clover/.test(id)) continue;
    let near = 9; let where = 0;
    for (const [a, b, c] of pointsOf(id)) {
      const x = px + (a * Math.cos(turn) + c * Math.sin(turn)) * size;
      const y = py + b * size;
      const at = -(pz - number * CHUNK + (-a * Math.sin(turn) + c * Math.cos(turn)) * size);
      const over = y - heightAt(x, at);
      if (over < 0.12 || over > 1.35) continue;
      for (const [lx, ls] of line) { const away = Math.hypot(lx - x, ls - at); if (away < near) { near = away; where = ls; } }
    }
    if (near < 1) console.log(id.padEnd(18), `s ${s.toFixed(1)} beside ${(px - wayX(s)).toFixed(2)} size ${size.toFixed(2)}: ${near.toFixed(2)} m from the middle of the body, at ${where.toFixed(1)}`);
  }
}
