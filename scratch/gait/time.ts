// Script time of the chase and its camera for one frame, in ms.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Camera } from '../../src/engine/camera/camera.ts';
import { Chase } from '../../src/game/chase/chase.ts';
import { chaseCar } from '../../src/game/chase/chase-car.ts';
import { heightAt, wayX } from '../../src/game/world/land.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const bones = (id: string) => { const w = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(w.subarray(4, 4 + w.readUInt32LE(0)).toString()).rig.skeleton; };
for (const [name, height] of [['flat', () => 0], ['land', heightAt]] as const) {
  const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height }), camera = new Camera(), out = new Float32Array(480);
  const all: number[] = [];
  for (let i = 0; i < 6000; i++) { const t = performance.now(); chase.at(i / 60); chaseCar(camera, chase); chase.lion.pose.write(out, 0); chase.gazelle.pose.write(out, 0); all.push(performance.now() - t); }
  const rest = all.slice(1000).sort((a, b) => a - b); console.log(name, 'slow frames', all.map((ms, i) => [i, +ms.toFixed(1)]).slice(1000).filter(([, ms]) => ms > 1).slice(0, 12).join(' '),  'middle', rest[rest.length >> 1].toFixed(3), 'p99', rest[Math.floor(rest.length * 0.99)].toFixed(3), 'worst', rest.at(-1)!.toFixed(2));
}
