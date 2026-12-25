// Looks at the group of a cell from the way, before it, at so many seconds from its flight: bun scratch/life-look.mjs <name> <ground|sky> <cell> <seconds>...
import { spawnSync } from 'node:child_process';
import { groupOf, skyGroupOf } from '../src/game/life/herds.ts';
import { heightAt, wayX } from '../src/game/world/land.ts';
const [name, kind, cell, ...times] = process.argv.slice(2);
const g = (kind === 'sky' ? skyGroupOf : groupOf)(Number(cell));
const views = times.map((t) => {
  const at = g.fleeS / 12 + Number(t);
  const s = at * 12;
  const [ox, oy] = [wayX(s), heightAt(wayX(s), s)];
  const from = [wayX(g.s - 9) + g.d * 0.15, g.s - 7];
  const p = [from[0] - ox, heightAt(from[0], from[1]) + 1.5 - oy, s - from[1]];
  const q = [wayX(g.s) + g.d - ox, heightAt(wayX(g.s) + g.d, g.s) + (g.band.high ?? 0.6) - oy, s - g.s - Math.max(Number(t), 0) * 5];
  return `${at.toFixed(2)}::${p.map((v) => v.toFixed(2)).join(',')}:${q.map((v) => v.toFixed(2)).join(',')}`;
});
console.log(g.world, g.band.name, spawnSync('node', ['scratch/look.mjs', name, ...views], { encoding: 'utf8' }).stderr);
