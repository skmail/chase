// The gallop in numbers: how far each leg is too short, slides, jumps, gap and speeds.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Chase } from '../../src/game/chase/chase.ts';
import { LEGS } from '../../src/game/chase/build.ts';
import { wayX } from '../../src/game/world/land.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const bones = (id: string) => { const w = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(w.subarray(4, 4 + w.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height: () => 0 });
for (const who of ['lion', 'gazelle'] as const) {
  const runner = chase[who];
  const where: Record<string, Record<string, number>> = {}; const missed: Record<string, number[]> = {}; let lean = 0, back = 0; let vs = [99, 0]; let last = NaN; let lastJ: Float64Array | null = null; const jumps: Record<string, number> = {};
  const T0 = 5, dt = 1 / 240;
  for (let t = T0; t < T0 + 60; t += dt) {
    chase.at(t);
    for (const l of LEGS) { const f = runner.feet[l]; const k = `${l} ${f.through <= 1 ? 'stands' : 'swings'}`; (missed[k] ??= []).push(f.missed); if (f.through <= 1 && f.missed > 0.01) { const h = (where[l] ??= {}); const q = `t${f.through.toFixed(1)} high${runner.rhythm.high(runner.s) > 0.02 ? 1 : 0} lean${Math.abs(runner.lean) > 0.25 ? 1 : 0}`; h[q] = Math.max(h[q] ?? 0, Math.round(f.missed * 1000)); } }
    lean = Math.max(lean, Math.abs(runner.lean));
    if (last === last) { const v = (runner.s - last) / dt; vs = [Math.min(vs[0], v), Math.max(vs[1], v)]; }
    last = runner.s;
    const j = runner.pose.joints;
    if (lastJ) for (let b = 0; b < runner.pose.ground; b++) { let d = 0; for (let k = 0; k < 4; k++) d += j[b * 7 + k] * lastJ[b * 7 + k]; const a = 2 * Math.acos(Math.min(1, Math.abs(d))) * 57.3 / dt; const n = runner.pose.bones[b].name; if (a > (jumps[n] ?? 0)) jumps[n] = Math.round(a); }
    lastJ = j.slice();
  }
  console.log(who, 'speed', vs.map((v) => v.toFixed(1)).join('..'), 'lean', (lean * 57.3).toFixed(0), 'NaN', runner.pose.joints.some(Number.isNaN));
  for (const [k, l] of Object.entries(missed)) console.log('  ', k.padEnd(20), 'too short max cm', (Math.max(...l) * 100).toFixed(1), 'share', (l.filter((v) => v > 0.001).length / l.length).toFixed(2));
  console.log('   where mm', JSON.stringify(where));
  console.log('   deg/s', Object.entries(jumps).filter(([n]) => !/neck|tail[3-9]/.test(n)).map(([n, a]) => `${n} ${a}`).join(', '));
}
let g = [9, 0]; for (let s = 0; s < 1e4; s += 1) { chase.at(s / 12); g = [Math.min(g[0], chase.gap), Math.max(g[1], chase.gap)]; } console.log('gap', g);
