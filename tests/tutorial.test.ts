import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { aim, idle, STEP } from '../src/sim/flight';
import { Ground } from '../src/sim/land';
import { Sortie, type Mode } from '../src/sim/play';
import { Coach } from '../src/tutorial/coach';
import { courseIds, courseMode, courseRider, type Course } from '../src/tutorial/courses';

const heights = new Int16Array(readFileSync('public/world/valley.bin').buffer);
const look = { x: 0, y: 0 };
const sortie = (mode: Mode, seed = 1, index = 0) => new Sortie(mode, new Ground(heights), index, seed);

// A new player follows only the current instruction. Nobody reads a
// waypoint, a hidden target or a timer to choose the next button.
function fly(s: Sortie, course?: Course, learned: Course[] = [], stride = 4) {
  const badges: Course[] = [], tips: string[] = [];
  const coach = new Coach(s, course, true, learned, id => badges.push(id));
  const view = { ...look };
  for (let i = 0; i < 195 / STEP / stride && !s.result && !coach.finishLesson; i++) {
    const next = { ...idle };
    coach.update(next, view, false);
    const p = coach.current;
    if (p && tips.at(-1) !== p.id) tips.push(p.id);
    if (p?.id === 'relay') {
      const m = s.match!;
      assert.ok(m.guardsBroke && m.clue && m.mark === m.hiding && m.signal < 0);
      if (s.mode === 'match' && !learned.length || course === 'watch') {
        const visible = m.rivals.filter(u => u.role === 'guard' && aim(m.f, u) < 0.76 && m.land.visible(m.f, u));
        assert.equal(visible.length, 2, 'Both guards should be visible when asked to relay');
      }
    }
    if (p?.id === 'ability') {
      assert.ok(s.match!.powerReady);
      if (course === 'bond-1') assert.ok(!s.match!.ready, 'Demonstrate Retrieval beyond normal reach');
    }
    switch (p?.control) {
      case 'turn': case 'right': next.turn = 1; break;
      case 'left': next.turn = -1; break;
      case 'dive': next.lift = -1; break;
      case 'lift': next.lift = 1; break;
      case 'look': view.x = 0.46; break;
      case 'center': view.x = 0; assert.ok(coach.accepts('center')); break;
      case 'dash': case 'brake': case 'follow': next[p.control] = true; break;
      case 'none': case undefined: break;
      default:
        assert.ok(coach.accepts(p.control));
        s.command(p.control);
    }
    coach.update(next, view, false);
    if (coach.waiting) continue;
    for (let j = 0; j < stride && !s.result; j++) {
      coach.tick(next, STEP);
      s.tick(next);
    }
  }
  coach.update(idle, view, false);
  assert.ok(s.result?.won || coach.finishLesson, [s.mode, s.result?.title, tips.join(' ')].join(' '));
  return { badges, tips };
}

test('all skill and power replays teach their own objective and award only that lesson', () => {
  assert.equal(courseIds.length, 21);
  for (const id of courseIds) {
    const s = sortie(courseMode(id), 1, courseRider(id, 3));
    const { badges, tips } = fly(s, id);
    assert.deepEqual(badges, [id]);
    assert.ok(tips.length);
    if (id.startsWith('bond-')) assert.deepEqual(tips, ['position', 'ability', 'activated']);
    if (id === 'rescue') assert.deepEqual(tips, ['stop', 'under', 'catch', 'charge', 'release']);
    if (id === 'basics') assert.deepEqual(tips, ['bank', 'dive', 'climb', 'surge', 'brake', 'look', 'center']);
  }
});

test('the lesson waits for a visible turn and adapts to zero, one or two decoys', () => {
  for (const seed of [1015568748, 1, 2]) {
    const { tips, badges } = fly(sortie('match', seed));
    assert.equal(tips.filter(id => id === 'decoy').length, seed % 3);
    for (const step of ['take', 'return', 'draw', 'ability', 'witness', 'relay', 'reach', 'stop', 'catch',
      'release', 'intercept', 'egg']) assert.ok(tips.includes(step), step);
    assert.ok(tips.indexOf('witness') < tips.indexOf('relay'));
    assert.ok(tips.indexOf('release') < tips.indexOf('egg'));
    assert.deepEqual(badges.sort(), ['bond-0', 'defense', 'formation', 'rescue', 'watch']);
  }
});

test('each alternate mount survives the long search and a player can resume with partial training', () => {
  for (let i = 0; i < 11; i++) {
    const { tips } = fly(sortie('contest', 2, i), undefined, [], i % 2 ? 2 : 7);
    assert.ok(tips.includes('ability') && !tips.includes('stop'));
  }
  const { tips, badges } = fly(sortie('match'), undefined, ['formation', 'bond-0']);
  assert.ok(!tips.includes('take') && !tips.includes('ability'));
  assert.deepEqual(badges.sort(), ['defense', 'rescue', 'watch']);
});

test('wrong input, faint stick movement and a slow response cannot start the rescue countdown', () => {
  const s = sortie('rescue');
  const coach = new Coach(s, 'rescue', false, ['rescue'], () => assert.fail('No rescue yet'));
  const r = s.match!.rescue!;
  while (r.phase === 'attack' && s.time < 10) s.tick(idle);
  coach.update(idle, look, true);
  assert.equal(coach.current?.id, 'stop');
  assert.ok(coach.waiting && !coach.accepts('pass') && coach.accepts('power'));
  s.command('power');
  for (const [lift, turn] of [[0, 0], [1, 0], [-0.36, 0], [-1, 0.8]]) {
    coach.update({ ...idle, lift, turn }, look, true);
    assert.equal(coach.current?.id, 'under');
    assert.ok(coach.waiting);
    assert.ok(!coach.accepts('pass'));
  }
  coach.update({ ...idle, lift: -1 }, look, true);
  assert.ok(!coach.waiting);
  assert.equal(r.age, 0);
});

test('skipping a tip, hiding the guide and asking for it again do not advance the objective', () => {
  const s = sortie('match');
  const coach = new Coach(s, undefined, true, [], () => assert.fail('No handoff yet'));
  coach.update(idle, look, false);
  assert.ok(coach.waiting && !coach.accepts('target'));
  coach.skip();
  coach.update(idle, look, false);
  assert.ok(!coach.waiting && !coach.current && coach.accepts('target'));
  coach.toggle(true);
  coach.update({ ...idle, follow: true, lift: 0.06 }, look, false);
  assert.ok(coach.waiting);
  coach.update({ ...idle, follow: true }, look, false);
  assert.ok(!coach.waiting);
  coach.toggle(false);
  coach.update(idle, look, false);
  assert.ok(!coach.waiting && !coach.current);
  assert.equal(s.match?.passes, 0);
  assert.equal(s.match?.signal, -1);
});

test('first-time story guidance connects a practiced rescue to the flag and egg', () => {
  const s = sortie('match');
  const coach = new Coach(s, undefined, true, courseIds, () => assert.fail(), true);
  const m = s.match!;
  coach.update(idle, look, false);
  assert.equal(coach.current, undefined);
  m.restore(m.checkpoint());
  const r = m.rescue!;
  for (const [phase, expected] of [['approach', 'reach'], ['fall', undefined], ['ash', 'cover']] as const) {
    r.phase = phase;
    coach.update(idle, look, false);
    assert.equal(coach.current?.id, expected);
  }
});

test('a low terrain warning takes priority over a lesson then returns to the same objective', () => {
  const s = sortie('match');
  const coach = new Coach(s, undefined, true, [], () => assert.fail());
  s.f.warning = true;
  coach.update(idle, look, false);
  assert.ok(coach.waiting && coach.current?.control === 'lift');
  s.f.warning = false;
  coach.update(idle, look, false);
  assert.equal(coach.current?.id, 'join');
});

test('a player can change the target roof while the flight lesson waits for Follow', () => {
  const s = sortie('resson');
  const coach = new Coach(s, undefined, true, [], () => assert.fail());
  coach.update(idle, look, false);
  const roof = s.battle!.target;
  assert.ok(coach.waiting && coach.accepts('target') && !coach.accepts('power'));
  s.command('target');
  assert.notEqual(s.battle!.target, roof);
});
