// When the lion takes a rock and when it strikes in the first two rounds, in seconds: node scratch/sound/attacks.ts
import { SPEED, leapsOf } from '../../src/game/chase/story.ts';
import { hasPerch, perchOf } from '../../src/game/world/perches.ts';
const rocks: string[] = [];
const strikes: string[] = [];
for (let round = 0; round < 60; round++) {
  if (hasPerch(round)) rocks.push((perchOf(round, 1).s / SPEED).toFixed(1));
  for (const leap of leapsOf('lion', round)) if (leap.lunge) strikes.push((leap.s / SPEED).toFixed(1));
}
console.log('rocks', rocks.join(' '), '\nstrikes', strikes.join(' '));
