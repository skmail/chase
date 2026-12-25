// Where the feet of the baked animals are in each frame of each move: height of the lowest corner of each foot, and its speed over the ground.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const manifest = JSON.parse(readFileSync('public/world/manifest.json'));
for (const id of ['lion', 'gazelle']) {
  const whole = gunzipSync(readFileSync(`public/world/${manifest[id]}`));
  const n = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + n));
  const bytes = whole.subarray(Math.ceil((n + 4) / 16) * 16);
  const at = ([s, l], T) => new T(bytes.buffer.slice(bytes.byteOffset + s, bytes.byteOffset + s + l));
  const { boneCount, skeleton, moves, matrices } = head.rig;
  const m = at(matrices, Float32Array);
  const part = head.levels[0].parts[0];
  const box = at(part.part, Float32Array), corners = at(part.corners, Uint32Array), holds = at(part.holds, Uint32Array);
  const feet = skeleton.flatMap(({ name }, i) => (/Foot$/.test(name) ? [i] : []));
  const own = new Map(feet.map((f) => [f, []]));
  let lowest = Infinity;
  for (let i = 0; i < corners.length; i += 4) {
    const [x, y, , w] = corners.subarray(i, i + 4);
    const p = [box[20] + (x & 65535) / 65535 * box[25], box[21] + (x >>> 16) / 65535 * box[26], box[22] + (y & 65535) / 65535 * box[27]];
    const h = ((w >>> 20) & 2047) * 2;
    if ((holds[h + 1] & 255) < 200) continue;
    own.get(holds[h] & 255)?.push(p);
    lowest = Math.min(lowest, p[1]);
  }
  console.log(id, 'bones', boneCount, 'lowest at rest', lowest.toFixed(3), 'foot corners', [...own.values()].map((l) => l.length).join(' '));
  for (const [name, move] of Object.entries(moves)) {
    console.log(` ${name}: ${move.seconds.toFixed(3)} s, ${move.speed.toFixed(2)} m/s, stride ${(move.seconds * move.speed).toFixed(2)} m`);
    const dt = move.seconds / move.frames;
    for (const f of feet) {
      const rows = [];
      for (let k = 0; k < move.frames; k++) {
        const o = ((move.first + k) * boneCount + f) * 12;
        let low = [0, Infinity];
        for (const p of own.get(f)) {
          const q = [0, 1, 2].map((r) => m[o + r * 4] * p[0] + m[o + r * 4 + 1] * p[1] + m[o + r * 4 + 2] * p[2] + m[o + r * 4 + 3]);
          if (q[1] < low[1]) low = q;
        }
        const j = own.get(f)[0];
        rows.push({ y: low[1], x: m[o] * j[0] + m[o + 1] * j[1] + m[o + 2] * j[2] + m[o + 3] });
      }
      const text = rows.map(({ y, x }, k) => { const nx = rows[(k + 1) % rows.length].x; return y < 0.02 ? `[${((nx - x) / dt + move.speed).toFixed(1)}]` : Math.round(y * 100); }).join(' ');
      console.log(`   ${skeleton[f].name.padEnd(15)} ${text}`);
    }
    const pel = Array.from({ length: move.frames }, (_, k) => m[((move.first + k) * boneCount + 2) * 12 + 7]);
    console.log('   chest shift y', pel.map((v) => (v * 100).toFixed(0)).join(' '));
  }
}
