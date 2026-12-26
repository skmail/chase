// The camera of the chase from behind: the widest angle to the side in ten minutes, and the order of the views.
import { glide } from '../src/game/chase/drive.ts';
let most = 0;
for (let t = 0; t < 600; t += 0.1) most = Math.max(most, Math.abs(glide(t, 'angle')) * 360);
console.log(`at most ${most.toFixed(1)} degrees aside`);
console.log(Array.from({ length: 40 }, (_, k) => glide(k * 8 + 1.6, 'high').toFixed(1)).join(' '));
