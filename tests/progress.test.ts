import assert from 'node:assert/strict';
import test from 'node:test';

import { Journal, KEY } from '../src/progress';

test('the journal touches only war-games.v1, restores options and rejects malformed input', () => {
  const entries = new Map([['gauntlet.v1', 'untouched'], [KEY, 'broken']]);
  const storage = () => ({
    getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, s: string) => { entries.set(k, s); }
  });
  const first = new Journal(storage);
  first.data.rider = 10;
  first.data.settings.invert = true;
  first.data.checkpoint = 'choice';
  first.save();
  assert.deepEqual(new Journal(storage).data, first.data);
  assert.equal(entries.get('gauntlet.v1'), 'untouched');
  entries.set(KEY, '{"rider":99,"settings":{"master":-2,"music":null}}');
  const next = new Journal(storage);
  assert.equal(next.data.rider, 0);
  assert.equal(next.data.settings.master, 0);
  assert.equal(next.data.settings.music, 0.58);
});

test('storage denial leaves working in-memory progress', () => {
  const game = new Journal(() => { throw new Error('Denied'); });
  game.data.victory = true;
  game.save();
  assert.ok(game.data.victory && game.memory);
});
