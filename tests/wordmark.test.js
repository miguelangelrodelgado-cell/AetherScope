import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutWordmark, SEQUENCE, CAP } from '../src/components/brand/wordmarkGeometry.js';

test('the wordmark spells AETHERSCOPE: alert as the first A, planet as the O', () => {
  const spelled = SEQUENCE.map(key => (key === 'ALERT' ? 'A' : key === 'PLANET' ? 'O' : key)).join('');
  assert.equal(spelled, 'AETHERSCOPE');
  const { items } = layoutWordmark();
  assert.equal(items[0].type, 'alert');
  assert.equal(items.filter(item => item.type === 'alert').length, 1);
  assert.equal(items.filter(item => item.type === 'planet').length, 1);
  assert.equal(items[8].type, 'planet');
});

test('wordmark glyphs are laid out left to right without overlapping', () => {
  const { items, width } = layoutWordmark();
  for (let i = 1; i < items.length; i += 1) {
    assert.ok(items[i].x >= items[i - 1].x + items[i - 1].width, `glyph ${i} overlaps the previous one`);
  }
  assert.ok(width > 0 && Number.isFinite(width));
  for (const item of items.filter(entry => entry.type === 'letter')) {
    assert.match(item.d, /^M/);
    assert.doesNotMatch(item.d, /NaN|undefined/);
  }
  const planet = items.find(item => item.type === 'planet');
  assert.equal(planet.cy, CAP / 2);
});
