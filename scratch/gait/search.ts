// Searches the gallop with the longest reach in which each foot still gets to its place: bun scratch/gait/search.ts [lion|lioness|gazelle] [tries]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { GAZELLE, LEGS, LION, LIONESS, type Build } from '../../src/game/chase/build.ts';
import { Runner } from '../../src/game/chase/runner.ts';
const who = (process.argv[2] ?? 'lion') as 'lion' | 'lioness' | 'gazelle';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const file = gunzipSync(readFileSync(`public/world/${manifest[who]}`));
const bones = JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()).rig.skeleton;
const land = { wayX: () => 0, height: () => 0 };
const base = structuredClone({ lion: LION, lioness: LIONESS, gazelle: GAZELLE }[who]);
type Result = { score: number; stand: number; swing: number; fast: number };
function measure(build: Build): Result {
  const runner = new Runner(who === 'gazelle' ? 'gazelle' : 'lion', { ...build, low: build.low - 0.02 }, bones, land as never);
  let [stand, swing, fast] = [0, 0, 0]; let last: Float64Array | null = null;
  // Two moments next to each other show how fast a joint turns, and a snap at the limit of a leg.
  for (let i = 0; i < 4200; i++) {
    const s = 1000 + Math.floor(i / 2) * 0.0667 + (i % 2) * 0.004;
    if (i % 2 === 0) last = null;
    runner.run(s);
    if (runner.raised(s) > 0.001 || runner.rhythm.high(s) > 0.02 || runner.rhythm.lunge(s) > 0) { last = null; continue; }
    for (const leg of LEGS) { const f = runner.feet[leg]; if (f.through <= 1) stand = Math.max(stand, f.missed); else swing = Math.max(swing, f.missed); }
    const { joints, bones: all, ground } = runner.pose;
    if (last) for (let b = 0; b < ground; b++) { if (!/Upper|Lower|Shoulder/.test(all[b].name)) continue; let d = 0; for (let k = 0; k < 4; k++) d += joints[b * 7 + k] * last[b * 7 + k]; fast = Math.max(fast, 2 * Math.acos(Math.min(1, Math.abs(d))) * 57.3 * 3000); }
    last = joints.slice();
  }
  const reach = build.stance.front + build.stance.hind;
  return { stand, swing, fast, score: reach * 4 + build.snatch * 1.5 + build.coil * 0.4 + build.rock - build.low * 2 - Math.max(stand - 0.002, 0) * 60 - Math.max(swing - 0.03, 0) * 12 - Math.max(fast - 3300, 0) / 1500 };
}
const range: Record<string, [number, number]> = { front: [0.3, 0.6], hind: [0.3, 0.62], snatch: [0.05, 0.16], leadFront: [0, 0.6], leadHind: [0, 0.6], foldFront: [0, 1.6], foldHind: [0.4, 2.2], liftFront: [0.14, 0.34], liftHind: [0.12, 0.34], low: [0.02, 0.16], bob: [0.035, 0.1], rock: [0.06, 0.2], coil: who === 'gazelle' ? [0.15, 0.4] : [0.45, 0.75], aheadFront: [-0.18, 0.16], aheadHind: [-0.18, 0.2] };
const read = (b: Build): Record<string, number> => ({ front: b.stance.front, hind: b.stance.hind, snatch: b.snatch, low: b.low, bob: b.bob, rock: b.rock, coil: b.coil, aheadFront: b.ahead.front, aheadHind: b.ahead.hind, liftFront: b.lift.front, liftHind: b.lift.hind, leadFront: b.lead.front, leadHind: b.lead.hind, foldFront: b.legs.front.fold, foldHind: b.legs.hind.fold });
const make = (v: Record<string, number>): Build => ({ ...base, stance: { front: v.front, hind: v.hind }, snatch: v.snatch, low: v.low, bob: v.bob, rock: v.rock, coil: v.coil, ahead: { front: v.aheadFront, hind: v.aheadHind }, lift: { front: v.liftFront, hind: v.liftHind }, lead: { front: v.leadFront, hind: v.leadHind }, legs: { front: { ...base.legs.front, fold: v.foldFront }, hind: { ...base.legs.hind, fold: v.foldHind } } });
let best = read(base); let found = measure(base); console.log(who, 'before', JSON.stringify(found));
let wide = 0.3;
for (let i = 0; i < Number(process.argv[3] ?? 900); i++) {
  const next = { ...best };
  for (const key of Object.keys(range)) if (Math.random() < 0.4) { const [low, high] = range[key]; next[key] = Math.min(Math.max(next[key] + (Math.random() - 0.5) * 2 * wide * (high - low), low), high); }
  const now = measure(make(next));
  if (now.score > found.score) [best, found] = [next, now];
  wide = Math.max(wide * 0.997, 0.04);
}
console.log(who, 'after', JSON.stringify(found), JSON.stringify(Object.fromEntries(Object.entries(best).map(([k, v]) => [k, Number(v.toFixed(3))]))));
