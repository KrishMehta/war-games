import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { bondFor, flightOrder } from '../src/drake/bonds';
import { presets } from '../src/rider/pose';

test('all eleven original bonds, twelve distinct animals and matching portraits', () => {
  assert.equal(presets.length, 11);
  assert.equal(flightOrder.length, 12);
  const names = ['Tairn & Andarna', 'Feirge', 'Aotrom', 'Sliseag', 'Baide', 'Cath', 'Glane', 'Cuir', 'Sgaeyl', 'Chradh', 'Deigh'];
  for (const [i, person] of presets.entries()) {
    assert.equal(bondFor(i).map(d => d.name).join(' & '), names[i]);
    for (const lod of ['', '-low']) {
      const data = readFileSync('public/rider/head-' + i + lod + '.glb');
      assert.equal(data.toString('ascii', 0, 4), 'glTF');
      assert.equal(data.readUInt32LE(8), data.length);
      assert.ok(existsSync('public/rider/uniform-' + person.body + lod + '.glb'));
    }
    const stem = 'src/rider/portraits/' + person.name.split(' ')[0].toLowerCase();
    for (const end of ['.webp', '-small.webp']) assert.ok(existsSync(stem + end));
  }
});

test('crawler policy and immutable file names are restricted to this game', () => {
  const rules = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.equal(rules.headers[0].source, '/(.*)');
  assert.deepEqual(rules.headers[0].headers, [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }]);
  assert.equal(rules.headers.length, 2);
  const pattern = new RegExp('^' + rules.headers[1].source.replace(':file', '') + '$');
  assert.ok(pattern.test('/assets/war-games/build/engine-G3QJqdb7.mjs'));
  for (const path of ['/assets/war-games/build/core.mjs', '/assets/war-games/build/core-v1.mjs', '/', '/war-games']) {
    assert.ok(!pattern.test(path));
  }
});
