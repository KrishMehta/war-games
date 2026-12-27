import assert from 'node:assert/strict';
import test from 'node:test';

import { Matrix4, Vector3 } from 'three';

import { Chase } from '../src/scene/chase';
import { cliffBirds } from '../src/scene/cliff-birds';
import { flight, idle } from '../src/sim/flight';
import { downstroke, Sortie, summit } from '../src/sim/play';
import type { Ground } from '../src/sim/land';

const clear = { top: () => -280 } as unknown as Ground;
const dt = 1 / 60;

test('the controls pick up the final flyby frame on desktop, compact and square screens', () => {
  const f = flight();
  Object.assign(f, { speed: 25, yaw: 1.13, pitch: -.06 });
  for (const [width, height] of [[1440, 900], [844, 390], [800, 800]]) {
    for (const reduced of [true, false]) {
      const lens = new Chase();
      lens.resize(width, height);
      lens.flyby(f, 10.68, reduced);
      const { camera } = lens;
      const origin = camera.position.clone(), q = camera.quaternion.clone(), fov = camera.fov;
      lens.chase(dt, f, clear, reduced, true);
      assert.ok(camera.position.distanceTo(origin) < .001);
      assert.ok(camera.quaternion.angleTo(q) < .00001);
      assert.equal(camera.fov, fov);
    }
  }
});

test('the rider stays below the sight when diving, climbing and turning with any mount', () => {
  const lens = new Chase();
  for (const aspect of [4 / 3, 1.6, 844 / 390]) {
    lens.resize(800 * aspect, 800);
    for (let rider = 0; rider < 11; rider++) {
      const f = flight(rider);
      for (const pitch of [-1.19, -.6, 0, .39, .79]) {
        Object.assign(f, { pitch, yaw: 2.63, roll: -.96, speed: 41 });
        lens.chase(dt, f, clear, false, true);
        const body = new Vector3().copy(f).project(lens.camera);
        assert.ok(body.y > -.39 && body.y < -.29 && Math.abs(body.x) < .06);
        assert.ok(lens.camera.position.distanceTo(f) > 23);
      }
    }
  }
});

test('the camera avoids a tower then returns gradually behind the rider', () => {
  const lens = new Chase(), f = flight(0, { x: 0, y: 100, z: 0 });
  lens.resize(1440, 900);
  const wall = { top: (_: number, z: number) => z > 19 && z < 24 ? 160 : -100 } as Ground;
  lens.chase(dt, f, clear, false, true);
  const full = lens.camera.position.z;
  lens.chase(dt, f, wall, false);
  const short = lens.camera.position.z;
  assert.ok(short < 19 && short > 11);
  lens.chase(dt, f, clear, false);
  assert.ok(lens.camera.position.z > short && lens.camera.position.z < short + 2);
  for (let i = 0; i < 96; i++) lens.chase(dt, f, clear, false);
  assert.ok(Math.abs(lens.camera.position.z - full) < .05);
});

test('reduced motion follows the entire launch without crossing the saddle or snapping at the turn', () => {
  for (const aspect of [1, 1.6, 844 / 390]) {
    const lens = new Chase(), run = new Sortie('lesson', clear);
    lens.resize(aspect * 900, 900);
    const { camera } = lens;
    while (run.time - summit < 5.59) run.tick(idle);
    lens.mount(run.f, run.time - summit, 1.12, true);
    const previous = camera.quaternion.clone();
    while (run.launching) {
      run.tick(idle);
      const { f } = run;
      lens.flyby(f, run.time - summit, true);
      const away = camera.position.clone().sub(f);
      const behind = away.z * Math.cos(f.yaw) - away.x * Math.sin(f.yaw);
      assert.ok(behind > 21 && away.y > 7, 'Camera clearance at ' + run.time);
      assert.ok(camera.quaternion.angleTo(previous) < 0.011, 'Rotation at ' + run.time);
      previous.copy(camera.quaternion);
    }
  }
});

test('the startled birds stay clear of both dragons and the lens and leave before control returns', () => {
  const { mesh, update } = cliffBirds();
  const lens = new Chase(), run = new Sortie('lesson', clear);
  const p = new Vector3(), m = new Matrix4();
  let seen = false;
  while (run.launching) {
    run.tick(idle);
    const t = run.time - summit;
    update(t - downstroke, run.launching);
    if (!mesh.visible) continue;
    seen = true;
    lens.flyby(run.f, t, false);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      if (m.getMaxScaleOnAxis() < .08) continue;
      p.setFromMatrixPosition(m);
      assert.ok(p.distanceTo(run.f) > 14 && p.distanceTo(run.companion) > 4);
      assert.ok(p.distanceTo(lens.camera.position) > 12);
    }
  }
  assert.ok(seen && !mesh.visible);
  update(.83, false);
  assert.equal(mesh.visible, false);
});
