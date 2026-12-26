import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { bondFor } from '../src/drake/bonds';
import { idle, STEP } from '../src/sim/flight';
import { Ground } from '../src/sim/land';
import { Sortie } from '../src/sim/play';
import { headquarters, lake, outpost } from '../src/sim/posts';

const soil = new Int16Array(readFileSync('public/world/valley.bin').buffer);
const escort = { ...idle, follow: true };

function until(s: Sortie, condition: () => boolean, limit = 55) {
  for (let i = 0; i < limit / STEP && !condition() && !s.result; i++) s.tick(escort);
  assert.ok(condition(), s.result?.title ?? 'Missed ' + s.border!.phase);
}

test('two hails are needed to learn what happened at Athebyne', () => {
  const cues: string[] = [];
  const s = new Sortie('night', new Ground(soil), 6, 0, cue => cues.push(cue));
  const b = s.border!;
  assert.equal(s.f.index, 0);
  assert.deepEqual(b.riders.map(r => bondFor(r.index)[0].name), ['Sgaeyl', 'Deigh', 'Glane', 'Cuir', 'Chradh']);
  s.command('signal');
  assert.equal(b.answer, false);
  until(s, () => b.phase === 'lake');
  assert.ok(b.broken && cues.includes('call') && cues.includes('stop'));
  assert.equal(b.canCall, false);
  s.command('signal');
  assert.equal(b.answer, false);
  until(s, () => b.canCall);
  s.command('signal');
  assert.ok(b.answer);
  until(s, () => b.phase === 'outpost');
  assert.ok(!b.observed && !b.canCall);
  until(s, () => b.canCall);
  s.command('signal');
  assert.ok(b.observed && b.waiting && !b.isChoice);
  const post = { ...s.f };
  until(s, () => b.isChoice);
  assert.deepEqual(s.f, post);
  assert.equal(cues.slice(cues.indexOf('stop')).includes('call'), false);
  assert.equal(s.result, null);
});

test('saved decision keeps the fort in view until orders are chosen', () => {
  const land = new Ground(soil);
  const s = new Sortie('choice', land);
  for (let i = 0; i < 80 / STEP; i++) s.tick(escort);
  assert.ok(land.frontier && s.border!.isChoice && !s.result);
  assert.equal(land.top(lake.x, lake.z), lake.y);
  for (const fort of [outpost, headquarters]) {
    assert.equal(land.top(fort.x, fort.z), fort.y);
    assert.ok(land.top(fort.x + 33, fort.z + 26) > fort.y + 20);
  }
  new Sortie('lesson', land);
  assert.equal(land.frontier, false);
});

test('Eltuval requires clearing the pass and reaching headquarters in time', () => {
  const land = new Ground(soil);
  const early = new Sortie('eltuval', land);
  until(early, () => early.border!.phase === 'hq');
  assert.ok(!early.result);
  until(early, () => !!early.result);
  assert.equal(early.result?.won, true);
  assert.ok(early.time > 15 && early.time < 32);
  const late = new Sortie('eltuval', land);
  for (let i = 0; i < 68 / STEP; i++) late.tick({ ...idle, turn: 0.9, lift: 0.16 });
  assert.equal(late.result?.title, 'The horn sounded');
});
