import { LOOK_FLOATS, writeLook } from '../src/engine/render/look.ts';
import { lightAt, LOOKS, sunAt } from '../src/game/look.ts';
// Degrees in a second that the sun turns, over the round: a fast sun looks like a switch.
const now = new Float32Array(LOOK_FLOATS), next = new Float32Array(LOOK_FLOATS);
for (let t = 12; t < 175; t += 5) {
  writeLook(now, LOOKS, lightAt(t * 12), { sun: sunAt(t * 12), floor: 0 }); writeLook(next, LOOKS, lightAt(t * 12 + 1.2), { sun: sunAt(t * 12 + 1.2), floor: 0 });
  const turn = Math.acos(Math.min(1, now[0] * next[0] + now[1] * next[1] + now[2] * next[2])) * 573;
  if (turn > 0.5) console.log(t, 'pitch', (Math.asin(now[1]) * 57.3).toFixed(0), 'turns', turn.toFixed(1));
}
