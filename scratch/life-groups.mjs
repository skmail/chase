// Lists each group beside the way: node --experimental-strip-types scratch/life-groups.mjs (or bun)
import { groupOf, membersOf, skyGroupOf } from '../src/game/life/herds.ts';
import { Roster } from '../src/game/life/roster.ts';
import { makeChunk } from '../src/game/world/chunk-job.ts';
import { staysNow } from '../src/game/world/worlds.ts';
import { wayX } from '../src/game/world/land.ts';
const roster = new Roster();
for (let c = -1; c <= 45; c++) roster.learn(makeChunk({ chunk: c, stays: staysNow() }));
for (const [name, of, step] of [['ground', groupOf, 32], ['sky', skyGroupOf, 70]]) for (let k = 0; k * step < 2100; k++) {
  const g = of(k);
  if (!g) continue;
  const m = (roster.of(Math.floor(g.s / 48)) ?? []).filter((one) => Math.abs(one.s - g.s) < 14);
  console.log(`${name} ${g.world} ${g.band.name} flees at ${(g.fleeS / 12).toFixed(1)} s, d ${g.d.toFixed(0)}, ${m.map((one) => `${one.kind.id}@${(one.x - wayX(one.s)).toFixed(0)}`).join(' ')}`);
}
