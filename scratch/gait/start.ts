// The speed of both animals at the start of the chase, in metres a second:   bun scratch/gait/start.ts
import { storyOf } from '../../src/game/chase/chase.ts';
for (let t = 2.8; t < 9.4; t += 0.2) console.log(t.toFixed(1), ...(['lion', 'gazelle'] as const).map((who) => `${who} at ${storyOf(who, t).toFixed(1)} speed ${((storyOf(who, t + 0.01) - storyOf(who, t - 0.01)) / 0.02).toFixed(1)}`));
