// Where a band meets the chase: node scratch/groups.ts herons
import { groupOf, GROUP_STEP, membersOf } from '../src/game/life/herds.ts';
import { SPEED } from '../src/game/chase/story.ts';
for (let cell = 0; cell * GROUP_STEP < 2200; cell++) { const g = groupOf(cell); if (g?.band.name === process.argv[2]) console.log(cell, `flees at ${(g.fleeS / SPEED).toFixed(1)} s`, `beside ${g.d.toFixed(1)} m`, membersOf(g, []).length, 'animals'); }
