import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Ground, towers } from '../src/sim/land';
const g = new Ground(new Int16Array(readFileSync('public/world/valley.bin').buffer));
test('terrain rejoins the sampled valley on its complete perimeter', () => {
  for (let j = -319; j <= 237; j += 0.5) for (const i of [-310, 99.99]) assert.equal(g.terrain(i, j), g.base(i, j));
  for (let i = -310; i < 100; i += 0.5) for (const j of [-319, 237]) assert.equal(g.terrain(i, j), g.base(i, j));
  for (const { x, z } of towers) assert.equal(g.terrain(x, z), g.base(x, z));
});
test('the field is supported at the summit and the precipice is steep below it', () => {
  assert.equal(g.terrain(-24.75, -48.59), 51.1);
  assert(g.terrain(-11, -48.59) > 50);
  assert(g.terrain(0, -48.59) < -45);
  assert(g.terrain(-140, -90) > 100);
});
test('the ridge occludes the course but never follows the player to the frontier', () => {
  const a = { x: -254, y: 78, z: -38 },
    b = { x: 50, y: 78, z: -40 };
  assert(!g.visible(a, b));
  g.frontier = true;
  assert(g.visible(a, b));
  for (let i = -310; i <= 100; i += 10)
    for (let j = -319; j <= 237; j += 10) assert.equal(g.terrain(i, j), g.base(i, j));
});
