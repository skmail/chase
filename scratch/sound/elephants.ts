// When the elephants of the first lakes are heard, in seconds: node scratch/sound/elephants.ts
import { SPEED } from '../../src/game/chase/story.ts';
import { watchedAt } from '../../src/game/chase/dive.ts';
import { callsBetween } from '../../src/game/sound/voices.ts';

for (let at = 0; at < 400; at += 0.5) for (const call of callsBetween(at * SPEED, at, at + 0.5)) if (call.take === 'rumble' || call.take === 'trunk') console.log(call.take, watchedAt(call.at * SPEED).toFixed(1), (call.place.s - call.at * SPEED).toFixed(0), 'm ahead');
