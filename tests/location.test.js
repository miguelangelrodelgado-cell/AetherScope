import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCoordinates } from '../src/services/coordinates.js';

test('Coordenadas: valores válidos, coma decimal y límites', () => {
  assert.deepEqual(validateCoordinates('4.60971', '-74.08175'), { lat: 4.60971, lng: -74.08175 });
  assert.deepEqual(validateCoordinates('4,60971', '-74,08175'), { lat: 4.60971, lng: -74.08175 });
  assert.deepEqual(validateCoordinates('-90', '180'), { lat: -90, lng: 180 });
  assert.deepEqual(validateCoordinates(' 90 ', '-180'), { lat: 90, lng: -180 });
});

test('Coordenadas: vacíos, texto, fuera de rango y formatos no decimales se rechazan', () => {
  assert.match(validateCoordinates('', '-74').error, /tanto la latitud como la longitud/);
  assert.match(validateCoordinates('4.6', '  ').error, /tanto/);
  for (const [lat, lng] of [['abc', '-74'], ['90.0001', '0'], ['-91', '0'], ['0', '180.5'], ['0', '-181'], ['0x10', '5'], ['1e1', '5'], ['4.6.1', '5'], ['4,6,1', '5']]) {
    assert.match(validateCoordinates(lat, lng).error, /Coordenadas inválidas/, `${lat}, ${lng}`);
  }
});
