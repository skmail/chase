// Where the sole of each foot is at rest against its joint, in metres: heel, toe, sides, height.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const manifest = JSON.parse(readFileSync('public/world/manifest.json'));
for (const id of ['lion', 'gazelle']) {
  const whole = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); const n = whole.readUInt32LE(0); const head = JSON.parse(whole.subarray(4, 4 + n)); const bytes = whole.subarray(Math.ceil((n + 4) / 16) * 16);
  const at = ([s, l], T) => new T(bytes.buffer.slice(bytes.byteOffset + s, bytes.byteOffset + s + l));
  console.log(id, head.levels[0].parts.map((p) => `${p.name}${p.strands ? '*' : ''} ${p.count}`).join(', '));
  for (const [b, bone] of head.rig.skeleton.entries()) {
    if (!/Foot$|head$/.test(bone.name)) continue;
    const pts = [];
    for (const part of head.levels[0].parts) {
      if (part.strands) continue;
      const box = at(part.part, Float32Array), corners = at(part.corners, Uint32Array), holds = at(part.holds, Uint32Array);
      for (let i = 0; i < corners.length; i += 4) { const [x, y, , w] = corners.subarray(i, i + 4); const h = ((w >>> 20) & 2047) * 2;
        if ((holds[h] & 255) !== b || (holds[h + 1] & 255) < 150) continue;
        pts.push([box[20] + (x & 65535) / 65535 * box[25], box[21] + (x >>> 16) / 65535 * box[26], box[22] + (y & 65535) / 65535 * box[27]]); }
    }
    const low = Math.min(...pts.map((p) => p[1])); const sole = pts.filter((p) => p[1] < low + 0.02);
    const r = (l, k) => [Math.min(...l.map((p) => p[k] - bone.at[k])), Math.max(...l.map((p) => p[k] - bone.at[k]))].map((v) => v.toFixed(3)).join('..');
    console.log(' ', bone.name.padEnd(15), 'low', low.toFixed(3), 'sole x', r(sole, 0), 'z', r(sole, 2), 'all x', r(pts, 0), 'y', r(pts, 1));
  }
}
