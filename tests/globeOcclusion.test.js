import test from 'node:test';
import assert from 'node:assert/strict';
import { horizonFade } from '../src/components/globeOcclusion.js';

// globe.gl scene convention (polar2Cartesian).
const R = 100;
const cart = (lat, lng, alt = 0) => {
  const r = R * (1 + alt), phi = ((90 - lat) * Math.PI) / 180, theta = ((90 - lng) * Math.PI) / 180;
  return { x: r * Math.sin(phi) * Math.cos(theta), y: r * Math.cos(phi), z: r * Math.sin(phi) * Math.sin(theta) };
};

test('Oclusión: mirando Sudamérica, Europa y Asia quedan detrás del planeta', () => {
  const camera = cart(-15, -60, 2.5);
  assert.equal(horizonFade(cart(-15, -60), camera, R), 1, 'centro de la vista visible');
  assert.equal(horizonFade(cart(-34.6, -58.4), camera, R), 1, 'Buenos Aires visible');
  assert.equal(horizonFade(cart(48.9, 2.35), camera, R), 0, 'París oculta');
  assert.equal(horizonFade(cart(39.9, 116.4), camera, R), 0, 'Pekín oculta');
});

test('Oclusión: al girar hacia Europa o Asia, sus puntos aparecen', () => {
  assert.equal(horizonFade(cart(48.9, 2.35), cart(50, 10, 2.5), R), 1);
  assert.equal(horizonFade(cart(39.9, 116.4), cart(35, 100, 2.5), R), 1);
});

test('Oclusión: el horizonte depende de la distancia de la cámara (zoom)', () => {
  // A point 60° from the view centre: visible from far (horizon at ~73.4°), hidden when close (horizon at ~51°).
  const point = cart(0, 60);
  assert.equal(horizonFade(point, cart(0, 0, 2.5), R), 1);
  assert.equal(horizonFade(point, cart(0, 0, 0.6), R), 0);
});

test('Oclusión: transición suave junto al borde y nunca fuera de 0–1', () => {
  const camera = cart(0, 0, 2.5); // horizon at acos(1/3.5) ≈ 73.4°
  const near = horizonFade(cart(0, 72.5), camera, R);
  assert.ok(near > 0 && near < 1, `cerca del borde: ${near}`);
  for (let lng = -180; lng <= 180; lng += 15) {
    const value = horizonFade(cart(10, lng), camera, R);
    assert.ok(value >= 0 && value <= 1);
  }
  assert.equal(horizonFade(cart(0, 0), { x: 0, y: 0, z: 0 }, R), 1, 'cámara degenerada: no oculta nada');
});
