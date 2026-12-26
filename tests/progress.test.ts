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

test('older saves gain tutorials without losing their place and only known lessons are stored once', () => {
  let record = '{"rider":8,"checkpoint":"choice","victory":true,"settings":{"music":0.32}}';
  const read = () => new Journal(() => ({
    getItem: () => record,
    setItem: (_key: string, data: string) => { record = data; }
  }));
  const first = read();
  assert.ok(first.data.settings.tutorials);
  assert.deepEqual(first.data.learned, []);
  first.data.settings.tutorials = false;
  first.learn('watch');
  first.learn('watch');
  first.learn('bond-8');
  assert.deepEqual(first.data.learned, ['watch', 'bond-8']);
  record = JSON.stringify({ ...JSON.parse(record), learned: ['unknown', 'bond-11', 'bond-8', 'watch', 'watch'] });
  const next = read();
  assert.deepEqual(next.data, first.data);
  assert.ok(next.data.victory && next.data.rider === 8 && next.data.checkpoint === 'choice');
  assert.equal(next.data.settings.music, 0.32);
  assert.ok(!next.data.settings.tutorials);
});

test('storage denial leaves working in-memory progress', () => {
  const game = new Journal(() => { throw new Error('Denied'); });
  game.data.victory = true;
  game.learn('watch');
  assert.ok(game.data.victory && game.memory);
  assert.deepEqual(game.data.learned, ['watch']);
});
