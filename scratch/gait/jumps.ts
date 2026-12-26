// The moments at which a joint of the lion turns fastest:   bun scratch/gait/jumps.ts rightFrontShoulder
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { Bone } from '../../src/engine/animation/skeleton.ts';
import { Chase } from '../../src/game/chase/chase.ts';

const manifest = JSON.parse(fs.readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
const bonesOf = (id: string): Bone[] => { const whole = zlib.gunzipSync(fs.readFileSync(`public/world/${manifest[id]}`)); return (JSON.parse(whole.subarray(4, 4 + whole.readUInt32LE(0)).toString()) as { rig: { skeleton: Bone[] } }).rig.skeleton; };
const chase = new Chase({ lion: bonesOf('lion'), lioness: bonesOf('lioness'), gazelle: bonesOf('gazelle') }, { wayX: () => 0, height: () => 0 });
const { pose } = chase.lion;
const bone = pose.find(process.argv[2] ?? 'rightFrontShoulder');
const found: { t: number; turn: number }[] = [];
let last: number[] | null = null;
for (let t = 9; t < 24; t += 1 / 1920) {
  chase.at(t);
  const now = [...pose.joints.slice(bone * 7, bone * 7 + 4)];
  if (last) found.push({ t, turn: 2 * Math.acos(Math.min(1, Math.abs(now.reduce((sum, n, k) => sum + n * last![k], 0)))) });
  last = now;
}
found.sort((a, b) => b.turn - a.turn);
for (const { t, turn } of found.slice(0, 8)) { chase.at(t); console.log(t.toFixed(4), 's', chase.lion.s.toFixed(2), 'turn', turn.toFixed(4), 'phase', chase.lion.phase.toFixed(3), 'raised', chase.lion.raised(chase.lion.s).toFixed(2), 'missed', chase.lion.feet.rightFront.missed.toFixed(3)); }
