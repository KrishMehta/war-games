import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { Journal } from '../src/progress';
import { idle, STEP, type Pilot } from '../src/sim/flight';
import { distance, Ground } from '../src/sim/land';
import { Sortie } from '../src/sim/play';
import { holdTime, spire } from '../src/sim/rescue';

const soil = new Int16Array(readFileSync('public/world/valley.bin').buffer);
const escort = { ...idle, follow: true };

function fly(s: Sortie, seconds: number, input = idle) {
  for (let i = 0; i < seconds / STEP && !s.result; i++) s.tick(input);
}

function until(s: Sortie, done: () => boolean, input: Pilot = escort, seconds = 45) {
  for (let i = 0; i < seconds / STEP && !s.result; i++) {
    if (done()) return;
    s.tick(input);
  }
  assert.ok(done(), s.result?.title ?? 'missed ' + s.match?.rescue?.phase);
}

function drill() {
  const s = new Sortie('rescue', new Ground(soil));
  until(s, () => s.match!.rescue!.phase === 'fall');
  return s;
}

function story(seed = 1015568748) {
  const s = new Sortie('match', new Ground(soil), 6, seed);
  assert.equal(s.f.index, 0);
  const m = s.match!;
  fly(s, 2.25, escort);
  s.command('pass');
  fly(s, 2.8, escort);
  s.command('strike');
  s.command('target');
  fly(s, 0.18, escort);
  s.command('pass');
  while (!m.guardsBroke && !s.result) {
    if (m.feints[m.focus]) s.command('target');
    s.tick(escort);
  }
  fly(s, 0.75, escort);
  s.command('signal');
  while (m.focus >= 0) s.command('target');
  until(s, () => m.rescue?.phase === 'attack');
  return s;
}

test('the fall continues without Andarna and time resumes if the player never dives', () => {
  const s = drill();
  s.command('pass');
  s.command('strike');
  fly(s, 5);
  assert.equal(s.result?.title, 'Liam fell');
  const other = drill();
  other.command('power');
  other.command('pass');
  fly(other, holdTime + 0.3);
  assert.equal(other.result?.title, 'Liam fell');
  assert.equal(other.match?.rescue?.impact, -1);
});

test('both manual and assisted dives can reach a rider stopped early or late in the fall', () => {
  for (const delay of [0.3, 1.4, 2.8, 3.9]) for (const follow of [false, true]) {
    const s = drill();
    fly(s, delay);
    s.command('power');
    const r = s.match!.rescue!;
    const frozen = JSON.stringify([r.target, s.clock, s.match!.units, s.match!.time, s.companion]);
    s.command('pass');
    fly(s, 0.34);
    assert.ok(!r.riding);
    until(s, () => r.close, { ...idle, follow, lift: -1 });
    assert.equal(JSON.stringify([r.target, s.clock, s.match!.units, s.match!.time, s.companion]), frozen);
    assert.ok(r.beneath > 0 && r.distance < 17);
    s.command('pass');
    assert.ok(r.riding && !s.result);
    fly(s, 3);
    assert.ok(s.result?.won);
  }
});

test('a story checkpoint resumes the attack with the correct carrier, location, seed and pressure', () => {
  const before = story();
  const saved = before.match!.checkpoint();
  const journal = new Journal(() => ({ getItem: () => JSON.stringify({ checkpoint: 'rescue', rescue: saved }), setItem() {} }));
  const restored = new Sortie('match', new Ground(soil), 0, saved.seed);
  restored.match!.restore(journal.data.rescue!);
  assert.deepEqual(restored.match!.checkpoint(), saved);
  assert.equal(restored.match!.rescue?.phase, 'attack');
  const corrupt = { ...saved, wing: [[1, 2, 3]] };
  const recovered = new Journal(() => ({ getItem: () => JSON.stringify({ checkpoint: 'rescue', rescue: corrupt }), setItem() {} }));
  assert.equal(recovered.data.checkpoint, 'match');
  assert.equal(recovered.data.rescue, undefined);
});

test('the catch, charge, collapse, pickup and return are distinct, with independent tower collision', () => {
  for (const seed of [1015568748, 3823, 11111]) {
    const s = story(seed);
    const m = s.match!, r = m.rescue!;
    until(s, () => r.phase === 'fall');
    fly(s, 1.4);
    s.command('power');
    until(s, () => r.close, { ...escort, lift: -1 });
    s.command('pass');
    until(s, () => r.phase === 'channel');
    s.command('strike');
    assert.ok(!r.ready && r.impact < 0 && m.egg === -1);
    until(s, () => r.ready);
    s.command('strike');
    assert.ok(!s.result && m.egg === -1);
    until(s, () => r.safe);
    assert.ok(!s.result && !m.eggCarrier);
    assert.equal(s.land.top(spire.x, spire.z), spire.y - 22);
    until(s, () => !!m.eggCarrier);
    assert.ok(!s.result);
    until(s, () => !!s.result);
    assert.ok(s.result?.won);
    assert.ok(distance(m.eggCarrier!, m.carrier) <= 110);
    new Sortie('match', s.land);
    assert.equal(s.land.top(spire.x, spire.z), spire.y);
  }
});

test('late and exposed attacks cannot trap Retry or Continue in a losing endgame', () => {
  const point = story().match!.checkpoint();
  let store = '';
  const disk = () => ({ getItem: () => store, setItem: (_: string, raw: string) => { store = raw; } });
  const journal = new Journal(disk);
  journal.restartMatch();
  for (const unsafe of [{ ...point, time: 178.94 }, { ...point, danger: 0.901 }]) {
    journal.saveRescue(unsafe);
    assert.equal(new Journal(disk).data.checkpoint, 'match');
    store = JSON.stringify({ checkpoint: 'rescue', rescue: unsafe });
    assert.equal(new Journal(disk).data.checkpoint, 'match');
  }
  journal.saveRescue(point);
  journal.data.seed = 90311;
  journal.save();
  const read = new Journal(disk);
  assert.equal(read.data.storySeed, point.seed);
  read.restartMatch();
  assert.equal(new Journal(disk).data.rescue, undefined);
  assert.equal(new Journal(disk).data.storySeed, point.seed);
});
