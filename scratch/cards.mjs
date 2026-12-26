// How much of each leaf card has a leaf on it, by the area of its triangles, and how much a tighter outline would keep: node scratch/cards.mjs [name] [copy of the picture]
import fs from 'node:fs';
import zlib from 'node:zlib';
const folder = 'public/world/';
const [want = '', copy = '1'] = process.argv.slice(2);
export function bc4(data, bytesPerRow, w, h) {
  const out = new Uint8Array(w * h);
  for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
    const o = (by / 4) * bytesPerRow + (bx / 4) * 8;
    const [a, b] = [data[o], data[o + 1]];
    const p = a > b ? [a, b, ...[1, 2, 3, 4, 5, 6].map((k) => (a * (7 - k) + b * k) / 7)] : [a, b, ...[1, 2, 3, 4].map((k) => (a * (5 - k) + b * k) / 5), 0, 255];
    let bits = 0n;
    for (let k = 5; k >= 0; k--) bits = (bits << 8n) | BigInt(data[o + 2 + k]);
    for (let k = 0; k < 16; k++) { const [x, y] = [bx + (k & 3), by + (k >> 2)]; if (x < w && y < h) out[y * w + x] = p[Number((bits >> BigInt(k * 3)) & 7n)]; }
  }
  return out;
}
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hull(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const out = []; for (const p of list) { while (out.length > 1 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(points), ...half(points.reverse())];
}
const areaOf = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2;
for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.bin') && name.includes(want))) {
  const whole = zlib.gunzipSync(fs.readFileSync(folder + file));
  const n = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + n));
  const base = Math.ceil((n + 4) / 16) * 16;
  const at = ([from, size]) => new Uint8Array(whole.subarray(base + from, base + from + size));
  for (const [l, level] of head.levels.entries()) for (const part of level.parts) {
    const surface = head.surfaces[part.surface];
    if (!part.leaves || !surface.cover) continue;
    const { blob, bytesPerRow, size: [w, h] } = surface.cover.mips[Number(copy)];
    const map = bc4(at(blob), bytesPerRow, w, h);
    const [corners, box] = [new Uint32Array(at(part.corners).buffer), new Float32Array(at(part.part).buffer)];
    const list = part.indices && (part.indices.format === 'uint16' ? new Uint16Array(at(part.indices.blob).buffer) : new Uint32Array(at(part.indices.blob).buffer));
    const [low, more, sizes] = [box.subarray(20, 24), box.subarray(24, 28), box.subarray(28, 32)];
    let [all, leaf, tight, longest] = [0, 0, 0, 0];
    for (let t = 0; t < part.count; t += 3) {
      const p = [0, 1, 2].map((k) => {
        const c = list ? list[t + k] : t + k;
        const [x, y, z] = corners.subarray(c * 4, c * 4 + 3);
        return { uv: [(low[3] + ((y >>> 16) / 65535) * sizes[0]) * w, (more[0] + ((z & 0xffff) / 65535) * sizes[1]) * h], at: [low[0] + ((x & 0xffff) / 65535) * more[1], low[1] + ((x >>> 16) / 65535) * more[2], low[2] + ((y & 0xffff) / 65535) * more[3]] };
      });
      const [e, f] = [1, 2].map((k) => p[k].at.map((v, i) => v - p[0].at[i]));
      const area = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
      const [a, b, c] = p.map(({ uv }) => uv);
      const whole2 = cross(a, b, c);
      if (Math.abs(whole2) < 1e-6) continue;
      let [inside, covered] = [0, 0];
      const points = [];
      for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
        const q = [x + 0.5, y + 0.5];
        const s = [cross(b, c, q), cross(c, a, q), cross(a, b, q)].map((v) => v / whole2);
        if (Math.min(...s) < 0) continue;
        inside++;
        if (map[(((y % h) + h) % h) * w + (((x % w) + w) % w)] > 100) { covered++; points.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]); }
      }
      longest = Math.max(longest, inside);
      if (!inside) { all += area; leaf += area; tight += area; continue; }
      all += area;
      leaf += (area * covered) / inside;
      if (points.length) tight += area * Math.min(areaOf(hull(points)) / inside, 1);
    }
    console.log(file.split('.')[0].padEnd(16), l, part.name.padEnd(12), String(part.count / 3).padStart(5), `cards ${all.toFixed(2)} m2, leaf ${((leaf / all) * 100).toFixed(0)}%, outline ${((tight / all) * 100).toFixed(0)}%, largest ${longest} points`);
  }
}
