import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/en.js';
import {
  BAND_FACTORS, BAND_GEOMETRIES, CURRENT_WARMING, LAT_BANDS, PRESETS, REFERENCES, SIM_SCALE,
  areaMean, bandChanges, clampGlobal, deltaAtYear, describeLevel, extremesFor, fromPreindustrial, seaIceNote, toPreindustrial
} from '../src/science/globalSimulation.js';
import { buildThermalBuffers, buildThermalColors } from '../src/components/thermalGeometry.js';
import { ANOMALY_STOPS, thermalColor } from '../src/science/thermalField.js';

test('Simulador global: el promedio ponderado por área es exactamente el valor elegido', () => {
  assert.ok(Math.abs(areaMean(BAND_FACTORS) - 1) < 1e-12);
  for (const delta of [-2, 0.5, 2, 6]) {
    for (const contrast of [0, 0.4, 1]) assert.ok(Math.abs(areaMean(bandChanges(delta, contrast)) - delta) < 1e-9, `${delta} ${contrast}`);
  }
  // Contrast 0: the same value everywhere (global mean is an average, not a uniform field otherwise).
  assert.ok(bandChanges(3, 0).every(value => Math.abs(value - 3) < 1e-12));
});

test('Simulador global: el patrón ilustrativo calienta más el Ártico que los trópicos', () => {
  const arctic = BAND_FACTORS[LAT_BANDS.findIndex(band => band.center === 77.5)];
  const tropics = BAND_FACTORS[LAT_BANDS.findIndex(band => band.center === 2.5)];
  assert.ok(arctic > 2 && arctic < 2.5, `Ártico ${arctic}`);
  assert.ok(tropics > 0.8 && tropics < 1, `trópicos ${tropics}`);
  assert.equal(LAT_BANDS.length, 36);
  assert.equal(BAND_GEOMETRIES[0].coordinates[0][0][1], -89.9);
});

test('Simulador global: referencias, escenarios y trayectoria', () => {
  assert.equal(REFERENCES.current.offset, CURRENT_WARMING.value);
  assert.equal(fromPreindustrial(2, 'current'), 2 - CURRENT_WARMING.value);
  assert.equal(toPreindustrial(fromPreindustrial(3, 'current'), 'current'), 3);
  assert.deepEqual(PRESETS.map(p => p.level), [CURRENT_WARMING.value, 2, 3, 4.5]);
  assert.equal(clampGlobal(7), 6);
  assert.equal(clampGlobal(-3), -2);
  assert.equal(clampGlobal(1.234), 1.2);
  // Path: today's level at 2025, chosen value at the horizon, linear between.
  assert.equal(deltaAtYear({ target: 3, referenceId: 'preindustrial', year: 2025, horizon: 2100 }), CURRENT_WARMING.value);
  assert.equal(deltaAtYear({ target: 3, referenceId: 'preindustrial', year: 2100, horizon: 2100 }), 3);
  assert.ok(Math.abs(deltaAtYear({ target: 3, referenceId: 'current', year: 2050, horizon: 2075 }) - (3 / 2)) < 1e-12);
});

test('Simulador global: efectos según los niveles evaluados por el IPCC (sin inventar valores)', () => {
  assert.equal(extremesFor(2).exact.heat, 5.6);
  assert.deepEqual([extremesFor(3).below.level, extremesFor(3).above.level], [2, 4]);
  assert.equal(extremesFor(5).beyond.level, 4);
  assert.equal(extremesFor(0.5).under.level, 1);
  assert.equal(seaIceNote(1.2), null);
  assert.match(seaIceNote(1.7), /algunos años/);
  assert.match(seaIceNote(2.5), /mayoría de los años/);
});

test('Simulador global: textos dinámicos traducidos al inglés', () => {
  for (const level of [-1, 0.5, 1.4, 2, 3, 5]) assert.ok(en[describeLevel(level)], describeLevel(level));
  for (const level of [1.7, 2.5]) assert.ok(en[seaIceNote(level)], seaIceNote(level));
});

test('Simulador global: recolorear sin regenerar la geometría', () => {
  const cells = values => LAT_BANDS.map((band, i) => ({ geometry: BAND_GEOMETRIES[i], color: thermalColor(values[i], SIM_SCALE, ANOMALY_STOPS, 1) }));
  const a = cells(bandChanges(1, 1));
  const b = cells(bandChanges(4, 1));
  for (const step of [1.5, 2.5, 5]) {
    const full = buildThermalBuffers(b, { radius: 100, step });
    const colors = buildThermalColors(b, { step });
    assert.equal(colors.length, full.colors.length);
    assert.deepEqual([...colors], [...full.colors]);
    assert.equal(buildThermalColors(a, { step }).length, colors.length); // same layout → in-place update
  }
});
