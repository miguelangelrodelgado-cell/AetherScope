import test from 'node:test';
import assert from 'node:assert/strict';
import { readSessionValue, writeSessionValue, clearSessionValues } from '../src/hooks/sessionStore.js';

test('a section remembers its view settings after unmounting (same page session)', () => {
  clearSessionValues('predictions:');
  assert.equal(readSessionValue('predictions:thermal', 'off'), 'off');
  writeSessionValue('predictions:thermal', 'both');
  writeSessionValue('predictions:scenario', 'ssp585');
  writeSessionValue('predictions:year', 2090);
  // A new mount reads the stored values instead of the defaults.
  assert.equal(readSessionValue('predictions:thermal', 'off'), 'both');
  assert.equal(readSessionValue('predictions:scenario', 'ssp245'), 'ssp585');
  assert.equal(readSessionValue('predictions:year', 2050), 2090);
});

test('falsy values are remembered and lazy defaults are only used when nothing is stored', () => {
  clearSessionValues('predictions:');
  writeSessionValue('predictions:compute-other', false);
  assert.equal(readSessionValue('predictions:compute-other', true), false);
  let calls = 0;
  assert.equal(readSessionValue('predictions:stride', () => { calls += 1; return 40; }), 40);
  assert.equal(calls, 1);
  clearSessionValues('predictions:');
  assert.equal(readSessionValue('predictions:compute-other', true), true);
});
