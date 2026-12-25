// Lowest corner of each part in each frame, and the slide of the sole: how far the lowest corner of a standing foot goes over the ground.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const manifest = JSON.parse(readFileSync('public/world/manifest.json'));
for (const id of ['lion', 'gazelle']) {
  const whole = gunzipSync(readFileSync(`public/world/${manifest[id]}`));
  const n = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + n));
  const bytes = whole.subarray(Math.ceil((n + 4) / 16) * 16);
  const at = ([s, l], T) => new T(bytes.buffer.slice(bytes.byteOffset + s, bytes.byteOffset + s + l));
  const { boneCount, moves, matrices, skeleton } = head.rig;
  const m = at(matrices, Float32Array);
  const parts = head.levels[0].parts.map((part) => {
    const box = at(part.part, Float32Array), corners = at(part.corners, Uint32Array), holds = at(part.holds, Uint32Array);
    const list = [];
    for (let i = 0; i < corners.length; i += 4) {
      const [x, y, , w] = corners.subarray(i, i + 4);
      const h = ((w >>> 20) & 2047) * 2;
      const hold = [0, 1, 2, 3].map((k) => [(holds[h] >>> (k * 8)) & 255, ((holds[h + 1] >>> (k * 8)) & 255) / 255]).filter(([, s]) => s > 0);
      list.push({ p: [box[20] + (x & 65535) / 65535 * box[25], box[21] + (x >>> 16) / 65535 * box[26], box[22] + (y & 65535) / 65535 * box[27]], hold });
    }
    return { name: part.name, list };
  });
  const skin = ({ p, hold }, frame) => {
    const out = [0, 0, 0];
    for (const [b, s] of hold) { const o = (frame * boneCount + b) * 12; for (let r = 0; r < 3; r++) out[r] += s * (m[o + r * 4] * p[0] + m[o + r * 4 + 1] * p[1] + m[o + r * 4 + 2] * p[2] + m[o + r * 4 + 3]); }
    return out;
  };
  for (const { name, list } of parts) console.log(id, name, 'at rest lowest', Math.min(...list.map(({ p }) => p[1])).toFixed(3));
  for (const [name, move] of Object.entries(moves)) {
    console.log(` ${name}`);
    for (const part of parts) {
      const low = Array.from({ length: move.frames }, (_, f) => Math.min(...part.list.map((c) => skin(c, move.first + f)[1])));
      console.log(`   ${part.name.padEnd(9)} lowest cm: ${low.map((v) => (v * 100).toFixed(1)).join(' ')}`);
    }
    const dt = move.seconds / move.frames;
    const soles = parts.filter(({ name: p }) => p === 'coat' || p === 'antler').flatMap(({ list }) => list);
    for (const [b, bone] of skeleton.entries()) {
      if (!/Foot$/.test(bone.name)) continue;
      const own = soles.filter(({ hold }) => hold.some(([k, s]) => k === b && s > 0.6));
      const row = [];
      for (let f = 0; f < move.frames; f++) {
        let best = null;
        for (const c of own) { const q = skin(c, move.first + f); if (!best || q[1] < best.q[1]) best = { c, q }; }
        const next = skin(best.c, move.first + (f + 1) % move.frames);
        row.push(`${(best.q[1] * 100).toFixed(1)}:${((next[0] - best.q[0]) / dt + move.speed).toFixed(1)}`);
      }
      console.log(`   ${bone.name.padEnd(15)} cm:slide m/s  ${row.join(' ')}`);
    }
  }
}
