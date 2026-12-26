// Where the hunter and the gazelle are in the picture, through minutes of the chase: 0 is the middle, 1 the edge. Counts the moments in which one of them is not clearly seen.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Camera } from '../src/engine/camera/camera.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { BEGIN } from '../src/game/chase/entrance-times.ts';
import { entranceCamera } from '../src/game/chase/entrance.ts';
import { heightAt } from '../src/game/world/land.ts';
import { wayX } from '../src/game/world/way.ts';
const names = JSON.parse(fs.readFileSync(new URL('../.baked/manifest.json', import.meta.url), 'utf8'));
const bones = (id: string) => { const b = zlib.gunzipSync(fs.readFileSync(new URL(`../.baked/${names[id]}`, import.meta.url))); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height: heightAt });
const camera = new Camera();
const ASPECT = 16 / 9;
const seen = (x: number, y: number, s: number) => {
  const d = [x - camera.position[0], y - camera.position[1], -s - camera.position[2]];
  const [sy, cy, sp, cp] = [Math.sin(camera.yaw), Math.cos(camera.yaw), Math.sin(camera.pitch), Math.cos(camera.pitch)];
  const right = d[0] * cy - d[2] * sy;
  const flat = -d[0] * sy - d[2] * cy;
  const ahead = flat * cp + d[1] * sp;
  const up = d[1] * cp - flat * sp;
  const t = Math.tan(camera.fov / 2);
  return { x: right / ahead / t / ASPECT, y: up / ahead / t, tall: 1 / ahead / t };
};
const all = { bad: 0, count: 0, lionX: 0, lionLow: 0, gazX: 0, gazY: 0, middle: 0, hidden: 0 };
const list: string[] = [];
for (let t = BEGIN + 2; t < 600; t += 0.1) {
  chase.at(t); chaseCar(camera, chase); entranceCamera(camera, chase);
  const h = chase.hunter.run; const g = chase.gazelle;
  const paws = seen(h.x, h.y, h.s - 1.4); const back = seen(h.x, h.y + 0.9, h.s); const gaz = seen(g.x, g.y + 0.8, g.s);
  const middleX = (back.x + gaz.x) / 2;
  const middleY = (paws.y + gaz.y) / 2;
  // The gazelle is hidden when it stands behind the back of the lion.
  const isHidden = Math.abs(gaz.x - back.x) < 0.045 && gaz.y - back.y < 0.12;
  const isBad = Math.abs(back.x) > 0.5 || Math.abs(gaz.x) > 0.5 || paws.y < -0.85 || gaz.y > 0.7 || Math.abs(middleX) > 0.3 || Math.abs(middleY) > 0.45 || isHidden;
  all.count++; if (isBad) all.bad++; if (isHidden) all.hidden++;
  all.lionX = Math.max(all.lionX, Math.abs(back.x)); all.lionLow = Math.min(all.lionLow, paws.y); all.gazX = Math.max(all.gazX, Math.abs(gaz.x)); all.gazY = Math.max(all.gazY, Math.abs(gaz.y)); all.middle = Math.max(all.middle, Math.abs(middleY));
  if (Math.round(t * 10) % 40 === 0 || (isBad && Math.round(t * 10) % 10 === 0)) list.push(`${t.toFixed(0).padStart(4)} lion ${back.x.toFixed(2)} paws ${paws.y.toFixed(2)} | gazelle ${gaz.x.toFixed(2)} ${gaz.y.toFixed(2)} | tall ${gaz.tall.toFixed(2)}${isBad ? ' BAD' : ''}`);
}
console.log(list.filter((l) => l.includes('BAD')).slice(0, 25).join('\n'));
console.log(`not clear in ${((all.bad / all.count) * 100).toFixed(1)} %, gazelle behind the lion ${((all.hidden / all.count) * 100).toFixed(1)} %, most aside: lion ${all.lionX.toFixed(2)}, gazelle ${all.gazX.toFixed(2)}; lowest paws ${all.lionLow.toFixed(2)}, middle up to ${all.middle.toFixed(2)} from the middle`);
