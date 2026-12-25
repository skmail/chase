import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickOwnSession } from '../src/dev/agent-bridge/api.ts';
import type { Session } from '../src/dev/agent-bridge/types.ts';

const session = (id: string, sameProject: boolean, busy = false): Session => ({ id, agent: 'claude', name: id, busy, sameProject });

test('Keep never goes to an agent of another project', () => {
  assert.equal(pickOwnSession([session('other', false)], null), undefined);
  assert.equal(pickOwnSession([session('other', false)], 'other'), undefined);
  assert.equal(pickOwnSession([session('other', false), session('mine', true, true)], null)?.id, 'mine');
});

test('Keep goes to the session that the user chose in the panel', () => {
  assert.equal(pickOwnSession([session('first', true), session('chosen', true)], 'chosen')?.id, 'chosen');
});
