import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGUE } from '../src/game/objects/catalogue.ts';
import { CHUNK } from '../src/game/world/land.ts';
import { ROUND, sharesAt } from '../src/game/world/worlds.ts';
import { EXHIBITS, GROUPS } from '../src/studio/exhibits.ts';
import { readSettings } from '../src/studio/read-settings.ts';
import { makeStage } from '../src/studio/stage.ts';

test('the studio shows each object of the game, in the light of one world only', () => {
  assert.deepEqual(EXHIBITS.map(({ id }) => id), CATALOGUE.map(({ id }) => id).filter((id) => !id.startsWith('land-')));
  for (const { id, group, world, s } of EXHIBITS) {
    assert.ok(GROUPS.includes(group), id);
    assert.ok(ROUND.includes(world), id);
    assert.equal(Math.max(...sharesAt(s)), 1, `${id} stands between two worlds`);
  }
});

test('no two objects of the studio are seen together, and only what has no bones stands on the stage', () => {
  const places = EXHIBITS.map(({ s }) => s).sort((a, b) => a - b);
  for (let k = 1; k < places.length; k++) assert.ok(places[k] - places[k - 1] > 400);
  for (const { s, order } of EXHIBITS) assert.equal(makeStage({ chunk: Math.floor(s / CHUNK) }).count, order.moves ? 0 : 1);
});

test('each object has settings, and its order in the game uses only those', async () => {
  for (const { id, order } of EXHIBITS) {
    const { params, presets, groups } = await readSettings({ object: order.object });
    assert.ok(presets[order.preset], id);
    for (const key of Object.keys(order.settings ?? {})) assert.ok(params[key], `${id}: ${key}`);
    const listed = groups.flatMap(([, keys]) => keys);
    assert.deepEqual([...listed].sort(), Object.keys(params).sort(), `${id}: each setting stands in one group`);
  }
});
