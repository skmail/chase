import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Camera } from '../src/engine/camera/camera.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { heightAt, waterAt, wayX } from '../src/game/world/land.ts';
const m = JSON.parse(readFileSync('.baked/manifest.json','utf8'));
const bones = (id: string) => { const f = gunzipSync(readFileSync(`.baked/${m[id]}`)); return JSON.parse(f.subarray(4,4+f.readUInt32LE(0)).toString()).rig.skeleton; };
for (const [name, height] of [['land', heightAt], ['flat', () => 0]] as const) {
  const camera = new Camera(); const drive = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height });
  let last: number[] = [], speed: number[] = []; const worst = [0,0,0,0,0,0], at = [0,0,0,0,0,0]; let low = 9, water = 9;
  for (let t = 0; t < 540; t += 1/60) { drive.at(t); chaseCar(camera, drive);
    const now = [camera.position[0], camera.position[1], camera.position[2]+drive.s, camera.yaw, camera.pitch, camera.roll];
    const v = last.length ? now.map((x,k)=>(x-last[k])*60) : [];
    if (speed.length) v.forEach((x,k)=>{ const c=Math.abs(x-speed[k]); if(c>worst[k]) [worst[k],at[k]]=[c,t]; });
    [last,speed]=[now,v];
    low=Math.min(low,camera.position[1]-drive.land.height(camera.position[0],-camera.position[2])); water=Math.min(water,camera.position[1]-waterAt(camera.position[0],-camera.position[2])); }
  console.log(name, worst.map((w,k)=>w.toFixed(3)+'@'+at[k].toFixed(1)).join(' '), 'low', low.toFixed(2), 'water', water.toFixed(2));
}
