// The worst of each rule of tests/chase.test.ts, and where.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Chase } from '../../src/game/chase/chase.ts';
import { LEGS } from '../../src/game/chase/build.ts';
import { obstacleOf } from '../../src/game/world/obstacles.ts';
import { wayX } from '../../src/game/world/land.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const bones = (id: string) => { const w = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(w.subarray(4, 4 + w.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height: () => 0 });
for (const who of ['lion', 'gazelle'] as const) { const r = chase[who]; const out = new Float32Array(r.pose.bones.length * 12);
  const { ahead, down } = r.build.toe;
  for (const leg of LEGS) { const b = r.pose.find(leg + 'Foot'), at = r.pose.bones[b].at; let first: number[] | null = null; const w = { slideS: [0, 0], slideX: [0, 0], high: [0, 0], low: [0, 0] } as Record<string, number[]>;
    const top = (k: string, v: number, t: number) => { if (Math.abs(v) > Math.abs(w[k][0])) w[k] = [Math.round(v * 1000), t, Math.round(r.lean * 57)]; };
    for (let t = 200; t < 224; t += 1 / 240) { chase.at(t); r.pose.write(out, 0); const p = [at[0] + ahead, at[1] - down, at[2], 1]; const row = (q: number) => p.reduce((a, v, k) => a + v * out[b * 12 + q + k], 0); const x = row(0) + r.x, y = row(4), s = r.s - row(8);
      if (y < 0) top('low', y * 1000 / 1000, t); if (r.feet[leg].through > 1) { first = null; continue; } first ??= [x, s];
      const abs = (k: string, v: number) => { if (Math.abs(v * 1000) > Math.abs(w[k][0])) w[k] = [+(v * 1000).toFixed(1), +t.toFixed(2), Math.round(r.lean * 57), +r.feet[leg].through.toFixed(2)]; };
      abs('slideS', s - first[1]); abs('slideX', x - first[0]); abs('high', y); }
    console.log(who, leg, JSON.stringify(w)); }
  for (let i = 1; i < 6; i++) { const o = obstacleOf(i); console.log(' over', i, o.height, LEGS.map((leg) => { let m = 9; for (let a = o.s - 3; a < o.s + 3; a += 0.02) { r.run(a); if (Math.abs(r.feet[leg].s - o.s) < 0.3) m = Math.min(m, r.feet[leg].high); } return m.toFixed(2); }).join(' ')); }
}
