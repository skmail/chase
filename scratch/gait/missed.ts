// Where a leg is too short for its foot:   bun scratch/gait/missed.ts lion 12 16
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { LEGS } from '../../src/game/chase/build.ts';
import { Chase } from '../../src/game/chase/chase.ts';
import { heightAt, wayX } from '../../src/game/world/land.ts';

const [who, from, to] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
const bones = (id: string) => { const file = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()).rig.skeleton; };
for (const [name, height] of [['flat', () => 0], ['real land', heightAt]] as const) {
  const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height });
  const runner = chase[who as 'lion' | 'gazelle'];
  for (const leg of LEGS) for (const stands of [true, false]) {
    let worst = { missed: 0, t: 0, through: 0, lean: 0 };
    for (let t = Number(from); t < Number(to); t += 1 / 240) {
      chase.at(t);
      const { missed, through } = runner.feet[leg];
      if (through <= 1 === stands && missed > worst.missed) worst = { missed, t, through, lean: runner.lean };
    }
    console.log(name, leg, stands ? 'stands' : 'swings', Object.entries(worst).map(([key, value]) => `${key} ${value.toFixed(3)}`).join(' '));
  }
}
