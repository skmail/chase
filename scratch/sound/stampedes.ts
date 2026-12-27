// When the herds run beside the chase, in seconds of the watcher: bun scratch/sound/stampedes.ts
import { watchedAt } from '../../src/game/chase/dive.ts';
import { SPEED } from '../../src/game/chase/story.ts';
import { breaksOutAt, PACE, RUN, stampedesIn } from '../../src/game/life/stampede.ts';

for (const herd of stampedesIn(0, 2100)) { const at = breaksOutAt(herd); console.log(herd.world, watchedAt(at * SPEED).toFixed(1), 'to', watchedAt((at + RUN / PACE) * SPEED).toFixed(1), 'side', herd.side); }
