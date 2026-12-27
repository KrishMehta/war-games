import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { Air } from '../src/scene/air';
import { flightEffects } from '../src/scene/signets';
import { flight } from '../src/sim/flight';
import { Ground, translate } from '../src/sim/land';
import { Match, skills } from '../src/sim/match';

function match(i: number, seed = 13) {
  const m = new Match(flight(i), new Ground(new Int16Array(321 ** 2)), seed);
  m.time = 3;
  Object.assign(m.carrier, translate(m.f, 0, 35), { yaw: m.f.yaw });
  Object.assign(m.rivals[0], translate(m.f, 0, 52));
  return m;
}

function render(m: Match, reduced = false) {
  const air = new Air(new T.Scene(), new T.Texture(), []);
  flightEffects(m, air, m.carrier, reduced);
  const particles = air.motes.count + air.plume.count + air.chips.count;
  air.ribbons.draw(m.time);
  const mesh = air.ribbons.mesh;
  const count = mesh.visible ? mesh.geometry.drawRange.count : 0;
  if (count) {
    const g = mesh.geometry;
    const indices = g.index!.array.slice(0, count);
    assert.ok(indices.every(i => i < g.attributes.position.count));
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    assert.ok(g.attributes.along.array.every(Number.isFinite));
  }
  return { air, mesh, count, particles };
}

test('all powers acknowledge a successful cast and expired effects do not leak into later frames', () => {
  for (const [i, [name]] of skills.entries()) {
    const m = match(i);
    m.command('power');
    assert.ok(m.cast, name);
    const source = m.cast;
    m.time += 0.45;
    const { count, particles, mesh, air } = render(m);
    assert.ok(count + particles > 0, name);
    assert.ok(count < mesh.geometry.index!.count, name);
    air.ribbons.draw(m.time);
    assert.equal(mesh.visible, false);
    const reduced = render(m, true);
    if (count > 0) {
      const gain = mesh.geometry.attributes.state;
      assert.ok(Math.abs(reduced.mesh.geometry.attributes.state.getW(0)) < Math.abs(gain.getW(0)));
    }
    m.command('power');
    assert.equal(m.cast, source);
    m.time += 17;
    const after = render(m);
    assert.equal(after.count + after.particles, 0);
  }
});

test('failed actions produce no effect and Farsight leaves obscured guards unmarked', () => {
  const m = match(0);
  m.land.visible = () => false;
  m.command('power');
  m.command('strike');
  m.command('signal');
  assert.ok(!m.cast && !m.response);
  assert.equal(render(m).count, 0);
  const far = match(10);
  far.command('power');
  far.time += 3;
  const visible = render(far).count;
  assert.ok(visible > 0);
  far.rivals[0].visible = false;
  assert.ok(render(far).count < visible);
  far.land.visible = () => false;
  assert.equal(render(far).count, 0);
});

test('a mistaken relay and a correct one launch identical flares', () => {
  const send = (seed: number) => {
    const m = match(0, seed);
    m.mark = 0;
    assert.ok(!render(m).mesh.visible);
    m.command('signal');
    m.time += .46;
    return render(m);
  };
  const correct = send(9), decoy = send(10);
  assert.ok(correct.count > 0);
  for (const name of ['position', 'state', 'tint']) {
    assert.deepEqual(correct.mesh.geometry.attributes[name].array, decoy.mesh.geometry.attributes[name].array);
  }
});
