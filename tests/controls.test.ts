import assert from 'node:assert/strict';
import test from 'node:test';

import { response } from '../src/controls';

test('touch and controller can still reach the full dive and climb at any sensitivity', () => {
  for (const scale of [0.35, 0.5, 1, 1.35, 2]) {
    assert.equal(response(1, scale), 1);
    assert.equal(response(-1, scale), -1);
    let previous = -1;
    for (let i = -100; i <= 100; i++) {
      const value = response(i / 100, scale);
      assert.ok(Math.abs(value) <= 1 && value >= previous);
      previous = value;
    }
  }
  assert.ok(response(0.12, 0.35) < 0.06 && response(0.12, 2) > 0.2);
});
