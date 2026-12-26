import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { idle, STEP } from '../src/sim/flight';
import { Ground } from '../src/sim/land';
import { Sortie } from '../src/sim/play';
import { BattleLesson } from '../src/tutorial/battle';
import { holding } from '../src/tutorial/prompt';

const soil = new Int16Array(readFileSync('public/world/valley.bin').buffer);
type Route = { switches?: number; skip?: string[]; retry?: boolean };

// Use only the requested input, releasing Follow between instructions.
// Four simulation steps per frame give the learner a 30 Hz display.
function defend(seed: number, { switches = 0, skip = [], retry = false }: Route = {}) {
  const s = new Sortie('resson', new Ground(soil), 0, seed);
  const b = s.battle!, lesson = new BattleLesson(), skipped = new Set<string>();
  const seen = new Set<string>(), actions: string[] = [];
  let miss = retry, drift = retry;
  for (let i = 0; i < switches; i++) s.command('target');
  for (let frame = 0; frame < 90 / (4 * STEP) && !s.result; frame++) {
    const tip = lesson.step(b, skipped);
    if (!b.acceptsCommands || b.stopped) assert.ok(!b.canDraw && !b.canHit);
    if (tip && skip.includes(tip.id)) {
      assert.ok(!skipped.has(tip.id));
      skipped.add(tip.id);
      continue;
    }
    if (tip && !seen.has(tip.id)) {
      assert.deepEqual(lesson.step(b, skipped), tip);
      seen.add(tip.id);
    }
    if (b.stopped && miss) {
      s.command('strike');
      assert.equal(b.charge, 3);
      assert.equal(b.alive, 2);
      miss = false;
      continue;
    }
    if (b.stopped && drift) {
      for (let i = 0; i < 1 / STEP; i++) s.tick({ ...idle, turn: 1, lift: -1 });
      assert.ok(!b.centered && b.arc.x > 0 && b.arc.y > 0);
      drift = false;
      continue;
    }
    const pilot = { ...idle };
    const control = tip?.control;
    switch (control) {
      case 'follow': pilot.follow = true; break;
      case 'right': pilot.turn = 1; break;
      case 'left': pilot.turn = -1; break;
      case 'lift': pilot.lift = 1; break;
      case 'dive': pilot.lift = -1; break;
      case 'power': case 'strike': case 'pass': case 'signal': {
        assert.ok(b.acceptsCommands);
        const aiming = b.stopped;
        if (control === 'power') assert.ok(b.canCast);
        if (control === 'signal') assert.ok(b.canBlade);
        if (control === 'pass') assert.ok(b.canDraw);
        if (control === 'strike') assert.ok(aiming ? b.centered : b.canHit);
        s.command(control);
        actions.push(tip!.id);
        if (control === 'signal') assert.equal(b.ambush?.xaden, b.alive === 1);
        if (control === 'pass') assert.ok(b.called > 0);
        if (control === 'strike' && !aiming) assert.ok(b.wyverns.some(w => w.scatter > b.time + 6));
        continue;
      }
      case 'none': case undefined: break;
      default: assert.fail('Unexpected Resson instruction ' + control);
    }
    if (tip?.wait) assert.ok(holding(tip.control, pilot, { x: 0, y: 0 }));
    for (let i = 0; i < 4; i++) s.tick(pilot);
  }
  assert.ok(s.result?.won, s.result?.title ?? actions.join(', '));
  assert.equal(skipped.size, skip.length);
  assert.ok(b.saved >= 2 && b.kills === 4 && b.wyverns.every(w => w.fall >= 0));
  return { b, seen, actions };
}

test('guided defense protects every column from each starting roof across seeds', () => {
  for (const [switches, seed] of [1, 1015568748, 1586005467, 987654321].entries()) {
    const { b, seen, actions } = defend(seed, { switches });
    assert.equal(b.saved, 3);
    assert.deepEqual(actions, ['first-bolt', 'flier-blade', 'draw-wyverns', 'scatter-wyverns',
      'call-andarna', 'release-fork', 'signal-xaden']);
    assert.ok(seen.has('approach-resson') && seen.has('guide-fork') && seen.has('escort-road'));
  }
});

test('the defense adapts to skipped attacks and pursuit drills', () => {
  const blade = defend(1, { skip: ['first-bolt'] });
  assert.deepEqual(blade.actions.slice(0, 2), ['flier-blade', 'second-bolt']);
  const bolts = defend(2, { skip: ['flier-blade'] });
  assert.ok(bolts.seen.has('first-bolt') && bolts.seen.has('second-bolt'));
  const direct = defend(3, { skip: ['draw-wyverns', 'scatter-wyverns'] });
  assert.equal(direct.b.drawn, 0);
});

test('a missed bolt can be recharged and a diagonal overshoot corrected without losing the road', () => {
  const { actions, seen } = defend(1015568748, { retry: true });
  assert.equal(actions.filter(id => id === 'call-andarna').length, 2);
  assert.ok(seen.has('recharge-bolt'));
});
