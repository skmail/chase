import { Chase } from '../../src/game/chase/chase.ts';
const gait = { first: 0, frames: 32, stride: 1.5 };
const chase = new Chase({ lion: gait, gazelle: gait });
let near = [9, 0], far = [0, 0];
let [slow, fast] = [9, 0];
for (let t = 0, last = NaN; t < 60; t += 0.05) { chase.at(t); if (chase.gap < near[0]) near = [chase.gap, t]; if (chase.gap > far[0]) far = [chase.gap, t]; const v = (chase.lion.s - last) / 0.05; if (v < slow) slow = v; if (v > fast) fast = v; last = chase.lion.s; }
console.log(`near ${near[0].toFixed(2)} m at ${near[1].toFixed(2)} s, far ${far[0].toFixed(2)} m at ${far[1].toFixed(2)} s, lion ${slow.toFixed(2)} to ${fast.toFixed(2)} m/s`);
