import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Camera } from '../src/engine/camera/camera.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { entranceCamera } from '../src/game/chase/entrance.ts';
import { BEGIN } from '../src/game/chase/entrance-times.ts';
import type { BakedHead } from '../src/game/objects/baked-file.ts';
import { CATALOGUE } from '../src/game/objects/catalogue.ts';
import { makeChunk, THING_FLOATS } from '../src/game/world/chunk-job.ts';
import { staysNow } from '../src/game/world/worlds.ts';
import { CHUNK, heightAt, wayX } from '../src/game/world/land.ts';

const manifest = JSON.parse(readFileSync('.baked/manifest.json', 'utf8')) as Record<string, string>;
function read(id: string): { head: BakedHead; bytes: Buffer } {
  const file = gunzipSync(readFileSync(`.baked/${manifest[id]}`));
  const long = file.readUInt32LE(0);
  return { head: JSON.parse(file.subarray(4, 4 + long).toString()) as BakedHead, bytes: file.subarray(Math.ceil((long + 4) / 16) * 16) };
}

interface Form { high: number; reach: number; points: number[][] }
const forms = new Map<number, Form>();
/** The corners of the coarse level that lie as high as a camera can be. Each is a leaf, a twig or a piece of bark. */
function formOf(kind: number): Form {
  const known = forms.get(kind);
  if (known) return known;
  const { head, bytes } = read(CATALOGUE[kind].id);
  const points: number[][] = [];
  for (const { corners, part } of head.levels[Math.min(1, head.levels.length - 1)].parts) {
    const box = (k: number) => bytes.readFloatLE(part[0] + k * 4);
    for (let at = corners[0]; at < corners[0] + corners[1]; at += 16) {
      points.push([0, 1, 2].map((k) => box(20 + k) + (bytes.readUInt16LE(at + k * 2) / 65535) * box(25 + k)));
    }
  }
  const form = { high: head.max[1], reach: Math.max(...[head.min, head.max].flatMap(([x, , z]) => [Math.abs(x), Math.abs(z)])) * 1.42, points };
  forms.set(kind, form);
  return form;
}

/** Metres around the lens that stay free. */
const FREE = 0.7;

// In the entrance the lens creeps through the undergrowth with the lion.
test('the camera of the chase never goes through a plant or a stone, in two rounds of the worlds', () => {
  const bones = (id: string) => read(id).head.rig!.skeleton;
  const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height: heightAt });
  const camera = new Camera();
  const chunks = new Map<number, Float32Array>();
  const met = new Map<string, string>();
  for (let t = BEGIN + 1.4; t < 350; t += 0.05) {
    chase.at(t);
    chaseCar(camera, chase);
    entranceCamera(camera, chase);
    const [x, y, z] = camera.position;
    for (const number of [-1, 0, 1].map((k) => Math.floor(-z / CHUNK) + k)) {
      if (!chunks.has(number)) chunks.set(number, makeChunk({ chunk: number, stays: staysNow() }).things);
      const things = chunks.get(number)!;
      for (let i = 0; i < things.length; i += THING_FLOATS) {
        const [px, py, pz, size, turn] = things.subarray(i, i + 5);
        const [dx, dy, dz] = [(x - px) / size, (y - py) / size, (z + number * CHUNK - pz) / size];
        const kind = Math.floor(things[i + 7]);
        const { high, reach, points } = formOf(kind);
        const free = FREE / size;
        if (dy > high + free || Math.hypot(dx, dz) > reach + free) continue;
        const [lx, lz] = [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)];
        if (points.some(([a, b, c]) => (a - lx) ** 2 + (b - dy) ** 2 + (c - lz) ** 2 < free * free)) met.set(`${CATALOGUE[kind].id} ${number}/${i}`, t.toFixed(1));
      }
    }
  }
  assert.deepEqual([...met], []);
});
