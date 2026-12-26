import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { idle, STEP } from '../src/sim/flight';
import { distance, Ground } from '../src/sim/land';
import { Sortie } from '../src/sim/play';

const soil = new Int16Array(readFileSync('public/world/valley.bin').buffer);
const follow = { ...idle, follow: true };
const run = (seed = 1) => new Sortie('resson', new Ground(soil), 8, seed);

function until(s: Sortie, ready: () => boolean, seconds = 33) {
  for (let i = 0; i < seconds / STEP && !ready() && !s.result; i++) s.tick(follow);
  assert.ok(ready(), s.result?.title ?? s.battle!.callout);
}

function fly(s: Sortie, seconds: number, input = follow) {
  for (let i = 0; i < seconds / STEP; i++) s.tick(input);
}

test('pursuit reacts to a visible dragon and can be drawn away from people on the road', () => {
  const s = run(), other = run();
  assert.equal(s.f.index, 0);
  s.command('power');
  assert.equal(s.battle!.kills, 0);
  fly(s, 5.5);
  fly(other, 5.5);
  s.command('pass');
  const b = s.battle!;
  assert.equal(b.called, 3);
  s.command('pass');
  assert.equal(b.drawn, 3);
  fly(s, 8);
  fly(other, 8);
  assert.ok(b.wounds.reduce((a, x) => a + x) < other.battle!.wounds.reduce((a, x) => a + x));
  assert.ok(b.wyverns.some(w => distance(w, s.f) < 85 && w.lure > b.time));
});

test('dragonfire cannot kill a venin and the loss of two columns ends a sortie', () => {
  const s = run(), b = s.battle!;
  until(s, () => b.locked && distance(s.f, b.target) < 134);
  s.command('strike');
  assert.ok(b.cooldown > 0);
  assert.equal(b.kills, 0);
  assert.ok(b.ages.every(a => a < 0));
  until(s, () => !!s.result, 65);
  assert.equal(s.result!.title, 'The road fell');
  assert.equal(b.deaths, 2);
});

function firstPass(seed: number) {
  const s = run(seed), b = s.battle!;
  until(s, () => b.canCast);
  s.command('pass');
  s.command('power');
  assert.equal(b.kills, 1);
  assert.equal(b.lightning, 0);
  assert.ok(b.wyverns.every(w => (w.fall >= 0) === (w.owner === 0)));
  const y = b.firstDrop!.y;
  fly(s, 3.9);
  assert.ok(b.firstDrop!.y < y);
  assert.ok(b.canBlade);
  s.command('signal');
  assert.ok(b.ambush && !b.ambush.xaden);
  assert.equal(b.kills, 1);
  until(s, () => b.bondBroken > 2.3);
  assert.equal(b.kills, 2);
  until(s, () => b.canCast);
  s.command('power');
  assert.ok(b.stopped);
  return s;
}

test('a missed bolt restarts the charge and frozen time preserves the convoy and flight', () => {
  const s = firstPass(2), b = s.battle!;
  const state = () => [b.time, { ...s.f }, b.progress.slice(), b.wyverns.map(w => [w.x, w.y, w.z])];
  const still = state();
  fly(s, 4.2);
  assert.deepEqual(state(), still);
  s.command('strike');
  assert.ok(!b.stopped && b.charge > 0);
  assert.equal(b.kills, 2);
  until(s, () => b.canCast);
  s.command('power');
  fly(s, 7.1);
  assert.ok(!b.stopped && b.charge > 0 && b.kills === 2);
});

test('only a guided bolt and a separate alloy strike can clear the last pair, then survivors must escape', () => {
  for (const seed of [1, 1015568748, 1586005467]) {
    const s = firstPass(seed), b = s.battle!;
    fly(s, 0.72, { ...idle, turn: 1 });
    assert.ok(b.centered);
    s.command('strike');
    assert.equal(b.alive, 1);
    fly(s, 0.8);
    s.command('power');
    assert.equal(b.alive, 1);
    until(s, () => b.canBlade);
    s.command('signal');
    assert.equal(b.ambush?.xaden, true);
    until(s, () => !b.alive);
    assert.ok(b.wyverns.every(w => w.fall >= 0));
    assert.equal(s.result, null);
    until(s, () => !!s.result);
    assert.ok(s.result!.won && b.saved >= 2);
    assert.ok(b.progress.every(p => p < 0 || p === 1));
  }
});
