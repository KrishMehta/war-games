import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { valleyLight } from '../src/world/shade';

test('valley shadows stay attached to the live light and release old depth maps on quality changes', () => {
  const { shade, uniforms } = valleyLight();
  const sun = new T.DirectionalLight();
  const p = new T.Vector3(129, -261, -643);
  const ray = new T.Vector3(.76, .233, -.54).normalize();
  sun.castShadow = true;
  sun.position.copy(p).addScaledVector(ray, 56);
  sun.target.position.copy(p);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();

  // The first and resize frames can run before the renderer has a depth map.
  shade(p, sun, true);
  assert.equal(uniforms.caster.value.w, 0);
  for (const width of [30, 22]) {
    const target = new T.WebGLRenderTarget(16, 16);
    target.depthTexture = new T.DepthTexture(16, 16);
    target.depthTexture.compareFunction = T.LessEqualCompare;
    sun.shadow.map = target;
    const camera = sun.shadow.camera;
    Object.assign(camera, { left: -width / 2, right: width / 2, near: .5, far: 115 });
    camera.updateProjectionMatrix();
    shade(p, sun, true);
    assert.equal(uniforms.silhouette.value, target.depthTexture);
    assert.equal(uniforms.caster.value.w, 1 / width);

    // Three updates this matrix during the shadow pass, after the game tick.
    sun.shadow.updateMatrices(sun);
    const uv = p.clone().applyMatrix4(uniforms.projection.value);
    const ground = p.clone().addScaledVector(ray, -108).applyMatrix4(uniforms.projection.value);
    assert.ok(uv.z < 1 && ground.z > 1);
    assert.ok(Math.abs(uv.x - ground.x) < 1e-6 && Math.abs(uv.y - ground.y) < 1e-6);

    shade(p, sun, false);
    assert.equal(uniforms.caster.value.w, 0);
    assert.equal(uniforms.silhouette.value, null);
    target.dispose();
    sun.shadow.map = null;
    shade(p, sun, true);
    assert.equal(uniforms.silhouette.value, null);
  }
});
