// When the middle of the chase is at each obstacle, in seconds.
import { obstacleOf } from '../../src/game/world/obstacles.ts';
import { sideOf, SPEED } from '../../src/game/chase/story.ts';
for (let i = 0; i < 9; i++) { const o = obstacleOf(i); console.log(i, (o.s / SPEED).toFixed(2), 's', o.id, 'd', o.d.toFixed(2), 'side', sideOf(i)); }
