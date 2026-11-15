import test from 'node:test';
import assert from 'node:assert/strict';
import { effectsFor, bandFor, circlePolygon, stepToward, regionColor } from '../src/science/simulationRules.js';

test('Simulación: bandas visuales por temperatura', () => {
  assert.equal(bandFor(-25).id, 'congelamiento');
  assert.equal(bandFor(-5).id, 'helada');
  assert.equal(bandFor(20).id, 'templado');
  assert.equal(bandFor(38).id, 'calor');
  assert.equal(bandFor(45).id, 'calor-extremo');
  assert.equal(bandFor(58).id, 'calor-hipotetico-letal');
});

test('Simulación: efectos según reglas documentadas', () => {
  assert.equal(effectsFor({ temperature: -30 }).frost, 1);
  assert.equal(effectsFor({ temperature: 10 }).frost, 0);
  assert.equal(effectsFor({ temperature: 55 }).heat, 1);
  assert.equal(effectsFor({ temperature: 30 }).heat, 0);
  assert.equal(effectsFor({ temperature: 10, precipitation: 25 }).rain, 0.5);
  assert.equal(effectsFor({ temperature: -5, precipitation: 50 }).snow, 1);
  assert.equal(effectsFor({ temperature: 25, humidity: 90 }).haze, 0);
  assert.ok(effectsFor({ temperature: 40, humidity: 90 }).haze > 0);
});

test('Simulación: color continuo y polígono geodésico cerrado', () => {
  assert.match(regionColor(-40), /^rgba\(230,245,255/);
  const poly = circlePolygon(4.6, -74.1, 500, 32);
  const ring = poly.coordinates[0];
  assert.equal(ring.length, 33);
  assert.deepEqual(ring[0].map(v => +v.toFixed(6)), ring[32].map(v => +v.toFixed(6)));
  const R = 6371, toRad = d => d * Math.PI / 180;
  const [lon, lat] = ring[8];
  const dist = 2 * R * Math.asin(Math.sqrt(Math.sin(toRad(lat - 4.6) / 2) ** 2 + Math.cos(toRad(4.6)) * Math.cos(toRad(lat)) * Math.sin(toRad(lon + 74.1) / 2) ** 2));
  assert.ok(Math.abs(dist - 500) < 1, `radio ${dist}`);
});

test('Simulación: rampa hacia el objetivo sin sobrepasarlo', () => {
  assert.equal(stepToward(10, 40, 1), 16);
  assert.equal(stepToward(38, 40, 1), 40);
  assert.equal(stepToward(10, -20, 0.5), 7);
});
