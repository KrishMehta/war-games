import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { idle, STEP } from '../src/sim/flight';
import { Ground } from '../src/sim/land';
import { Sortie } from '../src/sim/play';

const land = new Ground(new Int16Array(readFileSync('public/world/valley.bin').buffer));

test('each saddle supports the real formation exchange without hostile pursuit', () => {
  for (let i = 0; i < 11; i++) {
    const s = new Sortie('formation', land, i);
    const m = s.match!;
    assert.ok(m.units.every(u => u.index !== i && (u.role === 'escort') === u.visible));
    s.command('pass');
    assert.equal(m.passes, 0);
    for (let k = 0; k < 14 / STEP && !s.result; k++) {
      s.tick({ ...idle, follow: true });
      if (m.ready && s.time > 2.2) s.command('pass');
    }
    assert.ok(s.result?.won && m.passes === 2 && m.holder >= 0 && !m.hot, 'saddle ' + i);
  }
});

test('all mounts can complete the dive and a late pull-out loses the drill', () => {
  for (let i = 0; i < 11; i++) {
    const s = new Sortie('dive', land, i);
    for (let k = 0; k < 12 / STEP && !s.result; k++) {
      s.tick({ ...idle, lift: s.dive!.pulling ? 1 : -1 });
    }
    assert.ok(s.result?.won, 'saddle ' + i);
    assert.ok(s.dive!.loss >= 72 && s.dive!.room > 0);
  }
  const late = new Sortie('dive', land);
  for (let k = 0; k < 10 / STEP; k++) late.tick({ ...idle, lift: -1 });
  assert.equal(late.result?.title, 'Below the line');
});

test('a free sortie can land and return to manual control', () => {
  const s = new Sortie('free', land, 0);
  const l = s.landing!;
  assert.ok(l.ready);
  s.command('land');
  for (let k = 0; k < 65 / STEP && !l.grounded; k++) s.tick({ ...idle, brake: true });
  assert.ok(l.grounded && s.f.grounded && !s.result, l.phase);
  s.command('land');
  for (let k = 0; k < 12 / STEP && l.active; k++) s.tick(idle);
  assert.ok(!l.active && !s.f.grounded && !s.result, l.phase);
});
