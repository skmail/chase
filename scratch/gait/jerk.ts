// Where a joint of a leg jumps, and where a standing foot is out of reach: bun scratch/gait/jerk.ts
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Chase } from '../../src/game/chase/chase.ts';
import { LEGS } from '../../src/game/chase/build.ts';
import { heightAt, wayX } from '../../src/game/world/land.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const bones = (id: string) => { const w = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(w.subarray(4, 4 + w.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height: heightAt });
for (const [who, from, to] of [['lion', 9, 33], ['lioness', 37, 61], ['gazelle', 9, 33]] as const) {
  const r = chase[who]; const found: string[] = []; const missed = new Map<string, string>(); let last: Float64Array | null = null;
  for (let t = from; t < to; t += 1 / 1920) {
    chase.at(t); const j = r.pose.joints;
    for (const leg of LEGS) {
      const f = r.feet[leg]; if (f.through <= 1 && f.missed > 0.004) missed.set(`${leg} ${f.step}`, `t${t.toFixed(2)} thr ${f.through.toFixed(2)} miss ${(f.missed * 100).toFixed(1)} high ${r.rhythm.high(r.s).toFixed(2)} raised ${r.raised(r.s).toFixed(2)} lean ${r.lean.toFixed(2)} lunge ${r.rhythm.lunge(r.s).toFixed(2)}`);
      const b = r.pose.find(`${leg}Shoulder`); if (last) { let d = 0; for (let k = 0; k < 4; k++) d += j[b * 7 + k] * last[b * 7 + k]; const a = 2 * Math.acos(Math.min(1, Math.abs(d))); if (a > 0.02) found.push(`${leg} ${a.toFixed(3)} t${t.toFixed(3)} thr ${f.through.toFixed(3)} miss ${(f.missed * 100).toFixed(1)}`); }
    }
    last = j.slice();
  }
  console.log(who, '\n jumps', found.slice(0, 8).join('\n   '), '\n missed', [...missed].slice(0, 12).map((x) => x.join(' ')).join('\n   '));
}
