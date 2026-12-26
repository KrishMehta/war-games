import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { advance, aim, flight, idle, STEP } from '../src/sim/flight';
import { distance, Ground, towers } from '../src/sim/land';
import { duration, Match } from '../src/sim/match';

const heights = new Int16Array(readFileSync('public/world/valley.bin').buffer);

function match(index = 0, seed = 1015568748) {
  return new Match(flight(index), new Ground(heights), seed);
}

function step(m: Match, follow = true) {
  assert.notEqual(advance(m.f, m.pilot({ ...idle, follow }), m.land), 'impact');
  m.tick(STEP);
}

function advanceTo(m: Match, t: number, follow = true) {
  while (m.time < t && !m.result) step(m, follow);
}

function signalWest(m: Match) {
  advanceTo(m, 4);
  m.command('target');
  advanceTo(m, 14);
  assert.equal(m.mark, 0);
  m.command('signal');
  while (m.focus >= 0) m.command('target');
}

test('a relay needs position, matching course, timing and a clear sightline', () => {
  const m = match();
  m.command('pass');
  assert.equal(m.holder, 0);
  advanceTo(m, 2.25);
  assert.ok(m.ready);
  const other = m.carrier;
  const y = other.y, yaw = other.yaw;
  other.y = m.f.y + 25;
  assert.ok(!m.ready);
  other.y = y;
  other.yaw = m.f.yaw + 1.36;
  assert.ok(!m.ready);
  other.yaw = yaw;
  m.land.obstacles.push({ x: (m.f.x + other.x) / 2, y: y + 100, z: (m.f.z + other.z) / 2, radius: 8, name: 'Block' });
  assert.ok(!m.ready);
  m.land.obstacles.pop();
  m.command('pass');
  m.command('pass');
  assert.equal(m.holder, -1);
  assert.ok(!m.ready);
  advanceTo(m, 5.2);
  assert.ok(m.ready);
  m.command('pass');
  assert.ok(m.holder >= 0);
  assert.equal(m.passes, 2);
});

test('all three opening watches look the same to the player regardless of the hidden egg', () => {
  const displays = [0, 1, 2].map(seed => {
    const m = match(0, seed);
    m.command('signal');
    assert.equal(m.signal, -1);
    assert.ok(!m.guardsBroke);
    assert.equal(m.eggCarrier, null);
    return m.markers().map(({ name, color, active }) => [name, color, active]);
  });
  assert.deepEqual(displays[0], displays[1]);
  assert.deepEqual(displays[0], displays[2]);
});

test('two visible defenders bank for the real watch and the strike squad changes orders only after a signal', () => {
  const m = match();
  advanceTo(m, 5);
  m.command('target');
  while (!m.guardsBroke && m.time < 16) step(m);
  const guards = m.rivals.filter(u => u.intent === 'defend');
  assert.equal(guards.length, 2);
  assert.ok(guards.every(u => aim(m.f, u) < 0.65 && m.land.visible(m.f, u)));
  assert.ok(m.strike.every(u => u.intent === 'sweep'));
  advanceTo(m, m.time + 0.4);
  assert.ok(guards[0].roll * guards[1].roll < 0);
  m.command('signal');
  step(m);
  assert.ok(m.strike.every(u => u.intent === 'raid'));
  assert.equal(m.eggCarrier, null);
  assert.equal(m.result, null);
});

test('an incorrect signal costs flight and search time and leaves the egg in place', () => {
  const m = match(0, 1);
  signalWest(m);
  const signalled = m.time;
  assert.equal(m.signal, 0);
  assert.ok(!m.guardsBroke);
  while (m.signal !== -1 && m.time < 45 && !m.result) step(m);
  assert.ok(m.intel.has(0));
  assert.equal(m.signal, -1);
  assert.ok(m.time > signalled + 3.6);
  assert.equal(m.eggCarrier, null);
  assert.ok(!m.result);
});

test('only the watch the defenders turned to is a confirmed signal', () => {
  const m = match();
  m.mark = 0;
  assert.equal(m.clue, false);
  m.guardsBroke = true;
  assert.ok(m.clue);
  m.mark = 1;
  m.feints[1] = true;
  assert.equal(m.clue, false);
  m.mark = 0;
  m.command('signal');
  assert.equal(m.clue, false);
});

test('a diversion draws hunters and a close intercept breaks an attack', () => {
  const m = match();
  advanceTo(m, 1);
  assert.equal(m.defense, 'draw');
  m.command('strike');
  assert.equal(m.defense, '');
  step(m);
  assert.ok(m.rivals.some(u => u.intent === 'bait'));
  const b = match();
  advanceTo(b, 2.25);
  b.command('pass');
  advanceTo(b, 5.1);
  assert.equal(b.defense, 'intercept');
  b.command('strike');
  assert.equal(b.defense, '');
  step(b);
  assert.equal(b.counters, 1);
  assert.ok(b.rivals.some(u => u.intent === 'break'));
  b.command('strike');
  assert.equal(b.counters, 1);
});

test('a last sighting is stale after a shadow veil or erasure', () => {
  for (const index of [6, 8]) {
    const m = match(index);
    advanceTo(m, 3);
    assert.ok(m.rivals.some(u => u.located));
    m.command('power');
    advanceTo(m, 3.5);
    assert.ok(m.hidden && m.rivals.every(u => !u.located && u.lastSeen < 0));
    assert.ok(m.power > 0);
  }
});

test('the flag falls if left unprotected and time expires independently', () => {
  const m = match();
  advanceTo(m, 52, false);
  assert.equal(m.result?.title, 'Flag captured');
  const protectedFlag = match();
  advanceTo(protectedFlag, m.time);
  assert.ok(!protectedFlag.result && protectedFlag.danger < m.danger);
  protectedFlag.time = duration - STEP / 2;
  step(protectedFlag);
  assert.equal(protectedFlag.result?.title, 'Time called');
});

test('all eleven pairs can recover the egg from each watch, with travel after pickup', () => {
  const tactics = new Set<number>();
  for (let index = 0; index < 11; index++) {
    for (const seed of [1015568748, 3823, 11111]) {
      const m = match(index, seed);
      const ids = new Set([index, ...m.units.map(u => u.index)]);
      assert.equal(ids.size, m.units.length + 1);
      tactics.add(m.tactic);
      let seen = 0, taken = 0;
      for (let i = 0; i < 75 / STEP && !m.result; i++) {
        if (i === 270 || i === 628) m.command('pass');
        if (i === 605) {
          m.command('strike');
          m.command('target');
        }
        if (m.feints[m.focus] && !m.guardsBroke) m.command('target');
        if (m.guardsBroke && m.signal < 0 && m.mark === m.focus && ++seen > 90) m.command('signal');
        if (m.signal >= 0) while (m.focus >= 0) m.command('target');
        if (m.hot && m.danger > 0.38 && !m.cooldown) m.command('strike');
        step(m);
        if (m.eggCarrier && !taken) {
          taken = m.time;
          assert.ok(!m.result);
          assert.ok(distance(m.eggCarrier, towers[m.signal]) < 89);
        }
      }
      const label = 'pair ' + index + ', tower ' + m.hiding;
      assert.equal(m.passes, 2, label);
      assert.equal(m.signal, m.hiding, label);
      assert.ok(taken && m.time >= taken + 3.5, label);
      assert.ok(m.result?.won && m.danger < 1, label);
    }
  }
  assert.ok(tactics.size >= 2);
});

test('Rhiannon can retrieve across a gap that no normal pass can bridge', () => {
  const m = match(1);
  advanceTo(m, 3);
  const c = m.carrier;
  Object.assign(c, { x: m.f.x + 83, y: m.f.y, z: m.f.z, yaw: m.f.yaw });
  assert.ok(m.retrieval && !m.ready);
  m.command('pass');
  assert.equal(m.holder, 0);
  m.command('power');
  assert.equal(m.holder, -1);
  assert.ok(m.power > 0 && !m.retrieval);
});

test('ice breaks a close grapple as well as slowing the rest of the pursuit', () => {
  const m = match(2);
  advanceTo(m, 8);
  const rival = m.rivals.find(u => u.role === 'hunter')!;
  Object.assign(rival, { x: m.carrier.x + 32, y: m.carrier.y, z: m.carrier.z });
  m.command('power');
  step(m);
  assert.ok(rival.staggered > m.time && rival.intent === 'break');
});
