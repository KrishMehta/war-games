import assert from 'node:assert/strict';
import test from 'node:test';

import { Group, MeshBasicMaterial, MeshStandardMaterial, Vector4 } from 'three';

import { sculpt } from '../src/drake/anatomy';
import { dragons } from '../src/drake/bonds';
import { animate, soar } from '../src/drake/pose';
import { landing } from '../src/scene/field';
import type { Mount } from '../src/scene/flock';
import { footprints } from '../src/scene/landing-stone';

test('the paw shadows stay under the planted feet, separate on liftoff and clear after departure', () => {
  const art = {
    hide: new MeshStandardMaterial(), horn: new MeshStandardMaterial(),
    sail: new MeshStandardMaterial(), fire: new MeshBasicMaterial()
  };
  const contacts = Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0));
  const mass = new Vector4();
  for (const spec of [dragons.Tairn, dragons.Andarna, dragons.Feirge]) {
    const scale = spec.scale;
    const beast = sculpt(true, art, spec);
    const root = new Group();
    root.add(beast.group);
    root.position.copy(landing);
    root.position.y += 3.38 * scale;
    beast.group.scale.setScalar(scale);
    beast.group.position.y = -3.38 * scale;
    const mount = { root, beast, scale } as Mount;
    animate(beast, { ...soar(3, 1.8), fly: 0, impact: .58 });
    const offset = spec === dragons.Andarna ? 4 : 0;
    footprints(mount, landing, contacts, mass, offset);
    for (const [j, limb] of beast.limbs.entries()) {
      const foot = contacts[offset+j];
      assert.ok(Math.abs(foot.x - limb.foot[0]*scale) < .01);
      assert.ok(Math.abs(foot.y - limb.foot[2]*scale) < .01);
      assert.ok(foot.w > .95);
    }
    root.position.y += 3;
    footprints(mount, landing, contacts, mass, offset);
    assert.ok(contacts.every(p => p.w === 0));
    assert.ok(mass.w > 0 && mass.w < 1);
    root.position.x += 35;
    footprints(mount, landing, contacts, mass, offset);
    assert.equal(mass.w, 0);
  }
});
