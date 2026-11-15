import test from 'node:test';
import assert from 'node:assert/strict';
import { THERMAL_SCALES, ABSOLUTE_STOPS, ANOMALY_STOPS, thermalColor, anomalyScale, cellPolygon, referenceMeanByCell, buildThermalCells } from '../src/science/thermalField.js';

test('Capa térmica: rampa absoluta de azul oscuro a rojo, con extremos saturados', () => {
  const scale = THERMAL_SCALES.txm;
  assert.equal(thermalColor(scale.min, scale, ABSOLUTE_STOPS, 1), 'rgba(29,63,138,1)');
  assert.equal(thermalColor(scale.max, scale, ABSOLUTE_STOPS, 1), 'rgba(215,48,31,1)');
  assert.equal(thermalColor(-60, scale, ABSOLUTE_STOPS, 1), 'rgba(29,63,138,1)');
  assert.equal(thermalColor(99, scale, ABSOLUTE_STOPS, 1), 'rgba(215,48,31,1)');
  // Intermediate stops: light blue → yellow → orange at 30 %, 60 %, 80 % of the scale.
  const at = f => thermalColor(scale.min + f * (scale.max - scale.min), scale, ABSOLUTE_STOPS, 1);
  assert.equal(at(0.3), 'rgba(90,169,230,1)');
  assert.equal(at(0.6), 'rgba(245,213,71,1)');
  assert.equal(at(0.8), 'rgba(242,140,40,1)');
  // Warmer values are never bluer.
  const blues = [-20, -5, 5, 15, 25, 32, 38].map(v => Number(thermalColor(v, scale, ABSOLUTE_STOPS, 1).match(/\d+/g)[2]));
  assert.ok(blues.slice(2).every((b, i) => b <= blues.slice(2)[Math.max(0, i - 1)]));
});

test('Capa térmica: la anomalía usa una escala simétrica centrada en 0', () => {
  const scale = anomalyScale([0.4, 1.2, 2.7, -0.3, NaN]);
  assert.equal(scale.min, -scale.max);
  assert.equal(scale.max, 3);
  assert.ok(scale.ticks.includes(0));
  assert.equal(thermalColor(0, scale, ANOMALY_STOPS, 1), 'rgba(244,244,240,1)');
  assert.equal(anomalyScale([]).max, 1);
});

test('Capa térmica: celdas del tamaño del muestreo, recortadas al globo', () => {
  const box = cellPolygon(85.125, 175.125, 10);
  const [ring] = box.coordinates;
  assert.equal(ring.length, 5);
  assert.deepEqual(ring[0], ring[4]);
  assert.ok(ring.every(([lon, lat]) => lon <= 180 && lat <= 89.9));
  const normal = cellPolygon(5.125, 25.125, 10).coordinates[0];
  assert.deepEqual(normal[0], [20.125, 0.125]);
  assert.deepEqual(normal[2], [30.125, 10.125]);
});

test('Capa térmica: la referencia por celda aplica las mismas reglas que la evaluación', () => {
  const fields = new Map();
  for (let year = 1981; year <= 2010; year += 1) {
    fields.set(year, [
      { lat: 5.125, lon: 25.125, txm: 30 + (year % 2), days: 365 },
      { lat: 15.125, lon: 25.125, txm: 20, days: year <= 2000 ? 365 : 200 } // only 20 valid years
    ]);
  }
  const means = referenceMeanByCell(fields, 'txm');
  assert.equal(means.get('5.125,25.125'), 30.5);
  assert.equal(means.has('15.125,25.125'), false);
});

test('Capa térmica: sin valor no hay color ni celda (no se rellena)', () => {
  const { cells, stats } = buildThermalCells([
    { lat: 5.125, lon: 25.125, value: 31.2 },
    { lat: 15.125, lon: 25.125, value: NaN },
    { lat: 25.125, lon: 25.125, value: 45 }
  ], { kind: 'absolute', scale: THERMAL_SCALES.txm, spacing: 10 });
  assert.equal(cells.length, 2);
  assert.equal(stats.skipped, 1);
  assert.equal(stats.outside, 1);
  assert.equal(stats.max, 45);
  assert.equal(cells[0].value, 31.2);
});
