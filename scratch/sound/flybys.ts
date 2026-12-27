// The flocks that fly over the camera, in seconds of the watcher, and how near they come: bun scratch/sound/flybys.ts
import { heldAt, watchedAt } from '../../src/game/chase/dive.ts';
import { SPEED } from '../../src/game/chase/story.ts';
import { flyAt, flybyOf, flybysNear } from '../../src/game/life/flyby.ts';
import { heightAt } from '../../src/game/world/land.ts';

let slowest = 0;
for (let cell = 0; cell < 60; cell++) { const start = performance.now(); flybyOf(cell); if (cell > 5) slowest = Math.max(slowest, performance.now() - start); }
console.log('slowest search', slowest.toFixed(1), 'ms');
const place = { x: 0, y: 0, s: 0 };
for (const flyby of flybysNear(2200, 2200)) {
  let low = 99;
  for (let t = -6; t < 16; t += 0.1) for (let bird = 0; bird < flyby.birds; bird++) { flyAt(flyby, bird, flyby.meets + t, place); low = Math.min(low, place.y - heightAt(place.x, place.s)); }
  console.log(watchedAt(flyby.meets * SPEED).toFixed(1), flyby.id, flyby.birds, 'lowest over the ground', low.toFixed(1));
}
let most = 0;
for (let t = 8; t < 180; t += 1 / 60) most = Math.max(most, heldAt(t));
console.log('stillest', most.toFixed(2));
